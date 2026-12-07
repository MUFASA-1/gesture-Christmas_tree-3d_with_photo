import { CONFIG, STATE } from './config.js';
import { isDemoMode } from './demo.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let canvas;
let brush;
let effect;
let elapsed = 0;
let nextFirework = 2.4;
let nextSleigh = 10;
let fireworkSide = 1;
let sleighTexture;
let sleighParts;
const bursts = {};
let fireworks = true;

// Coordinates in the 920 × 488 sleigh sprite. The runners are part of the fixed layer.
const joints = [
    { pivot: [365, 213], box: [349, 188, 104, 57], outline: [[352, 194], [371, 191],
        [400, 194], [413, 200], [433, 199], [448, 207], [444, 221], [432, 234],
        [411, 240], [381, 239], [352, 228]] },
    { pivot: [653, 310], box: [523, 295, 164, 126], outline: [[626, 299], [670, 299],
        [684, 320], [674, 337], [645, 350], [620, 352], [592, 376], [569, 407],
        [535, 419], [527, 407], [534, 391], [575, 353], [592, 324]] },
    { pivot: [813, 306], box: [770, 291, 118, 107], outline: [[773, 309], [801, 292],
        [831, 293], [883, 298], [884, 323], [873, 350], [846, 382], [818, 392],
        [777, 393], [772, 373], [791, 355], [811, 337], [818, 320], [782, 323]] },
];

function liftLights(ctx) {
    const { width, height } = ctx.canvas;
    const pixels = ctx.getImageData(0, 0, width, height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
        const peak = Math.max(data[i], data[i + 1], data[i + 2]);
        const light = Math.max(0, (peak - 7) / 248);
        if (light > 0) {
            for (let channel = i; channel < i + 3; channel++) data[channel] = Math.max(0, data[channel] - 7) / light;
        }
        data[i + 3] *= light;
    }
    ctx.putImageData(pixels, 0, 0);
}

function outlinePath(ctx, outline) {
    ctx.beginPath();
    outline.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
}

function prepareSleigh(image) {
    const body = document.createElement('canvas');
    body.width = 920;
    body.height = 488;
    const ctx = body.getContext('2d');
    ctx.drawImage(image, 0, 184, 1840, 976, 0, 0, body.width, body.height);
    liftLights(ctx);
    sleighParts = joints.map(({ box: [x, y, w, h], pivot, outline }) => {
        const part = document.createElement('canvas');
        part.width = w;
        part.height = h;
        const layer = part.getContext('2d');
        layer.translate(-x, -y);
        outlinePath(layer, outline);
        layer.clip();
        layer.drawImage(body, 0, 0);
        return { part, x, y, pivot };
    });
    ctx.globalCompositeOperation = 'destination-out';
    for (const { outline } of joints) {
        outlinePath(ctx, outline);
        ctx.fill();
    }
    sleighTexture = body;
}

function prepareBurst(name, image) {
    const atlas = document.createElement('canvas');
    atlas.width = Math.min(image.width, 480);
    atlas.height = Math.round(image.height * atlas.width / image.width);
    const ctx = atlas.getContext('2d');
    ctx.drawImage(image, 0, 0, atlas.width, atlas.height);
    liftLights(ctx);
    if (name === 'cluster') {
        const crops = {
            violet: [.018, .006, .608, .59],
            blue: [.624, .346, .283, .269],
            pink: [.443, .518, .499, .463],
        };
        for (const [color, [x, y, w, h]] of Object.entries(crops)) {
            const layer = document.createElement('canvas');
            layer.width = layer.height = 240;
            const layerCtx = layer.getContext('2d');
            layerCtx.drawImage(atlas, x * atlas.width, y * atlas.height, w * atlas.width, h * atlas.height, 0, 0, 240, 240);
            const edge = layerCtx.createRadialGradient(120, 120, 76, 120, 120, 120);
            edge.addColorStop(0, '#fff');
            edge.addColorStop(1, '#fff0');
            layerCtx.globalCompositeOperation = 'destination-in';
            layerCtx.fillStyle = edge;
            layerCtx.fillRect(0, 0, 240, 240);
            bursts[color] = layer;
        }
    } else bursts[name] = atlas;
}

export function initSkyEffects(sky) {
    if (!CONFIG.colors.crown) return;
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    sky.append(canvas);
    brush = canvas.getContext('2d');
    fireworks = CONFIG.activeQuality !== 'low';
    const sleighImage = new Image();
    sleighImage.addEventListener('load', () => prepareSleigh(sleighImage), { once: true });
    sleighImage.src = new URL('../assets/santa-sleigh.webp', import.meta.url);
    if (fireworks) {
        for (const name of ['rose', 'willow', 'cluster', 'heart']) {
            const image = new Image();
            image.addEventListener('load', () => prepareBurst(name, image), { once: true });
            image.src = new URL('../assets/firework-' + name + '.webp', import.meta.url);
        }
    }
}

