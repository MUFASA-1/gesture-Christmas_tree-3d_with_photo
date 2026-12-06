import * as THREE from 'three';
import { STATE } from './config.js';
import { greeting } from './greeting.js';
import { greetingFontsReady } from './greeting-layout.js';
import { getFirstPhoto } from './photos.js';
import { setCardFraming, controls } from './scene.js';
import { prepareNameIntro, finishNameIntro, updateNameIntro } from './name-intro.js';

const frame = document.getElementById('card-photo');
let startTime;
let photoTimer;
let currentPhoto;
let photosReady = false;
let pendingCard = false;
let revealed = false;

export function cardPhoto() {
    return currentPhoto ?? getFirstPhoto();
}

export function showCard(image = getFirstPhoto()) {
    if (!image) return;
    currentPhoto = image;
    const preview = frame.firstElementChild;
    preview.width = image.width;
    preview.height = image.height;
    preview.src = image.currentSrc || image.src || image.toDataURL();
    frame.hidden = false;
    setCardFraming(true);
    clearTimeout(photoTimer);
    photoTimer = setTimeout(hideCard, 5200);
}

function hideCard() {
    clearTimeout(photoTimer);
    frame.hidden = true;
    currentPhoto = null;
    setCardFraming(false);
}
frame.addEventListener('click', hideCard);

export function initOpening(loadingPhotos) {
    loadingPhotos.finally(() => {
        photosReady = true;
        if (pendingCard) showCard();
    });
    greetingFontsReady().then(() => { startTime = performance.now(); });
    STATE.opening = {};
    document.body.classList.add('opening', 'opening-wait');
    controls.enabled = false;
    window.addEventListener('click', skipOpening, true);
}

function skipOpening(event) {
    if (event.target.closest('button, label, input')) return;
    finishOpening();
}

function revealCard() {
    document.body.classList.remove('opening-wait');
    if (revealed) return;
    revealed = true;
    if (photosReady) showCard();
    else pendingCard = true;
}

function finishOpening() {
    revealCard();
    finishNameIntro();
    STATE.opening = null;
    controls.enabled = true;
    document.body.classList.remove('opening');
    window.removeEventListener('click', skipOpening, true);
}

export function updateOpening(now) {
    const opening = STATE.opening;
    if (!opening) return;
    const time = startTime === undefined ? 0 : (now - startTime) / 1000;
    const full = Boolean(greeting.name);
    if (time >= (full ? 9.7 : 4.6)) {
        finishOpening();
        return;
    }

    const gathering = full ? 2 : 0.7;
    const gathered = full ? 5 : 2.4;
    const card = full ? 8 : 3;
    opening.snow = 0.22 + 0.78 * THREE.MathUtils.smoothstep(time, 0, gathered);
    opening.reveal = THREE.MathUtils.smoothstep(time, gathering - 0.5, gathering + 0.9);
    opening.gather = THREE.MathUtils.smoothstep(time, gathering, gathered - 0.6);
    opening.star = THREE.MathUtils.smoothstep(time, gathered - 0.6, gathered);
    opening.ornaments = THREE.MathUtils.smoothstep(time, card, card + 1);
    if (time >= gathered && !opening.nameStarted) {
        opening.nameStarted = true;
        prepareNameIntro();
    }
    updateNameIntro();
    if (time >= card) revealCard();
}
