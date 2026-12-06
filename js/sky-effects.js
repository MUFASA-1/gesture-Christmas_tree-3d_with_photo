import { CONFIG, STATE } from './config.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let canvas;
let brush;
let effect;
let elapsed = 0;
let nextEvent = 5.5;
let nextType = 'firework';
let fireworks = true;

export function initSkyEffects(sky) {
    if (!CONFIG.colors.crown) return;
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    sky.append(canvas);
    brush = canvas.getContext('2d');
    fireworks = CONFIG.activeQuality !== 'low';
    if (!fireworks) nextType = 'sleigh';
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
    if (!effect && elapsed >= nextEvent) {
        const type = fireworks ? nextType : 'sleigh';
        const duration = type === 'sleigh' ? 5.1 : 2.25;
        effect = { type, started: elapsed, duration, side: Math.random() < .5 ? -1 : 1 };
        if (type === 'firework') {
            effect.y = .24 + Math.random() * .20;
            const amount = CONFIG.activeQuality === 'high' ? 46 : 30;
            effect.sparks = Array.from({ length: amount }, (_, index) => ({
                angle: index * 2 * Math.PI / amount + Math.random() * .19,
                speed: .45 + Math.random() * .6,
                color: ['#ffd5a2', '#eb9bce', '#bfabff'][index % 3],
            }));
        }
        nextType = type === 'sleigh' ? 'firework' : 'sleigh';
        nextEvent = elapsed + duration + 5 + Math.random() * 5;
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
    if (effect.type === 'sleigh') drawSleigh(ctx, width, height, t, effect.side);
    else drawFirework(ctx, width, height, t);
    ctx.restore();
}

function drawFirework(ctx, width, height, t) {
    const x = width * (effect.side < 0 ? .135 : .865);
    const y = height * effect.y;
    const size = Math.min(width * .145, height * .172);
    const expansion = 1 - Math.exp(-t * 4.4);
    const previous = 1 - Math.exp(-Math.max(0, t - .07) * 4.4);
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(.7, size * .011);
    const flash = ctx.createRadialGradient(x, y, 0, x, y, size * (.12 + t * .29));
    flash.addColorStop(0, '#ffcfaa');
    flash.addColorStop(1, '#e593bc00');
    ctx.fillStyle = flash;
    ctx.globalAlpha = (1 - t) ** 4 * .52;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
    for (const { angle, speed, color } of effect.sparks) {
        const vx = Math.cos(angle) * speed * size;
        const vy = Math.sin(angle) * speed * size;
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.globalAlpha = (1 - t) ** 1.22 * .85;
        ctx.beginPath();
        ctx.moveTo(x + vx * previous, y + vy * previous + size * t * t * .22);
        ctx.lineTo(x + vx * expansion, y + vy * expansion + size * t * t * .31);
        ctx.stroke();
        ctx.fillRect(x + vx * expansion, y + vy * expansion + size * t * t * .31, ctx.lineWidth, ctx.lineWidth);
    }
}

function drawSleigh(ctx, width, height, t, direction) {
    const scale = Math.min(width * .0021, height * .0024);
    const x = direction > 0 ? width * (-.28 + t * 1.56) : width * (1.28 - t * 1.56);
    const top = height * (width < height ? .162 : .149);
    ctx.translate(x, top + Math.sin(t * 5) * height * .013);
    ctx.scale(direction * scale, scale);
    ctx.globalAlpha = Math.min(t * 8, (1 - t) * 8, 1) * .88;
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#edbe9b';
    ctx.fillStyle = '#efc3a0';

    // Runners, sleigh rim and reins.
    ctx.beginPath();
    ctx.moveTo(-72, 8);
    ctx.quadraticCurveTo(-48, 14, -34, 4);
    ctx.moveTo(-66, 2);
    ctx.lineTo(-65, 9);
    ctx.moveTo(-43, 0);
    ctx.lineTo(-43, 9);
    ctx.moveTo(-48, -7);
    ctx.quadraticCurveTo(-14, 3, 43, -7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-72, -9);
    ctx.quadraticCurveTo(-61, -5, -39, -9);
    ctx.lineTo(-38, -2);
    ctx.quadraticCurveTo(-58, 6, -70, 0);
    ctx.closePath();
    ctx.fillStyle = '#99536e';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b75273';
    ctx.beginPath();
    ctx.ellipse(-53, -12, 6.5, 9, -.30, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-59, -21);
    ctx.lineTo(-60, -30);
    ctx.quadraticCurveTo(-51, -28, -47, -22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe5c8';
    ctx.beginPath();
    ctx.ellipse(-51, -20, 3.9, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-59, -22, 11, 2.5);

    for (let i = 0; i < 3; i++) {
        ctx.save();
        const phase = t * 28 - i * .9;
        ctx.translate(-15 + i * 28, -3 + Math.sin(phase) * 1.6 - i * 2.8);
        ctx.fillStyle = i === 2 ? '#f7d4b0' : '#dca68e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 8, 3.8, -.13, 0, Math.PI * 2);
        ctx.ellipse(7, -3, 3.1, 4.5, .43, 0, Math.PI * 2);
        ctx.ellipse(11, -6.3, 4, 2.4, .25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(-11, -3);
        for (const n of [-1, 1]) {
            ctx.moveTo(n * 5, 2);
            ctx.lineTo(n * 6 + Math.sin(phase + n) * 4.5, 6);
            ctx.lineTo(n * 8 + Math.sin(phase + n) * 3.6, 7.5);
        }
        ctx.moveTo(9, -8);
        ctx.lineTo(6, -14);
        ctx.lineTo(7, -18);
        ctx.moveTo(7, -14);
        ctx.lineTo(3, -16);
        ctx.moveTo(10, -8);
        ctx.lineTo(11, -14);
        ctx.lineTo(13, -16);
        ctx.stroke();
        if (i === 2) {
            ctx.fillStyle = '#ffd195';
            ctx.fillRect(14, -6.5, 1.8, 1.8);
        }
        ctx.restore();
    }
}
