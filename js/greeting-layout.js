import { greeting } from './greeting.js';

const panel = document.getElementById('greeting');
const title = document.getElementById('greeting-title');
const controls = document.querySelector('.controls-wrapper');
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
    panel.style.setProperty('--title-size', Math.min(innerWidth * 0.5 / ratio, innerHeight * 0.14) + 'px');
}

export function contentLayout(withPhoto) {
    const width = innerWidth;
    const height = innerHeight;
    const top = panel.getBoundingClientRect().bottom + Math.max(16, height * 0.024);
    const toolbar = controls.getBoundingClientRect();
    const bottom = toolbar.top > height * 0.6 ? toolbar.top - 12 : height * 0.9;
    const areaHeight = Math.max(20, bottom - top);
    const centerY = top + areaHeight / 2;
    const treeCenterX = width * (withPhoto ? 0.24 : 0.5);
    const photoWidth = width * 0.42 - 8;
    const treeWidth = width * (withPhoto ? 0.44 : 0.90);
    return { centerY, treeCenterX, areaHeight, treeWidth, photoWidth, photoCenterX: width * 0.74 };
}

export function fitCardPhoto(layout, width, height) {
    const scale = Math.min(layout.photoWidth / width, Math.max(12, layout.areaHeight - 8) / height);
    return { width: width * scale, height: height * scale };
}
