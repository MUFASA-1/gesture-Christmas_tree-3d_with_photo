import * as THREE from 'three';
import { contactShadowTexture } from './photo-frame.js';
import { CONFIG } from './config.js';
import { glowTexture, seededRandom } from './utils.js';

const palette = [0x5b3e8c, 0x8c5a86, 0xc9a66b, 0x3e5c8c];

function arrangeRingGifts() {
    const specs = [];
    for (const { count, radius, phase, scale } of [
        { count: 12, radius: 5.7, phase: 0.22, scale: 1.03 },
        { count: 17, radius: 8.0, phase: 0.06, scale: 0.86 },
    ]) {
        for (let i = 0; i < count; i++) {
            const angle = phase + i * Math.PI * 2 / count + (Math.random() - 0.5) * 0.09;
            const distance = radius + (Math.random() - 0.5) * 0.65;
            const size = (1.04 + Math.random() * 0.98) * scale;
            specs.push({
                x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, y: 0, size,
                height: size * (0.65 + Math.random() * 0.48),
                color: palette[(i * 3 + (count === 17 ? 1 : 0)) % palette.length],
                turn: angle + (Math.random() - 0.5) * 0.85,
            });
        }
    }
    const groundCount = specs.length;
    for (const index of [1, 4, 7, 10, 15, 21]) {
        const lower = specs[index];
        specs.push({
            ...lower, y: lower.height + 0.02, size: lower.size * 0.58, height: lower.size * 0.48,
            turn: lower.turn + 0.63, color: palette[(palette.indexOf(lower.color) + 1) % palette.length],
        });
    }
    return { specs, groundCount };
}

function arrangeClusterGifts(seed) {
    const random = seededRandom(seed + 108);
    const wrapping = [0x833d78, 0xa23848, 0xe2ad5e, 0x426ba0];
    const clusters = [
        // x、z、包裹基准宽度。较大的前排盒子之间留出视线通道。
        [[-6.6, 3.6, 1.4], [-5.35, 5.35, 2.12], [-3.5, 6.7, 1.55], [-7.0, 1.75, 1.02],
            [-4.7, 3.65, 1.25], [-2.65, 4.65, 1.32], [-5.0, 1.85, 1.27],
            [-3.13, 2.9, 1.15], [-0.7, 6.55, 1.63], [-6.25, 0.35, 0.91]],
        [[5.45, 5.1, 2.22], [7.08, 3.3, 1.42], [3.55, 6.78, 1.76], [1.45, 7.25, 0.98],
            [5.19, 3.1, 1.36], [3.37, 4.65, 1.37], [1.35, 5.55, 1.35],
            [6.7, 1.56, 1.06], [4.53, 1.35, 1.21], [2.4, 2.76, 1.12]],
        [[-4.1, -4.22, 1.3], [-2.42, -5.48, 1.48], [-0.55, -6.23, 1.0],
            [1.14, -6.2, 1.3], [3.0, -5.83, 1.33], [4.64, -4.34, 1.4],
            [-2.07, -3.4, 1.18], [0.35, -3.86, 1.37], [2.35, -3.56, 0.94]],
    ];
    const specs = [];
    for (const [cluster, slots] of clusters.entries()) {
        for (const [slot, [x, z, nominalSize]] of slots.entries()) {
            const turn = (random() - 0.5) * 0.52;
            const gift = {
                x: x + (random() - 0.5) * 0.16,
                z: z + (random() - 0.5) * 0.16,
                y: 0, turn, size: nominalSize, height: 0,
                color: wrapping[(slot * 3 + cluster) % wrapping.length],
                shade: cluster === 2 ? 0.49 + random() * 0.16 : 0.75 + random() * 0.22,
            };
            const extentX = (Math.abs(Math.cos(turn)) + 0.88 * Math.abs(Math.sin(turn))) / 2;
            const extentZ = (Math.abs(Math.sin(turn)) + 0.88 * Math.abs(Math.cos(turn))) / 2;
            let available = nominalSize;
            for (const other of specs) {
                const gapX = Math.abs(gift.x - other.x) - other.extentX * other.size - 0.08;
                const gapZ = Math.abs(gift.z - other.z) - other.extentZ * other.size - 0.08;
                available = Math.min(available, Math.max(gapX / extentX, gapZ / extentZ));
            }
            gift.size = available;
            gift.height = gift.size * (0.62 + random() * 0.52);
            specs.push({ ...gift, extentX, extentZ });
        }
    }
    const groundCount = specs.length;
    for (const index of [1, 5, 10, 16, 21, 25]) {
        const lower = specs[index];
        specs.push({
            ...lower, y: lower.height - 0.015, size: lower.size * 0.53, height: lower.size * 0.39,
            turn: lower.turn + 0.46, color: wrapping[(wrapping.indexOf(lower.color) + 1) % wrapping.length],
        });
    }
    return { specs, groundCount };
}

