import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { camera } from './scene.js';
import { burstAround } from './photo-presentation.js';

const cardSize = 2.72;
const mounts = [[-7.9, 1.2, 5.5], [7.8, 1.8, 4.6], [8.1, -7.2, 5.8]];
const tint = '#' + CONFIG.colors.champagneGold.toString(16).padStart(6, '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fullFrames = ['card-photo', 'photo-view'].map(id => document.getElementById(id));
const world = new THREE.Vector3();
const right = new THREE.Vector3();
const projected = new THREE.Vector3();
const floating = new WeakMap();
let featured = [];
let geometry;
let frameGeometry;
let haloGeometry;
let haloTexture;

export function arrangeFloatingPhotos(photos) {
    const next = photos.slice(0, mounts.length);
    for (const particle of featured) {
        if (next.includes(particle)) continue;
        particle.featureAnchor = null;
        const { mesh } = particle;
        const card = floating.get(mesh);
        card.shell.visible = false;
        card.phase = 0;
        for (const child of card.ornaments) child.visible = true;
        Object.assign(mesh.userData.photo, { width: card.width, height: card.height, interactive: true });
    }
    next.forEach((particle, index) => {
        const { mesh } = particle;
        const card = floating.get(mesh) ?? buildCard(mesh);
        if (!particle.featureAnchor) {
            for (const child of card.ornaments) child.visible = false;
            Object.assign(mesh.userData.photo, { width: cardSize, height: cardSize, interactive: false });
        }
        particle.featureAnchor ??= new THREE.Vector3();
        particle.featureAnchor.fromArray(mounts[index]);
    });
    featured = next;
}

export function clonePhotoForExport(mesh) {
    const copy = mesh.clone(false);
    for (const child of floating.get(mesh)?.ornaments ?? mesh.children) {
        const ornament = child.clone();
        ornament.visible = true;
        copy.add(ornament);
    }
    return copy;
}

function buildCard(mesh) {
    const photo = mesh.children[1];
    const cropped = photo.material.map.clone();
    const ratio = photo.material.map.image.width / photo.material.map.image.height;
    if (ratio > 1) {
        cropped.repeat.x = 1 / ratio;
        cropped.offset.x = (1 - cropped.repeat.x) / 2;
    } else {
        cropped.repeat.y = ratio;
        cropped.offset.y = (1 - ratio) / 2;
    }

    geometry ??= new THREE.PlaneGeometry(cardSize - 0.15, cardSize - 0.15);
    frameGeometry ??= makeRoundedFace(cardSize, 0.10);
    haloGeometry ??= new THREE.PlaneGeometry(cardSize * 1.42, cardSize * 1.42);
    haloTexture ??= makeHalo();

    const frame = new THREE.Mesh(frameGeometry, material({ color: 0xfff3de }));
    const face = new THREE.Mesh(geometry, material({ map: cropped }));
    face.position.z = 0.021;
    const halo = new THREE.Mesh(haloGeometry, material({ map: haloTexture, color: CONFIG.colors.champagneGold }));
    halo.position.z = -0.015;
    const shell = new THREE.Group();
    shell.add(halo, frame, face);
    shell.visible = false;

    const card = {
        shell, halo, frame, face, ornaments: mesh.children.slice(),
        width: mesh.userData.photo.width, height: mesh.userData.photo.height, phase: 0,
    };
    mesh.add(shell);
    floating.set(mesh, card);
    return card;
}

function material(options) {
    return new THREE.MeshBasicMaterial({
        ...options, side: THREE.DoubleSide, transparent: true,
        opacity: 0, depthWrite: false, toneMapped: false, fog: false,
    });
}

function makeRoundedFace(size, radius) {
    const half = size / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-half + radius, -half);
    shape.lineTo(half - radius, -half);
    shape.quadraticCurveTo(half, -half, half, -half + radius);
    shape.lineTo(half, half - radius);
    shape.quadraticCurveTo(half, half, half - radius, half);
    shape.lineTo(-half + radius, half);
    shape.quadraticCurveTo(-half, half, -half, half - radius);
    shape.lineTo(-half, -half + radius);
    shape.quadraticCurveTo(-half, -half, -half + radius, -half);
    return new THREE.ShapeGeometry(shape, 5);
}

function makeHalo() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) {
        const x = Math.abs(i % 96 - 47.5) - 30;
        const y = Math.abs(Math.floor(i / 96) - 47.5) - 30;
        const distance = Math.hypot(Math.max(0, x), Math.max(0, y));
        const a = Math.exp(-((distance / 6) ** 2));
        img.data.set([255, 255, 255, Math.round(a * 230)], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(canvas);
}

export function updateFloatingPhotos(dt) {
    const blocked = fullFrames.some(frame => !frame.hidden && !frame.inert);
    const show = !blocked && (!STATE.opening || STATE.opening.ornaments > 0.16);
    for (const { mesh } of featured) {
        const card = floating.get(mesh);
        const previous = card.phase;
        const next = show ? 1 : 0;
        const phase = reduceMotion.matches ? next
            : show ? Math.min(1, previous + dt / 0.8) : Math.max(0, previous - dt / 0.8);
        if (phase === previous) continue;

        card.phase = phase;
        card.shell.visible = phase > 0;
        const eased = 1 - (1 - phase) ** 3;
        card.shell.position.y = -0.38 * (1 - eased);
        card.shell.scale.setScalar(0.92 + 0.08 * eased);
        card.frame.material.opacity = eased * 0.94;
        card.face.material.opacity = eased;
        card.halo.material.opacity = eased * 0.48;
        mesh.userData.photo.interactive = show && phase > 0.48;
        if (phase === 1 && previous < 1 && !reduceMotion.matches) sparkle(mesh);
    }
}

function sparkle(mesh) {
    mesh.getWorldPosition(world);
    camera.updateMatrixWorld();
    projected.copy(world).project(camera);
    if (Math.abs(projected.x) > 1.03 || Math.abs(projected.y) > 1.03 || projected.z > 1) return;
    const scale = cardSize * mesh.scale.x;
    right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(scale / 2).add(world).project(camera);
    const width = Math.max(10, Math.abs(projected.x - right.x) * innerWidth);
    burstAround({
        left: (projected.x + 1) * innerWidth / 2 - width / 2,
        top: (1 - projected.y) * innerHeight / 2 - width / 2,
        width, height: width,
    }, tint, 5);
}
