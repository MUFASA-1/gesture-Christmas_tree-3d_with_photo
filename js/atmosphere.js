import { CONFIG } from './config.js';
import { starScreenPosition } from './tree.js';
import { camera } from './scene.js';

const bursts = [];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let canvas;
let ctx;
let sprite;
let nextBurst;
let pixelRatio;

const hex = (color) => '#' + color.toString(16).padStart(6, '0');
const interval = () => 4000 + Math.random() * 2000;

export function initAtmosphere() {
    const { colors } = CONFIG;
    const style = document.body.style;
    style.setProperty('--sky-base', hex(colors.bg));
    style.setProperty('--sky-glow', hex(colors.skyGlow));
    style.setProperty('--sky-snow', hex(colors.snowTint));

    const stars = document.createElement('div');
    stars.id = 'night-stars';
    stars.setAttribute('aria-hidden', 'true');
    for (let layer = 0; layer < 3; layer++) {
        const cluster = document.createElement('span');
        const count = CONFIG.activeQuality === 'low' ? 13 : 20;
        const shadows = Array.from({ length: count }, () =>
            `${(Math.random() * 99).toFixed(2)}vw ${(Math.random() * 97).toFixed(2)}vh 0 currentColor`);
        cluster.style.boxShadow = shadows.join(',');
        stars.appendChild(cluster);
    }
    document.body.prepend(stars);

    if (CONFIG.activeQuality === 'low' || reduceMotion.matches) return;
    canvas = document.createElement('canvas');
    canvas.id = 'fireworks';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
    document.body.appendChild(canvas);

    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 24;
    const paint = sprite.getContext('2d');
    const gradient = paint.createRadialGradient(12, 12, 0, 12, 12, 12);
    const tip = hex(colors.champagneGold);
    gradient.addColorStop(0, hex(colors.snowTint));
    gradient.addColorStop(0.24, tip);
    gradient.addColorStop(1, tip + '00');
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 24, 24);

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('tree-formed', () => spawn(performance.now(), true, innerWidth * 0.28));
    document.addEventListener('photo-landed', (event) => {
        const box = event.target.getBoundingClientRect();
        spawn(performance.now(), true, box.left + box.width * 0.73);
    });
    nextBurst = performance.now() + interval();
}

function resize() {
    pixelRatio = Math.min(1.25, devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * pixelRatio);
    canvas.height = Math.round(innerHeight * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    bursts.length = 0;
}

function spawn(now, small, nearX) {
    if (bursts.length >= 2 || reduceMotion.matches) return;
    const high = CONFIG.activeQuality === 'high';
    const size = Math.max(14, Math.min(innerWidth, innerHeight) * (small ? 0.066 : 0.095));
    const spot = findSpot(size * 1.18, nearX);
    if (!spot) return;
    const count = small ? (high ? 20 : 14) : (high ? 32 : 22);
    const phase = Math.random() * Math.PI * 2;
    const sparks = Array.from({ length: count }, (_, i) => {
        const angle = phase + (i + Math.random() * 0.35) / count * Math.PI * 2;
        const speed = (0.62 + Math.random() * 0.64) * size;
        return {
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            diameter: 2.4 + Math.random() * 3.3,
            lifetime: 1.12 + Math.random() * 0.45,
        };
    });
    bursts.push({ x: spot.x, y: spot.y, size, sparks, since: now });
}

function findSpot(pad, nearX) {
    const label = document.getElementById('greeting').getBoundingClientRect();
    camera.updateMatrixWorld();
    const star = starScreenPosition();
    const starX = star && (star.x + 1) * innerWidth / 2;
    const starY = star && (1 - star.y) * innerHeight / 2;
    const bottom = innerHeight * 0.5 - 7;
    for (let i = 0; i < 24; i++) {
        const x = nearX !== undefined && i < 8
            ? nearX + (Math.random() - 0.5) * innerWidth * 0.19
            : pad + Math.random() * (innerWidth - 2 * pad);
        // 优先利用标题下方的窄条留白，再尝试两侧。
        const top = i < 12 && label.bottom + pad < bottom ? label.bottom + pad : pad;
        const y = top + Math.random() * Math.max(0, bottom - top);
        if (x < pad || x > innerWidth - pad || y > bottom) continue;
        if (x + pad > label.left && x - pad < label.right
            && y + pad > label.top && y - pad < label.bottom) continue;
        if (star && Math.hypot(x - starX, y - starY) < pad + 30) continue;
        if (bursts.some((burst) => Math.hypot(x - burst.x, y - burst.y) < pad + burst.size)) continue;
        return { x, y };
    }
    return null;
}

export function updateAtmosphere(now) {
    if (!ctx) return;
    if (now >= nextBurst) {
        spawn(now, false);
        nextBurst = now + interval();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
        if (now - bursts[i].since > 1600) bursts.splice(i, 1);
    }
    if (!bursts.length) {
        canvas.hidden = true;
        return;
    }

    canvas.hidden = false;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineWidth = CONFIG.activeQuality === 'high' ? 1.35 : 1;
    ctx.strokeStyle = hex(CONFIG.colors.champagneGold);
    const pale = CONFIG.activeStyle === 'ice' || CONFIG.activeStyle === 'pink';
    for (const burst of bursts) {
        const age = (now - burst.since) / 1000;
        for (const spark of burst.sparks) {
            const life = Math.min(1, age / spark.lifetime);
            if (life >= 1) continue;
            const advance = 1 - Math.exp(-1.8 * age);
            const previous = Math.max(0, age - 0.095);
            const trail = 1 - Math.exp(-1.8 * previous);
            const x = burst.x + spark.vx * advance;
            const y = burst.y + spark.vy * advance + burst.size * age * age * 0.21;
            const fade = (1 - life) ** 1.45;
            ctx.globalAlpha = fade * (pale ? 0.24 : 0.38);
            ctx.beginPath();
            ctx.moveTo(burst.x + spark.vx * trail,
                burst.y + spark.vy * trail + burst.size * previous * previous * 0.21);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.globalAlpha = fade * (pale ? 0.72 : 0.9);
            const size = spark.diameter * (1 - life * 0.35);
            ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
        }
    }
    ctx.globalAlpha = 1;
}