function makeFloorGlow() {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(21.5, 17.2), new THREE.MeshBasicMaterial({
        color: 0xe8bf86, map: glowTexture(),
        transparent: true, opacity: 0.42, depthWrite: false,
    }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, -0.045, 1.2);
    glow.renderOrder = -2;
    return glow;
}

export function createGifts() {
    const crown = CONFIG.colors.crown;
    const { specs, groundCount } = crown ? arrangeClusterGifts(crown.seed) : arrangeRingGifts();
    const group = new THREE.Group();
    group.position.y = -CONFIG.particles.treeHeight / 2 - 0.92;
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const wrap = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.22, emissive: 0x211121 });
    const ribbon = new THREE.MeshStandardMaterial({
        color: 0xe8c88a, emissive: 0xe8c88a, emissiveIntensity: 0.18, roughness: 0.39, metalness: 0.25,
    });
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadows = new THREE.InstancedMesh(shadowGeo, new THREE.MeshBasicMaterial({
        map: contactShadowTexture(), transparent: true, opacity: crown ? 0.68 : 0.48, depthWrite: false,
    }), groundCount);
    const boxes = new THREE.InstancedMesh(cube, wrap, specs.length);
    const ribbons = new THREE.InstancedMesh(cube, ribbon, specs.length * 2);
    const bows = new THREE.InstancedMesh(new THREE.TorusGeometry(0.22, 0.044, 5, 10), ribbon, specs.length * 2);
    const part = new THREE.Object3D();
    const anchor = new THREE.Object3D();
    const matrix = new THREE.Matrix4();

    function place(mesh, i, x, y, z, sx, sy, sz, tilt = 0) {
        part.position.set(x, y, z);
        part.rotation.set(-0.23 * Math.abs(tilt), 0, tilt);
        part.scale.set(sx, sy, sz);
        part.updateMatrix();
        mesh.setMatrixAt(i, matrix.multiplyMatrices(anchor.matrix, part.matrix));
    }
    specs.forEach(({ x, y, z, size, height, color, turn, shade = 1 }, i) => {
        anchor.position.set(x, y, z);
        anchor.rotation.y = turn;
        anchor.updateMatrix();
        if (i < groundCount) place(shadows, i, 0, -0.025, 0, size * 2.0, 1, size * 1.6);
        place(boxes, i, 0, height / 2, 0, size, height, size * 0.88);
        boxes.setColorAt(i, new THREE.Color(color).multiplyScalar(shade));
        place(ribbons, i * 2, 0, height / 2, 0, size * 0.15, height + 0.025, size * 0.89);
        place(ribbons, i * 2 + 1, 0, height - 0.035, 0, size + 0.02, 0.09, size * 0.13);
        place(bows, i * 2, -0.16, height + 0.12, 0, 1, 0.47, 0.9, -0.63);
        place(bows, i * 2 + 1, 0.16, height + 0.12, 0, 1, 0.47, 0.9, 0.63);
    });
    if (crown) {
        shadows.renderOrder = -1;
        group.userData.floorGlow = makeFloorGlow();
        group.add(group.userData.floorGlow);
    }
    group.add(shadows, boxes, ribbons, bows);
    return group;
}
