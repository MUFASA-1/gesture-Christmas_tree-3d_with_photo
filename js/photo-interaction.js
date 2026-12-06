import * as THREE from 'three';
import { STATE } from './config.js';
import { camera, mainGroup, renderer, setCardFraming } from './scene.js';
import { particleSystem } from './particle.js';
import { updateDwell } from './hand-tracking.js';

import { hideCard } from './opening.js';
import { presentPhoto, dismissPhoto } from './photo-presentation.js';

const cursor = document.getElementById('hand-cursor');
const view = document.getElementById('photo-view');
const onboarding = document.getElementById('onboarding');
let clickStart;
const pointer = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const ray = new THREE.Ray();
const inverse = new THREE.Matrix4();
const hit = new THREE.Vector3();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1));
const dwell = { target: null, progress: 0 };
let selected = null;
let waitingForExit = false;
let blockedPhoto = null;

export function photoAt(x, y, expansion = 1.3, only = null) {
    pointer.set(x, y);
    raycaster.setFromCamera(pointer, camera);
    let closest = Infinity;
    let target = null;
    for (const { type, mesh } of particleSystem) {
        if (type !== 'PHOTO' || (only && mesh !== only)) continue;
        inverse.copy(mesh.matrixWorld).invert();
        ray.copy(raycaster.ray).applyMatrix4(inverse);
        if (!ray.intersectPlane(plane, hit)) continue;
        const { width, height } = mesh.userData.photo;
        if (Math.abs(hit.x) > width * expansion / 2 || Math.abs(hit.y) > height * expansion / 2) continue;
        const distance = hit.applyMatrix4(mesh.matrixWorld).distanceToSquared(raycaster.ray.origin);
        if (distance >= closest) continue;
        closest = distance;
        target = mesh;
    }
    return target;
}

export function showPhoto(target) {
    if (!target) return;
    const image = target.userData.photo.image;
    hideCard();
    selected = target;
    presentPhoto(view, image, () => setCardFraming(view, true));
    const bounds = view.getBoundingClientRect();
    const x = (STATE.hand.x + 1) * innerWidth / 2;
    const y = (STATE.hand.y + 1) * innerHeight / 2;
    waitingForExit = x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
    resetDwell();
}

export function closePhoto() {
    if (!selected) return false;
    blockedPhoto = selected;
    selected = null;
    setCardFraming(view, false);
    dismissPhoto(view);
    resetDwell();
    return true;
}

function resetDwell() {
    STATE.photoHover = null;
    Object.assign(dwell, { target: null, progress: 0, inside: false });
}

export function confirmPhoto() {
    if (!STATE.hand.detected || STATE.opening) return;
    if (!closePhoto()) {
        const target = photoAt(STATE.hand.x, -STATE.hand.y);
        if (target !== blockedPhoto) showPhoto(target);
    }
}

export function openPalm() {
    if (!STATE.opening && !closePhoto() && !STATE.photoHover) {
        STATE.mode = 'SCATTER';
        STATE.focusTarget = null;
    }
}

view.addEventListener('click', closePhoto);

export function initPhotoClicks(showCard) {
    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', (event) => {
        clickStart = { x: event.clientX, y: event.clientY, opening: Boolean(STATE.opening) };
    });
    canvas.addEventListener('pointercancel', () => { clickStart = null; });
    canvas.addEventListener('click', (event) => {
        const start = clickStart;
        clickStart = null;
        if (!start || start.opening || STATE.opening || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return;
        const photo = photoAt(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2, 1.2);
        if (photo) {
            closePhoto();
            showCard(photo.userData.photo.image);
        }
    });
}

export function updatePhotoInteraction(now) {
    if (!STATE.hand.positioned || STATE.opening) return;
    const { x, y, detected } = STATE.hand;
    const screenX = (x + 1) * innerWidth / 2;
    const screenY = (y + 1) * innerHeight / 2;
    cursor.hidden = !detected && now - (STATE.hand.lastSeen ?? now) >= 500;
    cursor.style.left = screenX + 'px';
    cursor.style.top = screenY + 'px';
    cursor.classList.toggle('lost', cursor.hidden || !onboarding.hidden);
    cursor.classList.toggle('selected', Boolean(selected));
    let target = null;
    let near = false;
    if (detected && onboarding.hidden) {
        camera.updateMatrixWorld();
        mainGroup.updateMatrixWorld(true);
        if (selected) {
            const bounds = view.getBoundingClientRect();
            const inside = screenX >= bounds.left && screenX <= bounds.right
                && screenY >= bounds.top && screenY <= bounds.bottom;
            if (!inside) waitingForExit = false;
            if (inside && !waitingForExit) target = view;
            near = dwell.target === view
                && Math.abs(screenX - (bounds.left + bounds.width / 2)) <= bounds.width * 0.65
                && Math.abs(screenY - (bounds.top + bounds.height / 2)) <= bounds.height * 0.65;
        } else {
            target = photoAt(x, -y, 1);
            if (!target && dwell.target) near = Boolean(photoAt(x, -y, 1.3, dwell.target));
            if (target !== blockedPhoto) blockedPhoto = null;
            else target = null;
        }
    }
    const progress = updateDwell(dwell, target, near, now);
    STATE.photoHover = dwell.target === view ? null : dwell.target;
    cursor.classList.toggle('hovering', Boolean(dwell.target));
    cursor.style.setProperty('--progress', progress * 360 + 'deg');
    if (progress === 1) {
        if (selected) closePhoto();
        else showPhoto(target);
    }
}


