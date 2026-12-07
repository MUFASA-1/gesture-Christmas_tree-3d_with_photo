import { CONFIG } from './config.js';
import { greeting } from './greeting.js';

const panel = document.getElementById('greeting');
const title = document.getElementById('greeting-title');
const measure = document.createElement('canvas').getContext('2d');
let fontLoading;

export function greetingFontsReady() {
    return fontLoading ??= Promise.allSettled([
        document.fonts.load('400 48px "Great Vibes"', title.textContent),
        document.fonts.load('300 24px "Noto Serif SC"', greeting.message + greeting.to || '聖誕'),
    ]).then(async () => {
        await document.fonts.ready;
        fitTitle();
        window.addEventListener('resize', fitTitle);
    });
}

function fitTitle() {
    const style = getComputedStyle(title);
    measure.font = '400 100px ' + style.fontFamily;
    const ratio = measure.measureText(title.textContent).width / 100;
    const size = CONFIG.colors.crown
        ? Math.min(innerWidth * 0.266 / ratio, innerHeight * 0.060, 46)
        : Math.min(innerWidth * 0.5 / ratio, innerHeight * 0.14);
    panel.style.setProperty('--title-size', size + 'px');
}

export function contentLayout(withPhoto) {
    const width = innerWidth;
    const height = innerHeight;
    const top = panel.getBoundingClientRect().bottom + (CONFIG.colors.crown
        ? Math.max(25, height * 0.046) : Math.max(10, height * 0.016));
    // 自动隐藏的工具栏不占取景空间，树根保留一小段地平线留白。
    const portrait = width < height;
    const bottom = height * (CONFIG.colors.crown ? (portrait ? 0.91 : 0.94) : (withPhoto ? 0.90 : 0.92));
    const areaHeight = Math.max(20, bottom - top);
    const centerY = top + areaHeight / 2;
    if (CONFIG.colors.crown) {
        const treeCenterX = width * (withPhoto && !portrait ? 0.385 : 0.5);
        const treeWidth = width * (portrait ? 0.94 : withPhoto ? 0.58 : 0.98);
        const photoCenterX = width * (portrait ? 0.789 : 0.755);
        const photoCenterY = portrait ? height * 0.900 : centerY;
        const photoWidth = Math.min(width * (portrait ? 0.34 : 0.23), height * 0.38);
        const photoHeight = portrait ? height * 0.18 : areaHeight * 0.70;
        return { centerY: centerY - height * (portrait ? 0.035 : 0.050),
            treeCenterX, areaHeight, treeWidth, photoWidth, photoHeight, photoCenterX, photoCenterY };
    }

    const treeCenterX = width * (withPhoto ? (portrait ? 0.28 : 0.255) : 0.5);
    const photoWidth = width * (portrait ? 0.36 : 0.41) - 8;
    const treeWidth = width * (withPhoto ? (portrait ? 0.53 : 0.48) : 0.94);
    const photoCenterX = width * (portrait ? 0.77 : 0.755);
    return { centerY, treeCenterX, areaHeight, treeWidth, photoWidth, photoCenterX };
}

export function fitCardPhoto(layout, width, height) {
    const scale = Math.min(layout.photoWidth / width, Math.max(12, layout.photoHeight ?? layout.areaHeight - 8) / height);
    return { width: width * scale, height: height * scale };
}
