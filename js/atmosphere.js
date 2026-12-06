/** 夜空使用一次性渐变贴图和合成层动画，避免常驻的第二个 WebGL 上下文。 */
import { CONFIG, STATE } from './config.js';
import { setNearSnowEnabled } from './snow.js';
import { reduceTreeDetail } from './tree.js';
import { initSkyEffects, updateSkyEffects, drawSkyEffects, disableFireworks } from './sky-effects.js';

const hex = (color) => '#' + color.toString(16).padStart(6, '0');
const rgb = (color) => [color >> 16, (color >> 8) & 255, color & 255];
const ridgeProfiles = [
    [[0, .70], [.06, .56], [.13, .26], [.18, .44], [.25, .10], [.31, .38], [.36, .32], [.44, .65],
        [.51, .41], [.58, .29], [.62, .44], [.69, .08], [.76, .41], [.81, .35], [.90, .57], [.95, .35], [1, .48]],
    [[0, .81], [.06, .69], [.14, .54], [.21, .78], [.28, .47], [.34, .70], [.41, .54], [.48, .77],
        [.57, .59], [.65, .33], [.73, .67], [.79, .47], [.88, .73], [.95, .58], [1, .65]],
    [[0, .87], [.09, .78], [.15, .66], [.23, .79], [.30, .66], [.40, .85], [.49, .76], [.56, .88],
        [.66, .72], [.73, .88], [.81, .74], [.90, .88], [.96, .70], [1, .80]],
];
let sky;
const ribbons = [];
const starLayers = [];
let resizeTimer;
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
    for (let band = 0; band < 2; band++) {
        const canvas = document.createElement('canvas');
        canvas.className = 'aurora-ribbon';
        ribbons.push(canvas);
        sky.append(canvas);
    }

    const stars = document.createElement('div');
    stars.id = 'night-stars';
    for (let layer = 0; layer < 3; layer++) {
        const cluster = document.createElement('span');
        const count = CONFIG.activeQuality === 'low' ? 13 : 20;
        const points = Array.from({ length: count }, () => [Math.random() * 0.99, Math.random() * 0.97]);
        cluster.style.boxShadow = points.map(([x, y]) =>
            `${(x * 100).toFixed(2)}vw ${(y * 100).toFixed(2)}vh 0 currentColor`).join(',');
        stars.appendChild(cluster);
        starLayers.push({ cluster, points });
    }
    sky.append(stars);
    initSkyEffects(sky);
    const ridges = document.createElement('div');
    ridges.className = 'sky-ridges';
    ridgeProfiles.forEach((profile, index) => {
        const layer = document.createElement('i');
        const polygon = points => `polygon(${points.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(',')})`;
        const lip = profile.slice().reverse().map(([x, y]) => [x, y + 0.013]);
        const color = ridgeColor(index);
        layer.style.clipPath = polygon([...profile, [1, 1], [0, 1]]);
        layer.style.setProperty('--ridge-lip', polygon([...profile, ...lip]));
        layer.style.background = `linear-gradient(${color.top}, ${color.bottom})`;
        layer.style.color = color.edge;
        ridges.append(layer);
    });
    sky.append(ridges);
    document.body.prepend(sky);
    redrawRibbons();
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(redrawRibbons, 100);
    });
    monitor = CONFIG.activeQuality === 'medium' && matchMedia('(any-pointer: coarse)').matches;
}

function redrawRibbons() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    ribbons.forEach((canvas, band) => {
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (canvas.width === width && canvas.height === height && canvas.dataset.ready) return;
        canvas.width = width;
        canvas.height = height;
        paintRibbon(canvas, band, CONFIG.colors.aurora);
        canvas.dataset.ready = 'true';
    });
}

