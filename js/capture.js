import * as THREE from 'three';
import { renderer } from './scene.js';
import { createCardTree } from './tree.js';
import { cardPhoto } from './opening.js';
import { splitGraphemes } from './greeting.js';
import { greetingFontsReady, contentLayout, fitCardPhoto } from './greeting-layout.js';

/**
 * @returns {Promise<boolean>} 是否成功触发保存
 */
export async function saveImage() {
    await greetingFontsReady();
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
    const scaleX = gl.width / innerWidth;
    const scaleY = gl.height / innerHeight;
    const layout = contentLayout(Boolean(photo));
    renderTree(ctx, gl, layout, scaleX, scaleY);

    ctx.save();
    ctx.scale(scaleX, scaleY);
    if (photo) drawPhoto(ctx, photo, layout);
    drawGreeting(ctx);
    ctx.restore();
}

function renderTree(ctx, gl, layout, scaleX, scaleY) {
    const { cardScene, cardPoints } = createCardTree();
    const density = Math.min(layout.treeWidth * scaleX / 27, layout.areaHeight * scaleY / 34);
    cardPoints.material.size *= density / renderer.getPixelRatio();
    const left = -layout.treeCenterX * scaleX / density;
    const top = layout.centerY * scaleY / density + 1.8;
    const camera = new THREE.OrthographicCamera(
        left, left + gl.width / density, top, top - gl.height / density, 0.1, 200
    );
    camera.position.z = 60;
    try {
        renderer.render(cardScene, camera);
        ctx.drawImage(gl, 0, 0);
    } finally {
        for (const child of cardScene.children) {
            if (child.isPoints) {
                child.geometry.dispose();
                child.material.dispose();
            }
        }
    }
}

function drawPhoto(ctx, photo, layout) {
    const { width: w, height: h } = fitCardPhoto(layout, photo.width, photo.height);
    const x = layout.photoCenterX - w / 2;
    const y = layout.centerY - h / 2;
    ctx.save();
    ctx.shadowColor = '#0006';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.roundRect(x - 3.5, y - 3.5, w + 7, h + 7, 3);
    ctx.fillStyle = '#22192a';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#e7bb72';
    ctx.stroke();
    ctx.drawImage(photo, x, y, w, h);
    ctx.restore();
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

    for (const label of panel.querySelectorAll('h1, p:not([hidden])')) {
        const style = getComputedStyle(label);
        if (label.id === 'christmas-countdown') {
            const badge = label.getBoundingClientRect();
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(badge.x, badge.y, badge.width, badge.height, 12);
            ctx.fillStyle = style.backgroundColor;
            ctx.fill();
            ctx.strokeStyle = style.borderColor;
            ctx.stroke();
            ctx.restore();
        }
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
