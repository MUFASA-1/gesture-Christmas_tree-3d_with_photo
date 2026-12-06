import * as THREE from 'three';
import { contactShadowTexture } from './photo-frame.js';
import { CONFIG } from './config.js';

export function createGifts() {
    const palette = [0x5b3e8c, 0x8c5a86, 0xc9a66b, 0x3e5c8c];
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
        map: contactShadowTexture(), transparent: true, opacity: 0.48, depthWrite: false,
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
    specs.forEach(({ x, y, z, size, height, color, turn }, i) => {
        anchor.position.set(x, y, z);
        anchor.rotation.y = turn;
        anchor.updateMatrix();
        if (i < groundCount) place(shadows, i, 0, -0.025, 0, size * 2.0, 1, size * 1.6);
        place(boxes, i, 0, height / 2, 0, size, height, size * 0.88);
        boxes.setColorAt(i, new THREE.Color(color));
        place(ribbons, i * 2, 0, height / 2, 0, size * 0.15, height + 0.025, size * 0.89);
        place(ribbons, i * 2 + 1, 0, height - 0.035, 0, size + 0.02, 0.09, size * 0.13);
        place(bows, i * 2, -0.16, height + 0.12, 0, 1, 0.47, 0.9, -0.63);
        place(bows, i * 2 + 1, 0.16, height + 0.12, 0, 1, 0.47, 0.9, 0.63);
    });
    group.add(shadows, boxes, ribbons, bows);
    return group;
}
