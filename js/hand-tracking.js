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
    if (!points || ![0, 4, 6, 8, 9, 10, 12, 14, 16, 18, 20].every((index) => {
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

    let action = null;
    if (bent === 4 && (fallback || (category?.categoryName === 'Closed_Fist' && category.score >= 0.7))) {
        action = 'fist';
    } else if (fallback ? extended === 4 : category?.categoryName === 'Open_Palm' && category.score >= 0.7) {
        action = 'open';
    }

    if (action !== pose.candidate || now - pose.lastSeen > 150) {
        pose.candidate = action;
        pose.since = now;
    }
    pose.lastSeen = now;
    const held = now - pose.since;
    pose.progress = action && action !== pose.active ? Math.min(1, held / HOLD_MS) : 0;
    if (pose.progress === 1) {
        pose.active = action;
        pose.progress = 0;
        onPose(action);
    } else if (!action && held >= RELEASE_MS) {
        pose.active = null;
    }

    // 捏合仍用于确认照片，拇指必须靠近食指尖且比食指第二关节更靠近指尖。
    const pinching = !action && bent < 4 && distance(points[4], tip) / size < settings.pinchRatio
        && distance(points[4], tip) < distance(points[4], points[6]);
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
