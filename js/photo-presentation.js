import { CONFIG } from './config.js';
import { glowTexture } from './utils.js';

const animations = new WeakMap();
const transitions = new WeakMap();
const rest = 'translate(-50%, -50%)';
const raisedFrom = 'translate(-50%, calc(-50% + 12px)) scale(.92)';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let sparkMask;

function transformFrom(frame, origin) {
    if (!origin) return raisedFrom;
    const css = getComputedStyle(frame);
    const x = origin.left + origin.width / 2 - parseFloat(css.left);
    const y = origin.top + origin.height / 2 - parseFloat(css.top);
    const scale = Math.max(0.06, Math.min(origin.width / frame.offsetWidth, origin.height / frame.offsetHeight));
    return `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale})`;
}

export function presentPhoto(frame, image, onLayout, transition = null) {
    animations.get(frame)?.cancel();
    const preview = frame.firstElementChild;
    preview.width = image.width;
    preview.height = image.height;
    preview.src = image.currentSrc || image.src || image.toDataURL();
    frame.hidden = false;
    frame.inert = false;
    frame.classList.remove('photo-leaving');
    const color = '#' + CONFIG.colors.champagneGold.toString(16).padStart(6, '0');
    onLayout();
    transitions.set(frame, transition);

    const landed = () => {
        if (frame.hidden || frame.inert) return;
        if (!CONFIG.colors.crown) burstAround(frame.getBoundingClientRect(), color);
        frame.dispatchEvent(new Event('photo-landed', { bubbles: true }));
    };
    if (reduceMotion.matches) {
        landed();
        return;
    }
    const start = transformFrom(frame, transition?.start);
    const initial = { opacity: transition?.start ? 0.88 : 0, transform: start };
    const frames = CONFIG.colors.crown
        ? [
            { opacity: 0.18, transform: start },
            { opacity: 0.58, offset: 0.28 },
            { opacity: 1, transform: rest },
        ]
        : [initial, { opacity: 1, transform: rest }];
    const animation = frame.animate(frames, {
        duration: CONFIG.colors.crown ? 560 : 800, easing: 'cubic-bezier(.2,.75,.3,1)',
    });
    animations.set(frame, animation);
    animation.finished.then(() => {
        if (animations.get(frame) === animation) landed();
    }, () => {});
}

export function dismissPhoto(frame) {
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
        transitions.delete(frame);
    };
    if (reduceMotion.matches) {
        hide();
        return;
    }
    const destination = transitions.get(frame)?.end();
    const animation = frame.animate([
        from, { opacity: 0, transform: transformFrom(frame, destination) },
    ], { duration: CONFIG.colors.crown ? 480 : 800, easing: 'ease-in', fill: 'forwards' });
    animations.set(frame, animation);
    animation.finished.then(() => {
        if (animations.get(frame) !== animation) return;
        hide();
        animation.cancel();
    }, () => {});
}

export function burstAround(box, color, count = 10) {
    if (reduceMotion.matches) return;
    sparkMask ??= `url("${glowTexture().image.toDataURL()}")`;
    const sparks = document.createElement('div');
    sparks.className = 'photo-sparks';
    sparks.setAttribute('aria-hidden', 'true');
    sparks.style.color = color;
    for (let i = 0; i < count; i++) {
        const angle = i / count * Math.PI * 2;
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
