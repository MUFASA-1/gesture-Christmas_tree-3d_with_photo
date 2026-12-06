import * as THREE from 'three';
import { CONFIG } from './config.js';

export const CARD_SIZE = 1.4;
export const CARD_PAPER = '#F6F0E4';
const INSET = 0.07;
const EDGE = 0.009;
const half = CARD_SIZE / 2;
const corner = 0.06;
const outline = new THREE.Shape();
outline.moveTo(-half + corner, -half);
outline.lineTo(half - corner, -half);
outline.quadraticCurveTo(half, -half, half, -half + corner);
outline.lineTo(half, half - corner);
outline.quadraticCurveTo(half, half, half - corner, half);
outline.lineTo(-half + corner, half);
outline.quadraticCurveTo(-half, half, -half, half - corner);
outline.lineTo(-half, -half + corner);
outline.quadraticCurveTo(-half, -half, -half + corner, -half);
const paperGeometry = new THREE.ShapeGeometry(outline, 8);
const plane = new THREE.PlaneGeometry(1, 1);
let shade;

export function contactShadowTexture() {
    if (shade) return shade;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(48, 48, 12, 48, 48, 48);
    gradient.addColorStop(0, '#000');
    gradient.addColorStop(0.58, '#000b');
    gradient.addColorStop(1, '#0000');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 96, 96);
    shade = new THREE.CanvasTexture(canvas);
    return shade;
}

export function createPhotoCard(texture, aspect) {
    const crown = CONFIG.colors.crown;
    const available = CARD_SIZE - (crown ? 0.045 : INSET) * 2;
    const width = available * Math.min(1, aspect);
    const height = available * Math.min(1, 1 / aspect);
    const makeMesh = (geometry, properties) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        ...properties, transparent: true, toneMapped: false, fog: false,
    }));

    const shadow = makeMesh(plane, { map: contactShadowTexture(), opacity: 0.45, depthWrite: false });
    shadow.position.set(0, -0.035, -0.03);
    shadow.scale.setScalar(CARD_SIZE * 1.12);

    const trim = makeMesh(paperGeometry, { color: crown ? '#ac829d' : '#E8C88A' });
    const paper = makeMesh(paperGeometry, { color: crown ? '#59405d' : CARD_PAPER });
    paper.scale.setScalar(0.992);
    paper.position.z = 0.001;
    const edge = makeMesh(plane, { color: '#000', opacity: 0.10, depthWrite: false });
    edge.position.z = 0.02;
    edge.scale.set(width + EDGE * 2, height + EDGE * 2, 1);
    const photo = makeMesh(plane, { map: texture });
    photo.position.z = 0.021;
    photo.scale.set(width, height, 1);

    const group = new THREE.Group();
    group.add(shadow, trim, paper, edge, photo);
    return group;
}

export function setPhotoCardOpacity(card, opacity) {
    const [shadow, trim, paper, edge, photo] = card.children;
    shadow.material.opacity = 0.45 * opacity;
    edge.material.opacity = 0.10 * opacity;
    trim.material.opacity = paper.material.opacity = photo.material.opacity = opacity;
}
