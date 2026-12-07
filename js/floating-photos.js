import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { CARD_SIZE, createPhotoCard, setPhotoCardOpacity } from './photo-frame.js';
import { camera } from './scene.js';
import { burstAround } from './photo-presentation.js';

const mounts = CONFIG.colors.crown?.photoAnchors ?? [[-7.9, 1.2, 5.5], [7.8, 1.8, 4.6], [8.1, -7.2, 5.8]];
const tint = '#' + CONFIG.colors.champagneGold.toString(16).padStart(6, '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fullFrames = ['card-photo', 'photo-view'].map(id => document.getElementById(id));
const world = new THREE.Vector3();
const right = new THREE.Vector3();
const projected = new THREE.Vector3();
const floating = new WeakMap();
let featured = [];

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
        card.size = index === 0 ? CONFIG.photoFrame.primary : CONFIG.photoFrame.secondary;
        if (!particle.featureAnchor) {
            for (const child of card.ornaments) child.visible = false;
            mesh.userData.photo.interactive = false;
        }
        Object.assign(mesh.userData.photo, { width: card.size, height: card.size });
        card.shell.scale.setScalar(card.size / CARD_SIZE);
        particle.featureAnchor ??= new THREE.Vector3();
        particle.featureAnchor.fromArray(mounts[index]);
    });
    featured = next;
}

function buildCard(mesh) {
    const { texture, aspect, width, height } = mesh.userData.photo;
    const shell = createPhotoCard(texture, aspect);
    shell.visible = false;
    const card = { shell, ornaments: mesh.children.slice(), width, height, phase: 0 };
    mesh.add(shell);
    floating.set(mesh, card);
    return card;
}

export function updateFloatingPhotos(dt) {
    const blocked = fullFrames.some(frame => !frame.hidden && !frame.inert);
    const show = !blocked && (!STATE.opening || STATE.opening.ornaments > 0.16);
    const foreground = STATE.mode === 'TREE';
    for (const { mesh } of featured) {
        const card = floating.get(mesh);
        if (card.foreground !== foreground) {
            card.foreground = foreground;
            card.shell.renderOrder = foreground ? 2 : 0;
            card.shell.children.forEach((layer, index) => {
                layer.material.depthTest = !foreground;
                layer.renderOrder = foreground ? index : 0;
            });
        }
        const previous = card.phase;
        const next = show ? 1 : 0;
        const phase = reduceMotion.matches ? next
            : show ? Math.min(1, previous + dt / 0.8) : Math.max(0, previous - dt / 0.8);
        if (phase === previous) continue;

        card.phase = phase;
        card.shell.visible = phase > 0;
        const eased = 1 - (1 - phase) ** 3;
        card.shell.position.y = -0.38 * (1 - eased);
        card.shell.scale.setScalar(card.size / CARD_SIZE * (0.92 + 0.08 * eased));
        setPhotoCardOpacity(card.shell, eased);
        mesh.userData.photo.interactive = show && phase > 0.48;
        if (phase === 1 && previous < 1 && !reduceMotion.matches) sparkle(mesh, card.size);
    }
}

function sparkle(mesh, cardSize) {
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
