/**
 * Three.js 场景搭建：渲染器、相机、灯光、环境贴图、鼠标轨道控制。
 *
 * 这里导出的 scene / camera / mainGroup 等是 ES Module 的 live binding，
 * 其他模块 import 后拿到的始终是 initScene() 赋值之后的实例。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { CONFIG, STATE } from './config.js';
import { contentLayout, fitCardPhoto } from './greeting-layout.js';

export let scene;
export let camera;
export let renderer;
export let controls;
/** 整棵树（装饰物 + 金尘 + 照片）都挂在这个 group 上，方便整体旋转。 */
export let mainGroup;

export const clock = new THREE.Clock();

export function initScene() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(CONFIG.colors.fog, 0.015);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 2, CONFIG.camera.z);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setClearColor(CONFIG.colors.bg, 0);
    renderer.setPixelRatio(renderPixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    mainGroup = new THREE.Group();
    scene.add(mainGroup);

    setupEnvironment();
    setupLights();
    setupControls();

    window.addEventListener('resize', onResize);

    const greeting = document.getElementById('greeting');
    new ResizeObserver(() => updateGreetingFraming()).observe(greeting);
}

function setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
}

function setupLights() {
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));

    const innerLight = new THREE.PointLight(0xffaa00, 2, 20);
    innerLight.position.set(0, 5, 0);
    mainGroup.add(innerLight);

    const spotGold = new THREE.SpotLight(0xffcc66, 1200);
    spotGold.position.set(30, 40, 40);
    spotGold.angle = 0.5;
    spotGold.penumbra = 0.5;
    scene.add(spotGold);

    // 蓝色背光，营造月光感
    const spotBlue = new THREE.SpotLight(0x6688ff, 800);
    spotBlue.position.set(-30, 20, -30);
    scene.add(spotBlue);

    const fill = new THREE.DirectionalLight(0xffeebb, 0.8);
    fill.position.set(0, 0, 50);
    scene.add(fill);
}

/**
 * 鼠标 / 触摸控制。
 * 之前的版本 import 了 OrbitControls 却从未实例化，所以没有摄像头时整个项目是不能交互的。
 */
function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    controls.minDistance = CONFIG.camera.minDistance;
    controls.maxDistance = CONFIG.camera.maxDistance;
    controls.target.set(0, 2, 0);

    // 用户拖拽时暂停树的自转，松手后恢复，避免两种旋转叠加导致晕眩。
    controls.addEventListener('start', () => { STATE.userControllingCamera = true; });
    controls.addEventListener('end', () => { STATE.userControllingCamera = false; });

    controls.update();
}

function renderPixelRatio() {
    return Math.min(devicePixelRatio || 1, 2);
}

function onResize() {
    updateGreetingFraming();
    if (renderer.getPixelRatio() !== renderPixelRatio()) renderer.setPixelRatio(renderPixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
}

let activePhoto = null;
let framing = null;
let framingTween = null;

export function setCardFraming(frame, active) {
    if (!active && activePhoto !== frame) return;
    const next = active ? frame : null;
    const changed = activePhoto !== next;
    activePhoto = next;
    updateGreetingFraming(changed);
}

export function updateCardFraming(now) {
    if (!framingTween) return;
    const { from, to, started } = framingTween;
    const t = Math.min(1, (now - started) / 500);
    const ease = t * t * (3 - 2 * t);
    applyFraming({
        x: THREE.MathUtils.lerp(from.x, to.x, ease),
        y: THREE.MathUtils.lerp(from.y, to.y, ease),
        zoom: THREE.MathUtils.lerp(from.zoom, to.zoom, ease),
    });
    if (t === 1) framingTween = null;
}

export function settledCardCamera() {
    if (!framingTween) return camera;
    const destination = framingTween.to;
    const settled = camera.clone();
    settled.zoom = destination.zoom;
    settled.setViewOffset(innerWidth, innerHeight,
        innerWidth / 2 - destination.x, innerHeight / 2 - destination.y, innerWidth, innerHeight);
    settled.updateMatrixWorld();
    return settled;
}

function applyFraming(next) {
    framing = next;
    camera.zoom = next.zoom;
    camera.setViewOffset(innerWidth, innerHeight,
        innerWidth / 2 - next.x, innerHeight / 2 - next.y, innerWidth, innerHeight);
}

function updateGreetingFraming(animate = false) {
    const height = innerHeight;
    const layout = contentLayout(Boolean(activePhoto));
    const visibleHeight = 2 * CONFIG.camera.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const worldHeight = CONFIG.particles.treeHeight + (CONFIG.colors.crown ? 4.3 : 5.5);
    const worldWidth = CONFIG.particles.treeRadius * 2 + (CONFIG.colors.crown ? 6.5 : 7.5);
    const next = {
        x: layout.treeCenterX,
        y: layout.centerY,
        zoom: Math.min(1.35,
            layout.areaHeight / height * visibleHeight / worldHeight,
            layout.treeWidth / height * visibleHeight / worldWidth),
    };
    if (animate && framing && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        framingTween = { from: framing, to: next, started: performance.now() };
    } else if (framingTween && framingTween.to.x === next.x && framingTween.to.y === next.y
        && framingTween.to.zoom === next.zoom) {
        // 保留已在进行的过渡。
    } else {
        framingTween = null;
        applyFraming(next);
    }
    if (activePhoto) {
        const photo = activePhoto;
        photo.style.setProperty('--card-center-x', layout.photoCenterX + 'px');
        photo.style.setProperty('--card-center-y', (layout.photoCenterY ?? layout.centerY) + 'px');
        const image = photo.firstElementChild;
        const size = fitCardPhoto(layout, Number(image.getAttribute('width')), Number(image.getAttribute('height')));
        photo.style.setProperty('--card-photo-width', size.width + 'px');
        photo.style.setProperty('--card-photo-height', size.height + 'px');
    }
}
