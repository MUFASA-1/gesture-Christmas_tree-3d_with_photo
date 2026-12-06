/**
 * 把当前画面导出成一张可以直接发出去的图片。
 *
 * 用户把自己的照片挂上树之后，最自然的下一步就是截图分享 —— 与其让他们
 * 用系统截图拍到一堆按钮，不如直接给一张干净的、带标题的成品图。
 */
import { composer, renderer } from './scene.js';

const TITLE = 'Merry Christmas';
const WATERMARK = '✦ Merry Christmas ✦';

/**
 * @returns {Promise<boolean>} 是否成功触发保存
 */
export async function saveImage() {
    const gl = renderer.domElement;

    // WebGL 默认会在合成后清空绘制缓冲，所以必须在同一个任务里先重绘再取像素
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(gl, 0, 0);
    drawTitle(ctx, canvas.width, canvas.height);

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

function drawTitle(ctx, width, height) {
    const scale = width / 1600;

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(252, 238, 167, 0.5)';
    ctx.shadowBlur = 40 * scale;

    const size = Math.round(52 * scale);
    ctx.font = `400 ${size}px Cinzel, "Times New Roman", serif`;
    ctx.letterSpacing = `${Math.round(6 * scale)}px`;

    const gradient = ctx.createLinearGradient(0, 60 * scale, 0, 60 * scale + size);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(1, '#eebb66');
    ctx.fillStyle = gradient;
    const card = document.getElementById('greeting');
    if (card.hidden) {
        ctx.fillText(TITLE, width / 2, (60 + 52) * scale);
    } else {
        const heading = document.querySelector('#ui-layer h1');
        const style = getComputedStyle(heading);
        const box = heading.getBoundingClientRect();
        const ratio = width / renderer.domElement.clientWidth;
        ctx.save();
        ctx.scale(ratio, ratio);
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        ctx.letterSpacing = style.letterSpacing;
        const color = ctx.createLinearGradient(0, box.top, 0, box.bottom);
        color.addColorStop(0, '#ffffff');
        color.addColorStop(1, '#eebb66');
        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.fillText(TITLE, box.left + box.width / 2, box.top + box.height / 2, width / ratio - 16);
        ctx.restore();
    }

    ctx.shadowBlur = 0;
    ctx.letterSpacing = '0px';
    drawGreeting(ctx, width / renderer.domElement.clientWidth);

    ctx.font = `400 ${Math.round(14 * scale)}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.textAlign = 'right';
    ctx.fillText(WATERMARK, width - 28 * scale, height - 24 * scale);
}


function drawGreeting(ctx, ratio) {
    const card = document.getElementById('greeting');
    if (card.hidden) return;

    const box = card.getBoundingClientRect();
    const style = getComputedStyle(card);
    ctx.save();
    ctx.scale(ratio, ratio);
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, parseFloat(style.borderRadius));
    ctx.save();
    ctx.clip();
    if ('filter' in ctx) {
        ctx.filter = `blur(${4 * ratio}px)`;
        ctx.drawImage(renderer.domElement, 0, 0, ctx.canvas.width / ratio, ctx.canvas.height / ratio);
        ctx.filter = 'none';
    }
    ctx.fillStyle = style.backgroundColor;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = style.borderColor;
    ctx.stroke();

    ctx.fillStyle = style.color;
    ctx.shadowColor = 'rgba(255, 192, 91, 0.55)';
    ctx.shadowBlur = 8 * ratio;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const paragraph of card.querySelectorAll('p:not([hidden])')) {
        const textStyle = getComputedStyle(paragraph);
        ctx.font = `${textStyle.fontWeight} ${textStyle.fontSize} ${textStyle.fontFamily}`;
        ctx.direction = textStyle.direction;

        // 直接读取浏览器换行位置，让窄屏 PNG 和页面使用同样的断行。
        const node = paragraph.firstChild;
        const range = document.createRange();
        const lines = new Map();
        const top = paragraph.getBoundingClientRect().top;
        const lineHeight = parseFloat(textStyle.lineHeight);
        let offset = 0;
        for (const character of node.textContent) {
            range.setStart(node, offset);
            offset += character.length;
            range.setEnd(node, offset);
            const rect = range.getBoundingClientRect();
            if (rect.height === 0) continue;
            const row = Math.floor((rect.top + rect.height / 2 - top) / lineHeight);
            lines.set(row, (lines.get(row) ?? '') + character);
        }
        for (const [row, line] of lines) {
            ctx.fillText(line.trim(), box.left + box.width / 2, top + (row + 0.5) * lineHeight);
        }
    }
    ctx.restore();
}
