import * as THREE from 'three';
import { renderer } from './scene.js';
import { createCardTree } from './tree.js';
import { cardPhoto } from './opening.js';
import { greeting, splitGraphemes } from './greeting.js';

const TITLE = 'Merry Christmas';
const WATERMARK = '✦ Merry Christmas ✦';

/**
 * @returns {Promise<boolean>} 是否成功触发保存
 */
export async function saveImage() {
    const gl = renderer.domElement;

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');

    drawCard(ctx, gl, cardPhoto());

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

function drawCard(ctx, gl, photo) {
    const { width, height } = gl;
    const unit = Math.min(width, height) / 720;
    const margin = 34 * unit;
    const titleSize = 48 * unit;
    const titleY = margin + titleSize / 2;
    const cardBottom = height - 62 * unit;
    const nameStyle = getComputedStyle(document.getElementById('greeting-to'));
    const messageStyle = getComputedStyle(document.getElementById('greeting-message'));
    const name = greeting.to;
    ctx.font = `${messageStyle.fontWeight} ${titleSize * 0.4}px ${messageStyle.fontFamily}`;
    const messageLines = wrapLine(ctx, greeting.message, width - 3 * margin);
    const messageHeight = titleSize * 0.5;
    const nameHeight = name ? titleSize * 0.75 : 0;
    const greetingHeight = nameHeight + messageLines.length * messageHeight;
    const panelTop = titleY + titleSize * 0.8;
    const bodyTop = panelTop + (greetingHeight ? greetingHeight + 32 * unit : 0);
    const bodyHeight = cardBottom - bodyTop;
    const treeWidth = photo ? width * 0.48 : width;
    const photoWidth = width - treeWidth - margin * 1.35;

    renderTree(ctx, gl, treeWidth, bodyTop, bodyHeight);

    ctx.strokeStyle = 'rgba(255, 219, 144, 0.48)';
    ctx.lineWidth = unit;
    ctx.beginPath();
    ctx.roundRect(13 * unit, 13 * unit, width - 26 * unit, height - 26 * unit, 12 * unit);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${titleSize}px Cinzel, "Times New Roman", serif`;
    ctx.letterSpacing = `${3 * unit}px`;
    const gold = ctx.createLinearGradient(0, titleY - titleSize / 2, 0, titleY + titleSize / 2);
    gold.addColorStop(0, '#fff8e5');
    gold.addColorStop(1, '#eebb66');
    ctx.fillStyle = gold;
    ctx.fillText(TITLE, width / 2, titleY, width - margin * 2);
    ctx.letterSpacing = '0px';

    if (greetingHeight) {
        const panel = getComputedStyle(document.getElementById('greeting'));
        ctx.beginPath();
        ctx.roundRect(margin, panelTop, width - margin * 2, greetingHeight + 20 * unit, 12 * unit);
        ctx.fillStyle = panel.backgroundColor;
        ctx.fill();
        ctx.strokeStyle = panel.borderColor;
        ctx.stroke();
        ctx.fillStyle = panel.color;
        ctx.shadowColor = 'rgba(255, 192, 91, 0.55)';
        ctx.shadowBlur = 8 * unit;
        let y = panelTop + 10 * unit;
        if (name) {
            ctx.font = `${nameStyle.fontWeight} ${titleSize * 0.6}px ${nameStyle.fontFamily}`;
            ctx.fillText(name, width / 2, y + nameHeight / 2, width - margin * 3);
            y += nameHeight;
        }
        ctx.font = `${messageStyle.fontWeight} ${titleSize * 0.4}px ${messageStyle.fontFamily}`;
        for (const line of messageLines) {
            ctx.fillText(line, width / 2, y + messageHeight / 2);
            y += messageHeight;
        }
        ctx.shadowBlur = 0;
    }

    if (photo) drawPhoto(ctx, photo, treeWidth, bodyTop, photoWidth, bodyHeight, unit);

    ctx.textAlign = 'right';
    ctx.font = `400 ${13 * unit}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = 'rgba(255, 227, 173, 0.65)';
    ctx.fillText(WATERMARK, width - margin, height - margin);
}

function renderTree(ctx, gl, areaWidth, areaTop, areaHeight) {
    const cardScene = createCardTree();
    const density = Math.min(areaWidth / 22, areaHeight / 30);
    const left = -areaWidth / 2 / density;
    const top = (areaTop + areaHeight / 2) / density + 0.6;
    const camera = new THREE.OrthographicCamera(
        left, left + gl.width / density, top, top - gl.height / density, 0.1, 200
    );
    camera.position.z = 60;
    try {
        // 在同一个任务里读取 WebGL 缓冲，且不切换实时场景的粒子状态。
        renderer.render(cardScene, camera);
        ctx.drawImage(gl, 0, 0);
    } finally {
        for (const child of cardScene.children) {
            if (child.isInstancedMesh) child.dispose();
            if (child.isPoints) {
                child.geometry.dispose();
                child.material.dispose();
            }
        }
    }
}

function drawPhoto(ctx, photo, left, top, width, height, unit) {
    const padding = 7 * unit;
    const fit = Math.min((width - padding * 2) / photo.width, (height - padding * 2) / photo.height);
    const w = photo.width * fit;
    const h = photo.height * fit;
    const x = left + (width - w) / 2;
    const y = top + (height - h) / 2;
    ctx.beginPath();
    ctx.roundRect(x - padding, y - padding, w + padding * 2, h + padding * 2, 7 * unit);
    ctx.fillStyle = 'rgba(255, 233, 189, 0.12)';
    ctx.strokeStyle = '#e7bb72';
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(photo, x, y, w, h);
}

function wrapLine(ctx, text, maxWidth) {
    const lines = [];
    let line = '';
    for (const character of splitGraphemes(text)) {
        if (line && ctx.measureText(line + character).width > maxWidth) {
            lines.push(line.trim());
            line = '';
        }
        line += character;
    }
    if (line) lines.push(line.trim());
    return lines;
}
