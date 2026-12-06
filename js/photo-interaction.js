import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { camera, mainGroup, renderer, setCardFraming, settledCardCamera } from './scene.js';
import { particleSystem } from './particle.js';
import { updateDwell } from './hand-tracking.js';

import { hideCard } from './opening.js';
import { presentPhoto, dismissPhoto } from './photo-presentation.js';

const cursor = document.getElementById('hand-cursor');
const view = document.getElementById('photo-view');
const onboarding = document.getElementById('onboarding');
let clickStart;
const touches = new Set();
let touchUntil = 0;

export function touchInUse(now = performance.now()) {
    return touches.size > 0 || now < touchUntil;
}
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
        if (type !== 'PHOTO' || mesh.userData.photo.interactive === false || (only && mesh !== only)) continue;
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

function screenBounds(mesh, viewCamera) {
    viewCamera.updateMatrixWorld();
    mesh.updateWorldMatrix(true, false);
    const { width, height } = mesh.userData.photo;
    const corner = new THREE.Vector3();
    const points = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, y]) => {
        corner.set(x * width / 2, y * height / 2, 0).applyMatrix4(mesh.matrixWorld).project(viewCamera);
        return [(corner.x + 1) * innerWidth / 2, (1 - corner.y) * innerHeight / 2, corner.z];
    });
    if (points.some(point => point.some(value => !Number.isFinite(value)) || Math.abs(point[2]) > 1)) return null;
    const left = Math.min(...points.map(point => point[0]));
    const top = Math.min(...points.map(point => point[1]));
    return {
        left, top, width: Math.max(...points.map(point => point[0])) - left,
        height: Math.max(...points.map(point => point[1])) - top,
    };
}

function photoTransition(target) {
    if (!CONFIG.colors.crown) return null;
    return {
        start: screenBounds(target, camera),
        end: () => screenBounds(target, settledCardCamera()),
    };
}

export function showPhoto(target) {
    if (!target) return;
    const image = target.userData.photo.image;
    const transition = photoTransition(target);
    hideCard();
    selected = target;
    presentPhoto(view, image, () => setCardFraming(view, true), transition);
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
        if (event.pointerType === 'touch') {
            touches.add(event.pointerId);
            resetDwell();
            if (touches.size > 1) {
                clickStart = null;
                return;
            }
        }
        clickStart = { id: event.pointerId, x: event.clientX, y: event.clientY,
            touch: event.pointerType === 'touch', opening: Boolean(STATE.opening) };
    });
    canvas.addEventListener('pointermove', (event) => {
        if (event.pointerId === clickStart?.id
            && Math.hypot(event.clientX - clickStart.x, event.clientY - clickStart.y) > 7) clickStart = null;
    });
    function finishPointer(event) {
        if (touches.delete(event.pointerId)) touchUntil = performance.now() + 320;
        if (event.type === 'pointercancel') clickStart = null;
    }
    window.addEventListener('pointerup', finishPointer);
    window.addEventListener('pointercancel', finishPointer);
    canvas.addEventListener('click', (event) => {
        const start = clickStart;
        clickStart = null;
        if (!start || start.opening || STATE.opening || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return;
        camera.updateMatrixWorld();
        const photo = photoAt(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2, start.touch ? 1.65 : 1.2);
        if (!photo) return;
        if (start.touch) {
            if (selected === photo) closePhoto();
            else showPhoto(photo);
        } else {
            closePhoto();
            showCard(photo.userData.photo.image, photoTransition(photo));
        }
    });
}

export function updatePhotoInteraction(now) {
    if (touchInUse(now)) {
        cursor.hidden = true;
        return;
    }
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