export function disableFireworks() {
    fireworks = false;
}

export function updateSkyEffects(dt) {
    if (!canvas || document.hidden) return;
    if (reduceMotion.matches) {
        canvas.hidden = true;
        effect = null;
        return;
    }
    if (STATE.opening) return;
    elapsed += dt;
    const sleighReady = elapsed >= nextSleigh && sleighTexture && (!isDemoMode() || STATE.mode === 'TREE');
    if (!effect && (sleighReady || (fireworks && elapsed >= nextFirework))) {
        const type = sleighReady ? 'sleigh' : 'firework';
        const duration = sleighReady ? 4.5 : 4.1;
        effect = { type, started: elapsed, duration, side: sleighReady ? 1 : fireworkSide };
        if (sleighReady) nextSleigh = elapsed + 14 + Math.random() * 4;
        if (type === 'firework') {
            fireworkSide *= -1;
            nextFirework = elapsed + 4.55 + Math.random() * 1.05;
            effect.y = .27 + Math.random() * .055;
            const amount = CONFIG.activeQuality === 'high' ? 78 : 54;
            effect.sparks = Array.from({ length: amount }, (_, index) => ({
                angle: index * 2 * Math.PI / amount + Math.random() * .19,
                speed: .49 + Math.random() * .54,
                bend: (Math.random() - .5) * .40,
                life: .56 + Math.random() * .44,
                phase: Math.random() * Math.PI * 2,
                color: (fireworkSide > 0 ? ['#ffdfaa', '#f5a275', '#fff3cb'] : ['#ee9cbc', '#d4acff', '#ffdbc9'])[index % 3],
            }));
        }
    }
    if (!effect) return;
    if (elapsed >= effect.started + effect.duration || (!fireworks && effect.type === 'firework')) {
        effect = null;
        canvas.hidden = true;
        return;
    }
    // Background artwork only needs one backing pixel per CSS pixel.
    const width = Math.max(1, innerWidth);
    const height = Math.max(1, innerHeight);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.hidden = false;
    brush.clearRect(0, 0, width, height);
    drawSkyEffects(brush, width, height);
}

export function drawSkyEffects(ctx, width, height) {
    if (!effect || reduceMotion.matches) return;
    const t = (elapsed - effect.started) / effect.duration;
    ctx.save();
    if (effect.type === 'sleigh') drawSleigh(ctx, width, height, t);
    else drawFirework(ctx, width, height, t);
    ctx.restore();
}

const easeOut = t => 1 - (1 - t) ** 3;
const clamp = x => Math.max(0, Math.min(1, x));

function drawBloom(ctx, image, x, y, size, age) {
    if (!image || age <= 0 || age >= 1) return;
    const radius = size * (.17 + .83 * easeOut(clamp(age * 2.15)));
    ctx.save();
    ctx.globalAlpha = Math.min(1, age * 14) * (1 - clamp((age - .35) / .65)) ** 1.14;
    ctx.beginPath();
    ctx.arc(x, y, radius * (.24 + .53 * easeOut(clamp(age * 2.8))), 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(image, x - radius / 2, y - radius / 2, radius, radius);
    ctx.restore();
}

function drawWillow(ctx, x, y, size, age) {
    const image = bursts.willow;
    if (!image || age <= 0 || age >= 1) return;
    const opening = easeOut(clamp(age * 2));
    const rise = size * (.50 + .50 * opening);
    const down = size * (1.15 + .16 * age);
    const visible = Math.min(image.height, Math.ceil(image.height * clamp(age * 1.54 + .12)));
    ctx.globalAlpha = Math.min(1, age * 8) * (1 - clamp((age - .44) / .56)) ** 1.4;
    ctx.drawImage(image, 0, 0, image.width, visible, x - rise / 2, y - down * .13, rise, down * visible / image.height);
}

function drawHeart(ctx, x, y, size, age) {
    const image = bursts.heart;
    if (!image || age <= 0 || age >= 1) return;
    const reach = clamp(age * 2.55) * Math.PI;
    const span = size * (.73 + .27 * easeOut(clamp(age * 2)) + .022 * Math.sin(age * 20));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, span, Math.PI / 2 - reach, Math.PI / 2 + reach);
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = Math.min(1, age * 10) * (1 - clamp((age - .54) / .46));
    ctx.drawImage(image, x - span / 2, y - span / 2, span, span);
    ctx.restore();
}

