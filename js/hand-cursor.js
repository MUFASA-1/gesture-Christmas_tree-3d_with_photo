const TWO_PI = 2 * Math.PI;
const DEAD_ZONE = 0.017;

const alpha = (cutoff, dt) => 1 - Math.exp(-TWO_PI * cutoff * dt);

function mapAxis(value) {
    const sign = Math.sign(value);
    const magnitude = Math.abs(value) / 0.375;
    const edge = 0.82;
    const span = 1 - edge;
    return sign * (magnitude <= edge
        ? magnitude
        : edge + span * (1 - Math.exp(-(magnitude - edge) / span)));
}

/** Two-axis One Euro filter with a radial dead zone and output speed limit. */
export function updateCursor(hand, tip, now) {
    const x = mapAxis(0.5 - tip.x);
    const y = mapAxis(tip.y - 0.5);
    const rawDt = (now - hand.lastSeen) / 1000;
    const dt = Math.min(0.05, Math.max(0.008, rawDt || 1 / 30));
    if (!hand.positioned) {
        hand.x = x;
        hand.y = y;
        hand.vx = 0;
        hand.vy = 0;
    } else {
        const derivativeWeight = alpha(1, dt);
        if (rawDt > 0.15) {
            hand.vx = 0;
            hand.vy = 0;
        } else {
            hand.vx += ((x - hand.rawX) / dt - hand.vx) * derivativeWeight;
            hand.vy += ((y - hand.rawY) / dt - hand.vy) * derivativeWeight;
        }
        const weight = alpha(1.15 + 0.95 * Math.hypot(hand.vx, hand.vy), dt);
        const dx = x - hand.x;
        const dy = y - hand.y;
        const distance = Math.hypot(dx, dy);
        if (distance > DEAD_ZONE) {
            const step = Math.min((distance - DEAD_ZONE) * weight, dt * 3.2, 0.095);
            hand.x += dx * step / distance;
            hand.y += dy * step / distance;
        }
    }
    hand.rawX = x;
    hand.rawY = y;
    hand.lastSeen = now;
    hand.positioned = hand.detected = true;
}
