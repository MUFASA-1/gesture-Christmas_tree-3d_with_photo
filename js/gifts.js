import * as THREE from 'three';
import { contactShadowTexture } from './photo-frame.js';
import { CONFIG } from './config.js';

export function createGifts() {
    const palette = [0x5b3e8c, 0x8c5a86, 0xc9a66b, 0x3e5c8c];
    const specs = Array.from({ length: 9 }, (_, i) => {
        const angle = i * Math.PI * 2 / 9 + (Math.random() - 0.5) * 0.42;
        const radius = 4.4 + Math.random() * 3.3;
        const size = 1.13 + Math.random() * 1.12;
        const height = size * (0.62 + Math.random() * 0.59);
        return [Math.cos(angle) * radius, Math.sin(angle) * radius, size, height,
            palette[i % palette.length], angle + (Math.random() - 0.5) * 0.8];
    });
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
    }), specs.length);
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
    specs.forEach(([x, z, size, height, color, turn], i) => {
        anchor.position.set(x, 0, z);
        anchor.rotation.y = turn;
        anchor.updateMatrix();
        place(shadows, i, 0, -0.025, 0, size * 2.0, 1, size * 1.6);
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
