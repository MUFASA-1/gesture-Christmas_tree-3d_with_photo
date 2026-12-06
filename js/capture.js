import * as THREE from 'three';
import { camera, renderer, scene } from './scene.js';
import { drawAtmosphere } from './atmosphere.js';
import { splitGraphemes } from './greeting.js';
import { greetingFontsReady } from './greeting-layout.js';

/**
 * @returns {Promise<boolean>} 是否成功触发保存
 */
export async function saveImage() {
    await greetingFontsReady();
    const canvas = await captureFrame();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;

    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `christmas-tree-${stamp}.png`;

    // 不能用 `'download' in link` 做特性检测 —— 这个属性在所有浏览器上都存在，
    // 包括那些会直接忽略它的 iOS Safari，所以分支永远走不到 else。
    // 只能认平台：iOS 上直接开新标签，让用户长按保存。
    const opened = isIOS() ? window.open(url, '_blank') : clickDownload(url, filename);

    // 给浏览器一点时间读完 blob 再释放
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    // 弹窗被拦截时如实返回 false，不然界面会显示「已保存」但其实什么也没发生
    return Boolean(opened);
}

function clickDownload(url, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return true;
}

function isIOS() {
    // iPadOS 13 起 userAgent 伪装成 Mac，得靠触摸点数量再确认一次
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function captureFrame() {
    const width = innerWidth;
    const height = innerHeight;
    const gl = renderer.domElement;
    const originalRatio = renderer.getPixelRatio();
    const originalSize = renderer.getSize(new THREE.Vector2());
    const context = renderer.getContext();
    const renderLimit = context.getParameter(context.MAX_RENDERBUFFER_SIZE);
    const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS);
    const ratio = Math.min(Math.max(2, 2160 / width),
        renderLimit / Math.max(width, height), viewport[0] / width, viewport[1] / height,
        Math.sqrt(16e6 / (width * height)));

    const snapshot = new Image();
    let canvas;
    let dataURL;
    try {
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
        renderer.render(scene, camera);
        dataURL = gl.toDataURL('image/png');
        canvas = document.createElement('canvas');
        canvas.width = gl.width;
        canvas.height = gl.height;
    } finally {
        renderer.setPixelRatio(originalRatio);
        renderer.setSize(originalSize.x, originalSize.y, false);
        renderer.render(scene, camera);
    }

    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / width, canvas.height / height);
    drawAtmosphere(ctx, width, height, canvas.width / width);
    snapshot.src = dataURL;
    return snapshot.decode().then(() => {
        ctx.drawImage(snapshot, 0, 0, width, height);
        drawOpenPhoto(ctx);
        drawGreeting(ctx);
        return canvas;
    });
}

function drawOpenPhoto(ctx) {
    for (const frame of document.querySelectorAll('#card-photo:not([hidden]), #photo-view:not([hidden])')) {
        const image = frame.firstElementChild;
        if (!image.complete || !image.naturalWidth) continue;
        const box = frame.getBoundingClientRect();
        const photo = image.getBoundingClientRect();
        const style = getComputedStyle(frame);
        const imageStyle = getComputedStyle(image);
        const purple = document.body.dataset.style === 'purple';
        ctx.save();
        ctx.globalAlpha = Number(style.opacity);
        ctx.shadowColor = 'rgba(0,0,0,.45)';
        ctx.shadowBlur = purple ? 36 : 50;
        ctx.shadowOffsetY = purple ? 16 : 18;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.width, box.height, parseFloat(style.borderTopLeftRadius));
        ctx.fillStyle = style.backgroundColor;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = style.borderColor;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(photo.x, photo.y, photo.width, photo.height, parseFloat(imageStyle.borderTopLeftRadius));
        ctx.clip();
        ctx.drawImage(image, photo.x, photo.y, photo.width, photo.height);
        ctx.restore();
    }
}

function drawGreeting(ctx) {
    const panel = document.getElementById('greeting');
    const box = panel.getBoundingClientRect();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, 12);
    ctx.fillStyle = getComputedStyle(panel).backgroundColor;
    ctx.fill();

    for (const rule of panel.querySelectorAll('.greeting-rule')) {
        const rect = rule.getBoundingClientRect();
        ctx.fillStyle = getComputedStyle(rule).backgroundColor;
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    }

    for (const label of panel.querySelectorAll('h1, p:not([hidden], #christmas-countdown)')) {
        const style = getComputedStyle(label);
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = style.color;
        ctx.shadowColor = label.id === 'greeting-title' ? style.getPropertyValue('--greeting-glow').trim() : 'transparent';
        ctx.shadowBlur = parseFloat(style.fontSize) * 0.15;

        for (const { text, rect } of textLines(label)) {
            const metrics = ctx.measureText(text);
            const baseline = rect.y + (rect.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
            ctx.fillText(text, rect.x + rect.width / 2, baseline);
        }
    }
}

function textLines(label) {
    const node = label.firstChild;
    const range = document.createRange();
    const lines = [];
    let start = 0;
    let end = 0;
    let top;
    const pushLine = () => {
        range.setStart(node, start);
        range.setEnd(node, end);
        lines.push({ text: node.data.slice(start, end).trim(), rect: range.getBoundingClientRect() });
    };
    for (const character of splitGraphemes(node.data)) {
        range.setStart(node, end);
        range.setEnd(node, end + character.length);
        const nextTop = range.getBoundingClientRect().top;
        if (top !== undefined && Math.abs(nextTop - top) > 2) {
            pushLine();
            start = end;
        }
        top = nextTop;
        end += character.length;
    }
    if (end > start) pushLine();
    return lines;
}
