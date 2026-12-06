import * as THREE from 'three';
import { CONFIG } from './config.js';

export function createGifts() {
    const specs = [
        [-6.4, 2.8, 1.38, 1.18, 0x963748, -0.24],
        [-4.9, 5.5, 1.81, 1.53, 0x315baf, 0.29],
        [-2.4, 6.8, 1.56, 1.81, 0xba375a, -0.27],
        [-0.7, 7.8, 1.23, 0.93, 0xa89048, 0.2],
        [1.0, 6.1, 1.89, 1.53, 0x317b65, -0.31],
        [2.9, 7.2, 1.42, 1.16, 0x9c3c56, 0.32],
        [4.8, 5.4, 1.66, 1.7, 0x347694, -0.22],
        [6.6, 3.1, 1.45, 1.22, 0x573caa, 0.30],
        [4.4, 2.8, 1.25, 1.02, 0xa28435, 0.16],
    ];
    const group = new THREE.Group();
    group.position.y = -CONFIG.particles.treeHeight / 2 - 0.92;
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const wrap = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.22, emissive: 0x211121 });
    const ribbon = new THREE.MeshStandardMaterial({
        color: 0xffd887, emissive: 0xba7b35, emissiveIntensity: 0.34, roughness: 0.39, metalness: 0.25,
    });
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
        place(boxes, i, 0, height / 2, 0, size, height, size * 0.88);
        boxes.setColorAt(i, new THREE.Color(color));
        place(ribbons, i * 2, 0, height / 2, 0, size * 0.15, height + 0.025, size * 0.89);
        place(ribbons, i * 2 + 1, 0, height - 0.035, 0, size + 0.02, 0.09, size * 0.13);
        place(bows, i * 2, -0.16, height + 0.12, 0, 1, 0.47, 0.9, -0.63);
        place(bows, i * 2 + 1, 0.16, height + 0.12, 0, 1, 0.47, 0.9, 0.63);
    });
    group.add(boxes, ribbons, bows);
    return group;
}