function paintRibbon(canvas, band, palette) {
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(canvas.width, canvas.height);
    const brighter = rgb(palette[band]);
    const upper = rgb(palette[2]);

    // 一条弯曲的细亮边加上向上渐隐的光幕，细条纹模拟帘状极光。
    for (let col = 0; col < canvas.width; col++) {
        const x = col / (canvas.width - 1);
        const phase = band * 2.2;
        const bottom = 0.68 + Math.sin(x * Math.PI * 2 + phase) * 0.17
            + Math.sin(x * Math.PI * 4 + 0.7 + phase) * (CONFIG.colors.crown ? 0.09 : 0.048);
        const rays = 0.77 + Math.sin(x * 105 + Math.sin(x * 22) * 3) * 0.13 + Math.sin(x * 219) * 0.06;
        const clearCenter = CONFIG.colors.crown ? 1 - 0.83 * Math.exp(-(((x - 0.50) / 0.17) ** 2)) : 1;
        const edge = Math.sin(x * Math.PI) ** 0.75 * clearCenter;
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
}

function skyColor(base, tint, amount) {
    const color = rgb(base).map((value, i) => Math.round(value + (rgb(tint)[i] - value) * amount));
    return `rgb(${color.join(',')})`;
}

function ridgeColor(index) {
    const { bg, snowTint } = CONFIG.colors;
    const subdued = CONFIG.colors.crown;
    return {
        top: skyColor(bg, snowTint, (subdued ? [0.15, 0.09, 0.045] : [0.22, 0.12, 0.06])[index]),
        bottom: skyColor(bg, 0x050814, [0.15, 0.52, 0.88][index]),
        edge: skyColor(bg, snowTint, (subdued ? [0.15, 0.09, 0.05] : [0.23, 0.16, 0.10])[index]),
    };
}

export function drawAtmosphere(ctx, width, height, exportScale) {
    const { bg, skyGlow, snowTint } = CONFIG.colors;
    const base = ctx.createLinearGradient(0, 0, 0, height);
    base.addColorStop(0, hex(bg));
    base.addColorStop(1, skyColor(bg, skyGlow, 0.20));
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    for (const ribbon of ribbons) {
        const style = getComputedStyle(ribbon);
        const matrix = style.transform === 'none' ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(style.transform);
        const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
        ctx.save();
        ctx.globalAlpha = Number(style.opacity);
        if ('filter' in ctx && style.filter !== 'none') ctx.filter = `blur(${14 * exportScale}px)`;
        ctx.translate(ribbon.offsetLeft + ox, ribbon.offsetTop + oy);
        ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
        ctx.drawImage(ribbon, -ox, -oy, ribbon.clientWidth, ribbon.clientHeight);
        ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = hex(snowTint);
    for (const { cluster, points } of starLayers) {
        const style = getComputedStyle(cluster);
        const radius = parseFloat(style.width) / 2;
        ctx.globalAlpha = Number(style.opacity);
        for (const [x, y] of points) {
            ctx.beginPath();
            ctx.arc(x * width + radius, y * height + radius, radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();

    drawSkyEffects(ctx, width, height);
    const ridgeHeight = Math.min(180, Math.max(65, height * 0.19));
    const ridgeTop = height - ridgeHeight;
    ridgeProfiles.forEach((profile, index) => {
        const { top, bottom, edge } = ridgeColor(index);
        const color = ctx.createLinearGradient(0, ridgeTop, 0, height);
        color.addColorStop(0, top);
        color.addColorStop(1, bottom);
        const trace = () => profile.forEach(([x, y], i) => {
            if (i === 0) ctx.moveTo(x * width, ridgeTop + y * ridgeHeight);
            else ctx.lineTo(x * width, ridgeTop + y * ridgeHeight);
        });
        ctx.beginPath();
        trace();
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.beginPath();
        trace();
        ctx.strokeStyle = edge;
        ctx.lineWidth = 0.8;
        ctx.stroke();
    });
}

export function updateAtmosphere(dt) {
    updateSkyEffects(dt);
    if (!monitor || STATE.opening || document.hidden) return;
    interval += dt;
    frames++;
    if (interval < 3.2) return;

    if (frames / interval < 50) {
        const stage = level - (CONFIG.colors.crown ? 1 : 0);
        if (stage === -1) disableFireworks();
        else if (stage === 0) setNearSnowEnabled(false);
        else if (stage === 1) sky.classList.add('aurora-still');
        else if (!reduceTreeDetail()) monitor = false;
        level++;
    }
    interval = 0;
    frames = 0;
}
