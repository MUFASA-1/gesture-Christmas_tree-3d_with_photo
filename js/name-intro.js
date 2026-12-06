import * as THREE from 'three';
import { CONFIG } from './config.js';
import { greeting, splitGraphemes } from './greeting.js';
import { camera, scene } from './scene.js';

const DURATION = 3.6;
let intro = null;

export function prepareNameIntro() {
    if (!greeting.name || CONFIG.activeQuality === 'low'
        || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const label = document.getElementById('greeting-to');
    label.classList.add('name-assembling');
    intro = { label };
}

export function updateNameIntro() {
    if (!intro) return;
    const { label } = intro;
    if (!intro.points) {
        if (document.getElementById('loader') || !document.getElementById('onboarding').hidden) return;
        startIntro(label);
    }

    const elapsed = (performance.now() - intro.started) / 1000;
    if (elapsed >= DURATION) {
        label.classList.remove('name-assembling');
        scene.remove(intro.points);
        intro.points.geometry.dispose();
        intro.points.material.map.dispose();
        intro.points.material.dispose();
        intro = null;
        return;
    }

    const gather = THREE.MathUtils.smoothstep(elapsed, 2.25, DURATION);
    const { points, glyphs, target } = intro;
    const positions = points.geometry.attributes.position;
    if (gather > 0) {
        if (intro.width !== innerWidth || intro.height !== innerHeight) {
            measureTargets(label, glyphs);
            intro.width = innerWidth;
            intro.height = innerHeight;
        }
        camera.updateMatrixWorld();
    }

    const orbitWidth = Math.min(1, camera.aspect / 0.6);
    for (const glyph of glyphs) {
        const angle = glyph.phase + elapsed * 1.9;
        const y = -7 + glyph.level * 15 + Math.sin(angle) * 1.2;
        const radius = 9.8 - glyph.level * 4.8;
        const x = Math.cos(angle) * radius * orbitWidth;
        const z = Math.sin(angle) * radius;
        for (const [u, v, index] of glyph.samples) {
            const orbitX = x + (u - 0.5) * 2.5;
            const orbitY = y + (0.5 - v) * 2.5;
            if (gather === 0) {
                positions.setXYZ(index, orbitX, orbitY, z);
                continue;
            }
            const { rect } = glyph;
            target.set(
                (rect.x + u * rect.width) / innerWidth * 2 - 1,
                1 - (rect.y + v * rect.height) / innerHeight * 2,
                0.993
            ).unproject(camera);
            positions.setXYZ(index,
                THREE.MathUtils.lerp(orbitX, target.x, gather),
                THREE.MathUtils.lerp(orbitY, target.y, gather),
                THREE.MathUtils.lerp(z, target.z, gather));
        }
    }
    positions.needsUpdate = true;
    points.material.opacity = 0.92 * (1 - THREE.MathUtils.smoothstep(elapsed, 3.35, DURATION));
}

function measureTargets(label, glyphs) {
    const range = document.createRange();
    const node = label.firstChild;
    for (const glyph of glyphs) {
        range.setStart(node, glyph.offset);
        range.setEnd(node, glyph.offset + glyph.length);
        glyph.rect = range.getBoundingClientRect();
    }
}

function startIntro(label) {
    const characters = splitGraphemes(greeting.name);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.font = `700 35px ${getComputedStyle(label).fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';

    const perGlyph = CONFIG.activeQuality === 'medium' ? 28 : 42;
    let offset = 'To '.length;
    let count = 0;
    const glyphs = characters.map((character, index) => {
        ctx.clearRect(0, 0, 48, 48);
        ctx.fillText(character, 24, 24, 46);
        const pixels = ctx.getImageData(0, 0, 48, 48).data;
        const candidates = [];
        for (let y = 1; y < 48; y += 2) {
            for (let x = 1; x < 48; x += 2) {
                if (pixels[(y * 48 + x) * 4 + 3] > 96) candidates.push([x / 48, y / 48]);
            }
        }
        const total = Math.min(candidates.length, perGlyph);
        const samples = Array.from({ length: total }, (_, i) => [
            ...candidates[Math.floor(i * candidates.length / total)], count++,
        ]);
        const glyph = {
            offset, length: character.length, samples, phase: index * 1.6,
            level: index / Math.max(1, characters.length - 1),
        };
        offset += character.length;
        return glyph;
    });

    const glow = document.createElement('canvas');
    glow.width = glow.height = 32;
    const glowCtx = glow.getContext('2d');
    const gradient = glowCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.25, '#fff');
    gradient.addColorStop(1, '#ffffff00');
    glowCtx.fillStyle = gradient;
    glowCtx.fillRect(0, 0, 32, 32);

    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute('position', attribute.setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.PointsMaterial({
        color: 0xffd982, map: new THREE.CanvasTexture(glow), size: 0.48,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);
    Object.assign(intro, { points, glyphs, target: new THREE.Vector3(), started: performance.now() });
}
