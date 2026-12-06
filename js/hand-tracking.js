const clamp = (value) => Math.max(-1, Math.min(1, value));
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
    const x = clamp((0.5 - tip.x) / 0.3);
    const y = clamp((tip.y - 0.5) / 0.3);
    const weight = hand.positioned ? 0.35 : 1;
    hand.x += (x - hand.x) * weight;
    hand.y += (y - hand.y) * weight;
    hand.positioned = hand.detected = true;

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

export function updateDwell(dwell, target, now) {
    if (target !== dwell.target) {
        dwell.target = target;
        dwell.since = now;
    }
    return target ? Math.min(1, (now - dwell.since) / 800) : 0;
}
