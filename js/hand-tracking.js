import { updateCursor } from './hand-cursor.js';
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fingers = [[8, 6], [12, 10], [16, 14], [20, 18]];
const HOLD_MS = 400;
const RELEASE_MS = 120;

export function loseHand(hand, pose) {
    hand.detected = false;
    pose.candidate = undefined;
    pose.progress = 0;
    pose.pinchFrames = 0;
}

export function trackHand(hand, pose, points, settings, category, fallback, now, onPose) {
    if (!points || ![0, 3, 4, 6, 8, 9, 10, 12, 14, 16, 18, 20].every((index) => {
        const point = points[index];
        return Number.isFinite(point?.x) && Number.isFinite(point.y)
            && (!point.visibility || point.visibility >= 0.5);
    })) return false;

    const wrist = points[0];
    const size = distance(wrist, points[9]);
    if (size < settings.minHandSize) return false;

    const tip = points[8];
    updateCursor(hand, tip, now);

    let bent = 0;
    let extended = 0;
    for (const [tipIndex, jointIndex] of fingers) {
        const tipDistance = distance(points[tipIndex], wrist);
        const jointDistance = distance(points[jointIndex], wrist);
        if (tipDistance < jointDistance) bent++;
        if (tipDistance > jointDistance) extended++;
    }

    const confident = category?.score >= 0.7;
    let action = null;
    if (bent === 4 && (fallback || (confident && category.categoryName === 'Closed_Fist'))) {
        action = 'fist';
    } else if (extended === 4 && (fallback || (confident && category.categoryName === 'Open_Palm'))) {
        action = 'open';
    }

    // 区分有双指接触的捏合与只收食指的动作。
    const pinchDistance = distance(points[4], tip);
    const pinching = !action && bent < 4 && pinchDistance / size < settings.pinchRatio
        && pinchDistance < distance(points[4], points[6])
        && pinchDistance < distance(points[3], tip);
    const neutral = bent !== 4 && extended !== 4 && !pinching;
    const candidate = pose.active ? (neutral ? 'release' : null) : action;
    if (candidate !== pose.candidate || now - pose.lastSeen > 150) {
        pose.candidate = candidate;
        pose.since = now;
    }
    pose.lastSeen = now;
    const held = now - pose.since;
    pose.progress = action && !pose.active ? Math.min(1, held / HOLD_MS) : 0;
    if (pose.progress === 1) {
        pose.active = action;
        pose.progress = 0;
        onPose(action);
    } else if (candidate === 'release' && held >= RELEASE_MS) {
        pose.active = null;
    }

    pose.pinchFrames = pinching ? Math.min(3, pose.pinchFrames + 1) : 0;
    if (pose.pinchFrames === 3 && !pose.pinching) onPose('pinch');
    if (!pinching || pose.pinchFrames === 3) pose.pinching = pinching;
    return true;
}

export function updateDwell(dwell, target, near, now) {
    const dt = Math.min(100, Math.max(0, now - (dwell.lastFrame ?? now)));
    dwell.lastFrame = now;
    if (target) {
        if (target !== dwell.target) {
            dwell.target = target;
            dwell.progress = 0;
        } else if (dwell.inside) {
            dwell.progress = Math.min(1, dwell.progress + dt / 800);
        }
        dwell.lastInside = now;
    } else if (dwell.target && !near && now - dwell.lastInside > 150) {
        dwell.progress = Math.max(0, dwell.progress - dt * 0.0005);
        if (dwell.progress === 0) dwell.target = null;
    }
    dwell.inside = Boolean(target);
    return dwell.progress;
}