function drawTrails(ctx, x, y, radius, age) {
    if (age < 0 || age > 1) return;
    const reach = tau => 1 - Math.exp(-tau * 3.9);
    const now = reach(age);
    const tail = Math.max(0, age - .19);
    const before = reach(tail);
    const gravity = age * age * radius * .68;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(.72, radius * .014);
    for (const { angle, speed, bend, life, phase, color } of effect.sparks) {
        if (age >= life) continue;
        const vx = Math.cos(angle) * radius * speed;
        const vy = Math.sin(angle) * radius * speed;
        const flutter = .70 + .30 * Math.sin(age * 24 + phase);
        ctx.globalAlpha = Math.min(1, age * 10) * (1 - age / life) ** 1.65 * flutter;
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x + vx * before, y + vy * before + tail * tail * radius * .56);
        ctx.quadraticCurveTo(x + vx * (before + now) / 2 + bend * radius * age,
            y + vy * (before + now) / 2 + gravity * .46, x + vx * now, y + vy * now + gravity);
        ctx.stroke();
        ctx.fillRect(x + vx * now, y + vy * now + gravity, ctx.lineWidth, ctx.lineWidth);
    }
}

function drawFirework(ctx, width, height, t) {
    const side = effect.side;
    const x = width * (side < 0 ? .22 : .78);
    const opposite = width - x;
    const y = height * effect.y;
    const size = Math.min(width * .47, height * .40);
    const stage = t * effect.duration;
    ctx.globalCompositeOperation = 'screen';
    if (stage < .49) {
        const rise = easeOut(stage / .49);
        const lead = y + size * .77 * (1 - rise);
        const tail = lead + size * (.08 + .13 * (1 - rise));
        const glow = ctx.createLinearGradient(x, lead, x, tail);
        glow.addColorStop(0, '#fff6cc');
        glow.addColorStop(1, '#ff94cb00');
        ctx.strokeStyle = glow;
        ctx.lineWidth = Math.max(1.4, size * .018);
        ctx.beginPath();
        ctx.moveTo(x, lead);
        ctx.quadraticCurveTo(x + size * .035, (tail + lead) / 2, x + size * .06, tail);
        ctx.stroke();
    }
    drawBloom(ctx, bursts.rose, x, y, size, (stage - .48) / 1.86);
    drawTrails(ctx, x, y, size * .45, (stage - .48) / 2.0);
    drawBloom(ctx, bursts.violet, opposite, y - size * .17, size * .63, (stage - .74) / 1.42);
    drawBloom(ctx, bursts.blue, opposite - side * size * .19, y + size * .12, size * .37,
        (stage - .96) / 1.28);
    drawBloom(ctx, bursts.pink, opposite + side * size * .15, y + size * .25, size * .48,
        (stage - 1.14) / 1.32);
    drawWillow(ctx, x, y + size * .09, size * .78, (stage - 1.32) / 2.67);
    drawHeart(ctx, opposite, y + size * .18, size * .86, (stage - 2.07) / 1.94);
}

function drawJoint(ctx, joint, angle) {
    const { pivot: [x, y], part } = joint;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(part, joint.x - x, joint.y - y);
    ctx.restore();
}

function drawWhip(ctx, x, y, phase) {
    const ripple = Math.sin(phase * Math.PI * 2);
    const snap = Math.sin(phase * Math.PI) ** 2;
    ctx.save();
    ctx.globalAlpha *= .29 + snap * .70;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 32, y - 25 - snap * 32, x + 30 + snap * 66, y - 88 + ripple * 28,
        x + 73 + snap * 63, y - 83 - ripple * 53);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#f176c463';
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fff1cb';
    ctx.stroke();
    ctx.restore();
}

function drawSleigh(ctx, width, height, t) {
    const portrait = width < height;
    const spriteWidth = Math.min(width * .42, height * .24);
    const margin = width * .032;
    const x = margin + t * (width - 2 * margin - spriteWidth);
    const y = height * (portrait ? .084 : .070) - Math.sin(t * Math.PI) * height * .008;
    const stride = t * Math.PI * 17;
    const phase = (t * 2.75 + .06) % 1;
    const angle = -.50 * Math.sin(Math.PI * phase) ** 2 + .20 * Math.sin(phase * Math.PI * 2);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(t * 10, (1 - t) * 10, 1) * .97;
    ctx.translate(x, y + Math.sin(stride) * spriteWidth * .012);
    ctx.scale(spriteWidth / 920, spriteWidth / 920);
    ctx.drawImage(sleighTexture, 0, 0);
    drawJoint(ctx, sleighParts[0], angle);
    drawJoint(ctx, sleighParts[1], Math.sin(stride) * .26);
    drawJoint(ctx, sleighParts[2], Math.sin(stride + Math.PI) * .30);
    const [px, py] = sleighParts[0].pivot;
    const handX = px + 68 * Math.cos(angle) - 9 * Math.sin(angle);
    const handY = py + 68 * Math.sin(angle) + 9 * Math.cos(angle);
    drawWhip(ctx, handX, handY, phase);
}
