/** 夜空使用一次性渐变贴图和合成层动画，避免常驻的第二个 WebGL 上下文。 */
import { CONFIG, STATE } from './config.js';
import { setNearSnowEnabled } from './snow.js';
import { reduceTreeDetail } from './tree.js';

const hex = (color) => '#' + color.toString(16).padStart(6, '0');
const rgb = (color) => [color >> 16, (color >> 8) & 255, color & 255];
let sky;
let monitor = false;
let interval = 0;
let frames = 0;
let level = 0;

export function initAtmosphere() {
    const { colors } = CONFIG;
    const style = document.body.style;
    style.setProperty('--sky-base', hex(colors.bg));
    style.setProperty('--sky-glow', hex(colors.skyGlow));
    style.setProperty('--sky-snow', hex(colors.snowTint));

    sky = document.createElement('div');
    sky.id = 'night-sky';
    sky.setAttribute('aria-hidden', 'true');
    for (let band = 0; band < 2; band++) sky.appendChild(makeRibbon(band, colors.aurora));

    const stars = document.createElement('div');
    stars.id = 'night-stars';
    for (let layer = 0; layer < 3; layer++) {
        const cluster = document.createElement('span');
        const count = CONFIG.activeQuality === 'low' ? 13 : 20;
        const shadows = Array.from({ length: count }, () =>
            `${(Math.random() * 99).toFixed(2)}vw ${(Math.random() * 97).toFixed(2)}vh 0 currentColor`);
        cluster.style.boxShadow = shadows.join(',');
        stars.appendChild(cluster);
    }
    sky.append(stars);
    const ridges = document.createElement('div');
    ridges.className = 'sky-ridges';
    sky.append(ridges);
    document.body.prepend(sky);
    monitor = CONFIG.activeQuality === 'medium' && matchMedia('(any-pointer: coarse)').matches;
}

function makeRibbon(band, palette) {
    const canvas = document.createElement('canvas');
    canvas.className = 'aurora-ribbon';
    canvas.width = 720;
    canvas.height = 224;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(canvas.width, canvas.height);
    const brighter = rgb(palette[band]);
    const upper = rgb(palette[2]);

    // 一条弯曲的细亮边加上向上渐隐的光幕，细条纹模拟帘状极光。
    for (let col = 0; col < canvas.width; col++) {
        const x = col / (canvas.width - 1);
        const phase = band * 2.2;
        const bottom = 0.68 + Math.sin(x * Math.PI * 2 + phase) * 0.17
            + Math.sin(x * Math.PI * 4 + 0.7 + phase) * 0.048;
        const rays = 0.77 + Math.sin(x * 105 + Math.sin(x * 22) * 3) * 0.13 + Math.sin(x * 219) * 0.06;
        const edge = Math.sin(x * Math.PI) ** 0.75;
        for (let row = 0; row < canvas.height; row++) {
            const height = bottom - row / (canvas.height - 1);
            const rim = Math.exp(-((height / 0.038) ** 2));
            const veil = height >= 0 ? Math.exp(-height / 0.145) : Math.exp(height / 0.028);
            const feather = 1 - Math.min(1, Math.max(0, height - 0.18) / 0.23);
            const alpha = edge * rays * (rim * 0.24 + veil * feather * 0.47);
            const tint = Math.min(1, Math.max(0, height) / 0.29);
            const p = (row * canvas.width + col) * 4;
            for (let i = 0; i < 3; i++) image.data[p + i] = brighter[i] + (upper[i] - brighter[i]) * tint;
            image.data[p + 3] = alpha * 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
}

export function updateAtmosphere(dt) {
    if (!monitor || STATE.opening || document.hidden) return;
    interval += dt;
    frames++;
    if (interval < 3.2) return;

    if (frames / interval < 50) {
        // 烟花已撤下。低帧率时先去近雪，再暂停极光，最后减点；保持像素倍率。
        if (level === 0) setNearSnowEnabled(false);
        else if (level === 1) sky.classList.add('aurora-still');
        else if (!reduceTreeDetail()) monitor = false;
        level++;
    }
    interval = 0;
    frames = 0;
}
