/**
 * MediaPipe 手势识别。
 *
 * 设计前提：这一整块都是「锦上添花」。没有摄像头、用户拒绝授权、CDN 连不上，
 * 都只会让手势失效，绝不能影响 3D 场景的渲染 —— 旧版本把 `await initMediaPipe()`
 * 放在 init() 里且没有兜底，模型下载一失败就永远停在 loading 界面。
 */
import { FilesetResolver, GestureRecognizer, HandLandmarker } from '@mediapipe/tasks-vision';
import { CONFIG, STATE } from './config.js';
import { trackHand, loseHand } from './hand-tracking.js';
import { confirmPhoto, openPalm, closePhoto, touchInUse } from './photo-interaction.js';
import { setStatus, setDebug, setHandAvailability } from './ui.js';

const WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm';
const GESTURE_MODEL =
    'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const LANDMARK_MODEL =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// 连续出错多少帧才提示用户（偶发单帧失败不值得打扰）
const ERROR_LIMIT = 30;

let detect = null;
let fallback = false;
const cursor = document.getElementById('hand-cursor');
let video = null;
let lastVideoTime = -1;
let consecutiveErrors = 0;
let lastFrame = -Infinity;
const pose = { active: null, pinchFrames: 0 };

/** @returns {Promise<boolean>} 手势是否成功启用 */
export async function initGestures() {
    video = document.getElementById('webcam');

    try {
        const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
        const options = {
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.6,
        };
        try {
            const recognizer = await GestureRecognizer.createFromOptions(vision, {
                ...options,
                baseOptions: { modelAssetPath: GESTURE_MODEL, delegate: 'GPU' },
            });
            detect = (frame, now) => recognizer.recognizeForVideo(frame, now);
        } catch (error) {
            console.warn('[tree] GestureRecognizer 加载失败，改用四指关节规则', error);
            const landmarker = await HandLandmarker.createFromOptions(vision, {
                ...options,
                baseOptions: { modelAssetPath: LANDMARK_MODEL, delegate: 'GPU' },
            });
            detect = (frame, now) => landmarker.detectForVideo(frame, now);
            fallback = true;
        }
    } catch (err) {
        console.warn('[tree] 手势模型加载失败，仅鼠标模式可用', err);
        disableWebcamUI('手势模型加载失败 · 鼠标仍可操作');
        return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        disableWebcamUI('此浏览器不支持摄像头 · 鼠标仍可操作');
        return false;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { ideal: 'user' }, frameRate: { ideal: 30 } },
        });
        video.srcObject = stream;
        video.addEventListener('loadeddata', predictWebcam, { once: true });
        reportLost();
        return true;
    } catch (err) {
        console.warn('[tree] 摄像头不可用', err);
        disableWebcamUI('摄像头不可用 · 鼠标仍可操作');
        return false;
    }
}

function disableWebcamUI(message) {
    const wrapper = document.getElementById('webcam-wrapper');
    if (wrapper) wrapper.style.display = 'none';
    setStatus(message);
    setHandAvailability(false);
}

function predictWebcam() {
    // rAF 必须排在最前：一旦 detectForVideo 抛错（video 尚未就绪、GPU 上下文
    // 丢失、ROI 异常），循环就再也排不上队，手势会在余下的整个会话里静默失效。
    requestAnimationFrame(predictWebcam);

    if (!detect || video.currentTime === lastVideoTime) {
        if (STATE.hand.detected && performance.now() - lastFrame > 150) reportLost();
        return;
    }
    const now = performance.now();
    if (STATE.hand.detected && now - lastFrame > 150) reportLost();
    lastFrame = now;
    lastVideoTime = video.currentTime;

    try {
        processGestures(detect(video, now), now);
    } catch (err) {
        reportLost();
        // 偶发一帧失败无所谓，下一帧再来；连续失败才值得提醒
        if (++consecutiveErrors === ERROR_LIMIT) {
            console.warn(`[tree] 手势识别连续 ${ERROR_LIMIT} 帧出错，已降级为鼠标操作`, err);
            setStatus('手势识别异常 · 鼠标仍可操作');
        }
        return;
    }

    consecutiveErrors = 0;
}

function reportLost() {
    loseHand(STATE.hand, pose);
    setHandAvailability(false);
    cursor.classList.remove('pose-holding');
    setStatus(fallback ? '四指规则模式 · 请把手伸入画面中央' : '未识别到手 · 请把手伸入画面中央');
    setDebug('—');
}

function processGestures(result, now) {
    const lm = result.landmarks?.[0];
    const blocked = STATE.opening || touchInUse(now) || !document.getElementById('onboarding').hidden;
    if (blocked) loseHand(STATE.hand, pose);
    if (!trackHand(STATE.hand, pose, lm, CONFIG.gestures, result.gestures?.[0]?.[0], fallback, now, (action) => {
        if (blocked) return;
        if (action === 'pinch') confirmPhoto();
        if (action === 'open') openPalm();
        if (action === 'fist' && !closePhoto()) {
            STATE.mode = 'TREE';
            STATE.focusTarget = null;
        }
    })) {
        reportLost();
        return;
    }

    setHandAvailability(true);
    cursor.classList.toggle('pose-holding', !blocked && pose.progress > 0);
    cursor.style.setProperty('--pose-progress', pose.progress * 360 + 'deg');
    setStatus(fallback ? '四指规则模式 · 食指悬停可选照片' : '已识别到手 · 食指悬停可选照片');
    setDebug(`x ${STATE.hand.x.toFixed(2)} · y ${STATE.hand.y.toFixed(2)} · ${pose.active ?? '—'}`);
}
