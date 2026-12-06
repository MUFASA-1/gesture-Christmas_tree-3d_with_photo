/** 远雪与近雪共享软边贴图，各自在不同深度和速度上漂移。 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { scene, clock } from './scene.js';
import { glowTexture, glowStrength } from './utils.js';

const layers = [];

export function createSnow() {
    const count = CONFIG.particles.snowCount;
    const tint = new THREE.Color(CONFIG.colors.snowTint);
    const far = tint.clone().lerp(new THREE.Color(0xffffff), 0.55);
    const crown = CONFIG.colors.crown;
    layers.push(createLayer(Math.round(count * (crown ? 0.77 : 0.62)), far,
        crown ? 0.32 : 0.23, crown ? 0.75 : 0.63, -31, 12, 1.5, 3.4));
    if (CONFIG.activeQuality !== 'low') {
        layers.push(createLayer(Math.round(count * (crown ? 0.17 : 0.13)), tint,
            crown ? 0.67 : 0.43, (crown ? 0.86 : 0.63) * glowStrength(), 7, 20, 3.7, 6));
    }
}

function createLayer(count, color, size, opacity, depth, spread, fall, variation) {
    const data = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const sway = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        data[i * 3] = THREE.MathUtils.randFloatSpread(104);
        data[i * 3 + 1] = THREE.MathUtils.randFloatSpread(66);
        data[i * 3 + 2] = depth + Math.random() * spread;
        speed[i] = fall + Math.random() * variation;
        sway[i] = 0.45 + Math.random() * 1.5;
    }
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
        color, size, map: glowTexture(), transparent: true, opacity,
        depthWrite: false,
    }));
    points.frustumCulled = false;
    scene.add(points);
    return { points, position, speed, sway, opacity };
}

export function setNearSnowEnabled(enabled) {
    if (layers[1]) layers[1].points.visible = enabled;
}

export function updateSnow(dt) {
    const visibility = STATE.opening?.snow ?? 1;
    const t = clock.elapsedTime;
    for (const { points, position, speed, sway, opacity } of layers) {
        if (!points.visible) continue;
        points.material.opacity = opacity * visibility;
        const data = position.array;
        for (let i = 0; i < speed.length; i++) {
            const offset = i * 3;
            data[offset] += (0.52 + Math.sin(t * 0.95 + i) * sway[i]) * dt;
            data[offset + 1] -= speed[i] * dt;
            if (data[offset] > 52) data[offset] = -52;
            if (data[offset + 1] < -33) {
                data[offset] = THREE.MathUtils.randFloatSpread(104);
                data[offset + 1] = 33;
            }
        }
        position.needsUpdate = true;
    }
}
