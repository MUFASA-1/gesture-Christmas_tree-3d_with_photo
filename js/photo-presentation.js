import { CONFIG } from './config.js';
import { glowTexture } from './utils.js';

const animations = new WeakMap();
const rest = 'translate(-50%, -50%)';
const raisedFrom = 'translate(-50%, calc(-50% + 12px)) scale(.92)';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let sparkMask;

export function presentPhoto(frame, image, onLayout) {
    animations.get(frame)?.cancel();
    const preview = frame.firstElementChild;
    preview.width = image.width;
    preview.height = image.height;
    preview.src = image.currentSrc || image.src || image.toDataURL();
    frame.hidden = false;
    frame.inert = false;
    frame.classList.remove('photo-leaving');
    const color = '#' + CONFIG.colors.champagneGold.toString(16).padStart(6, '0');
    frame.style.setProperty('--photo-glow', color);
    onLayout();

    const landed = () => {
        if (frame.hidden || frame.inert) return;
        burst(frame, color);
        frame.dispatchEvent(new Event('photo-landed', { bubbles: true }));
    };
    if (reduceMotion.matches) {
        landed();
        return;
    }
    const animation = frame.animate([
        { opacity: 0, transform: raisedFrom },
        { opacity: 1, transform: rest },
    ], { duration: 800, easing: 'cubic-bezier(.2,.75,.3,1)' });
    animations.set(frame, animation);
    animation.finished.then(() => {
        if (animations.get(frame) === animation) landed();
    }, () => {});
}

export function dismissPhoto(frame, onHidden) {
    if (frame.hidden || frame.inert) return;
    const live = getComputedStyle(frame);
    const from = { opacity: live.opacity, transform: live.transform };
    animations.get(frame)?.cancel();
    frame.classList.add('photo-leaving');
    frame.inert = true;

    const hide = () => {
        frame.hidden = true;
        frame.classList.remove('photo-leaving');
        animations.delete(frame);
        onHidden();
    };
    if (reduceMotion.matches) {
        hide();
        return;
    }
    const animation = frame.animate([
        from, { opacity: 0, transform: raisedFrom },
    ], { duration: 460, easing: 'ease-in', fill: 'forwards' });
    animations.set(frame, animation);
    animation.finished.then(() => {
        if (animations.get(frame) !== animation) return;
        hide();
        animation.cancel();
    }, () => {});
}

function burst(frame, color) {
    if (reduceMotion.matches) return;
    const box = frame.getBoundingClientRect();
    sparkMask ??= `url("${glowTexture().image.toDataURL()}")`;
    const sparks = document.createElement('div');
    sparks.className = 'photo-sparks';
    sparks.setAttribute('aria-hidden', 'true');
    sparks.style.color = color;
    for (let i = 0; i < 10; i++) {
        const angle = i / 10 * Math.PI * 2;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const radius = 21 + Math.random() * 22;
        const dot = document.createElement('i');
        dot.style.left = box.left + box.width * (0.5 + dx * 0.5) + 'px';
        dot.style.top = box.top + box.height * (0.5 + dy * 0.5) + 'px';
        dot.style.maskImage = sparkMask;
        sparks.appendChild(dot);
        dot.animate([
            { opacity: .85, transform: 'translate(-50%, -50%) scale(.75)' },
            { opacity: 0, transform: `translate(${dx * radius}px, ${dy * radius + 12}px) scale(.25)` },
        ], { duration: 540 + Math.random() * 180, easing: 'ease-out', fill: 'both' });
    }
    document.body.appendChild(sparks);
    setTimeout(() => sparks.remove(), 750);
}
