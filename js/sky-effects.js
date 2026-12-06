import { CONFIG, STATE } from './config.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let canvas;
let brush;
let effect;
let elapsed = 0;
let nextFirework = 2.4;
let nextSleigh = 10;
let fireworkSide = 1;
let sleighTexture;
let fireworkTexture;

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
    const sleighImage = new Image();
    sleighImage.addEventListener('load', () => {
        const texture = document.createElement('canvas');
        texture.width = 920;
        texture.height = 380;
        const ctx = texture.getContext('2d');
        ctx.drawImage(sleighImage, 0, 184, 1840, 760, 0, 0, 920, 380);
        liftLights(ctx);
        sleighTexture = texture;
    }, { once: true });
    sleighImage.src = new URL('../assets/santa-sleigh.webp', import.meta.url);
    if (fireworks) {
        const photo = new Image();
        photo.addEventListener('load', () => {
            // Sample the upper gold burst and feather the crop at the edges.
            const texture = document.createElement('canvas');
            texture.width = texture.height = 360;
            const ctx = texture.getContext('2d');
            ctx.drawImage(photo, 402, 0, 472, 448, 0, 0, 360, 360);
            const edge = ctx.createRadialGradient(180, 176, 67, 180, 176, 175);
            edge.addColorStop(0, '#fff');
            edge.addColorStop(.73, '#fffd');
            edge.addColorStop(1, '#fff0');
            ctx.globalCompositeOperation = 'destination-in';
            ctx.fillStyle = edge;
            ctx.fillRect(0, 0, 360, 360);
            liftLights(ctx);
            fireworkTexture = texture;
        }, { once: true });
        photo.src = new URL('../assets/firework-sullivan.jpg', import.meta.url);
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
    const sleighReady = elapsed >= nextSleigh && sleighTexture;
    if (!effect && (sleighReady || (fireworks && elapsed >= nextFirework))) {
        const type = sleighReady ? 'sleigh' : 'firework';
        const duration = sleighReady ? 4.2 : 2.8;
        effect = { type, started: elapsed, duration, side: sleighReady ? 1 : fireworkSide };
        if (sleighReady) nextSleigh = elapsed + 14 + Math.random() * 4;
        if (type === 'firework') {
            fireworkSide *= -1;
            nextFirework = elapsed + 3.9 + Math.random() * 1.4;
            effect.y = .27 + Math.random() * .16;
            const amount = CONFIG.activeQuality === 'high' ? 70 : 48;
            effect.sparks = Array.from({ length: amount }, (_, index) => ({
                angle: index * 2 * Math.PI / amount + Math.random() * .19,
                speed: .45 + Math.random() * .6,
                color: ['#ffd5a2', '#eb9bce', '#bfabff'][index % 3],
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
    if (effect.type === 'sleigh') drawSleigh(ctx, width, height, t, effect.side);
    else drawFirework(ctx, width, height, t);
    ctx.restore();
}

function drawFirework(ctx, width, height, t) {
    const x = width * (effect.side < 0 ? .135 : .865);
    const y = height * effect.y;
    const size = Math.min(width * .215, height * .229);
    const expansion = 1 - Math.exp(-t * 6.1);
    const previous = 1 - Math.exp(-Math.max(0, t - .086) * 6.1);
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(.7, size * .011);
    const flash = ctx.createRadialGradient(x, y, 0, x, y, size * (.12 + t * .29));
    flash.addColorStop(0, '#ffcfaa');
    flash.addColorStop(1, '#e593bc00');
    ctx.fillStyle = flash;
    ctx.globalAlpha = (1 - t) ** 4 * .52;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
    if (fireworkTexture) {
        const radius = size * (.13 + .93 * expansion);
        const opacity = Math.min(1, t * 13) * (1 - t) ** 1.38;
        ctx.globalAlpha = opacity * .94;
        ctx.drawImage(fireworkTexture, x - radius, y - radius + size * t * t * .17, radius * 2, radius * 2);
    }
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

function drawSleigh(ctx, width, height, t) {
    const spriteWidth = Math.min(width * .46, height * .52);
    const spriteHeight = spriteWidth * 0.413;
    const x = -spriteWidth + t * (width + spriteWidth * 2);
    const portrait = width < height;
    const y = height * (portrait ? .136 : .152) + Math.sin(t * Math.PI) * height * .016;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(t * 10, (1 - t) * 10, 1) * .97;
    ctx.drawImage(sleighTexture, x, y - spriteHeight / 2, spriteWidth, spriteHeight);
}
