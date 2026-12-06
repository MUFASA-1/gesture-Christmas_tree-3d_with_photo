/**
 * 入口：按顺序搭好场景，先跑起渲染循环，再去后台加载手势模型。
 */
import { CONFIG, STATE, applyQuality } from './config.js';
import { initScene, updateCardFraming, renderer, scene, camera, controls, mainGroup, clock } from './scene.js';
import { createTree, createDust, updateStar } from './tree.js';
import { createSnow, updateSnow } from './snow.js';
import { initPhotos, loadInitialPhotos } from './photos.js';
import { updateParticles } from './particle.js';
import { initGestures } from './gestures.js';
import { initPhotoClicks, updatePhotoInteraction, touchInUse } from './photo-interaction.js';
import { initUI, hideLoader, setStatus } from './ui.js';
import { initDemo, isDemoMode, updateDemo } from './demo.js';
import { initOpening, updateOpening, showCard } from './opening.js';
import { initAtmosphere, updateAtmosphere } from './atmosphere.js';
import { initCountdown } from './countdown.js';
import { updateFloatingPhotos } from './floating-photos.js';
import { particleSystem } from './particle.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function boot() {
    const tier = applyQuality();
    console.info(
        `[tree] 画质档位：${tier}（装饰物 ${CONFIG.particles.count} / 金尘 ${CONFIG.particles.dustCount} / 雪花 ${CONFIG.particles.snowCount}）` +
        ' · 可用 ?quality=high|medium|low 强制指定'
    );

    // 要在 initUI 之前确定，否则首次引导会盖在演示画面上
    initDemo(pickRandomPhoto);

    initScene();
    createTree();
    createDust();
    createSnow();
    initAtmosphere();
    initPhotos();
    initUI();
    initCountdown();
    initOpening(loadInitialPhotos());
    initPhotoClicks(showCard);

    // 关键：先让画面动起来再做别的。
    // 旧版本要 await 完 MediaPipe 才调 animate()，模型下载失败就是一片永久黑屏。
    animate();
    hideLoader();

    if (isDemoMode()) return;

    setStatus('正在加载手势模型…');
    initGestures().then((ok) => {
        if (ok) return;
        console.info('[tree] 手势不可用，可用鼠标拖拽旋转、滚轮缩放，T / S 切换形态');
    });
}

/** 随机挑一张照片作为 FOCUS 目标。 */
function pickRandomPhoto() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    return photos.length ? photos[Math.floor(Math.random() * photos.length)].mesh : null;
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.1); // 切回标签页时 dt 会很大，钳一下防止粒子瞬移

    const now = performance.now();
    updateOpening(now);
    updateCardFraming(now);
    if (!STATE.opening) updateDemo(dt, pickRandomPhoto);
    updateRotation(dt);

    // 必须在 updateParticles 之前刷新：FOCUS 模式要把世界坐标换算回 mainGroup
    // 的局部坐标，而 matrixWorld 默认要等到 render() 才更新 —— 那样用的就是上一帧
    // 的朝向，被选中的照片在树旋转时会跟着飘而不是钉在镜头前。
    mainGroup.updateMatrixWorld(true);

    updateParticles(dt, STATE.mode, STATE.focusTarget);
    updateSnow(dt);
    updateStar(dt);

    controls.update();
    updateFloatingPhotos(dt);
    updatePhotoInteraction(performance.now());
    renderer.render(scene, camera);
    updateAtmosphere(dt);
}

/** 手势散开时由手的位置驱动旋转，否则缓慢自转。 */
function updateRotation(dt) {
    if (STATE.photoHover) return;
    if (STATE.mode === 'SCATTER' && STATE.hand.detected && !touchInUse()) {
        const targetY = STATE.hand.x * 0.38;
        const targetX = STATE.hand.y * 0.12;
        const turn = Math.atan2(Math.sin(targetY - STATE.rotation.y), Math.cos(targetY - STATE.rotation.y));
        STATE.rotation.y += turn * Math.min(1, dt * 0.85);
        STATE.rotation.x += (targetX - STATE.rotation.x) * dt;
    } else if (!STATE.userControllingCamera && !(CONFIG.colors.crown && reduceMotion.matches)) {
        const spin = STATE.mode === 'TREE' ? (CONFIG.colors.crown ? 0.11 : 0.3) : 0.09;
        STATE.rotation.y += spin * dt;
        const tilt = STATE.mode === 'TREE' ? 0 : 0.11;
        STATE.rotation.x += (tilt - STATE.rotation.x) * 1.4 * dt;
    }

    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}

boot();
