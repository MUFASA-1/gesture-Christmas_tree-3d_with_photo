import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { greeting } from './greeting.js';
import { greetingFontsReady } from './greeting-layout.js';
import { getFirstPhoto } from './photos.js';
import { setCardFraming, controls } from './scene.js';
import { prepareNameIntro, finishNameIntro, updateNameIntro } from './name-intro.js';

import { presentPhoto, dismissPhoto } from './photo-presentation.js';

const frame = document.getElementById('card-photo');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let startTime;
let photoTimer;
let photosReady = false;
let pendingCard = false;
let revealed = false;

export function showCard(image = getFirstPhoto(), transition = null) {
    if (!image) return;
    presentPhoto(frame, image, () => setCardFraming(frame, true), transition);
    clearTimeout(photoTimer);
    photoTimer = setTimeout(hideCard, 5200);
}

export function hideCard() {
    clearTimeout(photoTimer);
    setCardFraming(frame, false);
    dismissPhoto(frame);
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
    if (CONFIG.colors.crown && reduceMotion.matches) finishOpening();
}

function skipOpening(event) {
    if (event.target.closest('button, label, input')) return;
    finishOpening();
}

function revealCard() {
    document.body.classList.remove('opening-wait');
    if (revealed) return;
    revealed = true;
    if (CONFIG.colors.crown) return;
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
    if (CONFIG.colors.crown) {
        if (reduceMotion.matches || time >= 4.2) {
            finishOpening();
            return;
        }
        const ramp = (start, end) => THREE.MathUtils.smoothstep(time, start, end);
        opening.gather = 1;
        opening.reveal = 1;
        opening.snow = 0.35 + 0.65 * ramp(0.3, 2.8);
        opening.light = THREE.MathUtils.clamp((time - 0.6) / 1.9, 0, 1);
        opening.foliage = 0.32 + 0.68 * ramp(0, 1.8);
        opening.star = ramp(2.48, 3.08);
        opening.rootLight = 0.37 + 0.63 * ramp(0, 0.6) + 0.50 * (ramp(2.46, 2.8) - ramp(2.8, 3.48));
        opening.ornaments = ramp(3.2, 4.2);
        if (time >= 3.2) revealCard();
        return;
    }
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
