const clamp = (value) => Math.max(-1, Math.min(1, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function loseHand(hand, pose) {
    hand.detected = false;
    pose.candidate = null;
    pose.count = 0;
}

export function trackHand(hand, pose, points, settings, onPose) {
    if (!points || ![0, 4, 8, 9, 12, 16, 20].every((index) => {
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

    const extension = [8, 12, 16, 20].reduce((sum, index) => sum + distance(points[index], wrist), 0) / (4 * size);
    const pinch = distance(points[4], tip) / size;
    let action = null;
    if (extension < settings.fistExtensionRatio) action = 'fist';
    else if (pinch < settings.pinchRatio) action = 'pinch';
    else if (extension > settings.openExtensionRatio) action = 'open';

    if (action !== pose.candidate) {
        pose.candidate = action;
        pose.count = 0;
    }
    pose.count = Math.min(3, pose.count + 1);
    if (pose.count === 3 && action !== pose.active) {
        pose.active = action;
        if (action) onPose(action);
    }
    return true;
}

export function updateDwell(dwell, target, now) {
    if (target !== dwell.target) {
        dwell.target = target;
        dwell.since = now;
    }
    return target ? Math.min(1, (now - dwell.since) / 800) : 0;
}

