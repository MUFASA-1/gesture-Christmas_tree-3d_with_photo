import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Particle, particleSystem } from './particle.js';

const material = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.28, roughness: 0.34,
    emissive: 0xb27c9a, emissiveIntensity: 0.18,
});

// Interleave sizes and shapes so each quality tier keeps a mix.
const mounts = [
    ['ball', .19, .39, .67], ['stocking', .39, 2.18, .74], ['gift', .22, 1.82, .68],
    ['ball', .54, .76, .64], ['cane', .31, 1.31, .72], ['ball', .65, 2.02, .57],
    ['gift', .47, .87, .60], ['ball', .12, 2.69, .76], ['stocking', .25, .68, .72],
    ['ball', .72, .71, .54], ['lamp', .57, 1.94, .45], ['gift', .10, 1.28, .73],
    ['stocking', .59, 1.19, .60], ['ball', .37, .26, .70], ['cane', .45, 2.85, .66],
    ['lamp', .17, 1.62, .44], ['gift', .32, 2.48, .71], ['ball', .79, 2.46, .53],
    ['ball', .28, 3.39, .59], ['lamp', .68, 1.37, .40], ['cane', .36, 5.5, .66],
    ['ball', .44, 4.55, .67], ['stocking', .21, 4.72, .66], ['gift', .56, 3.82, .58],
    ['ball', .14, 4.05, .72], ['lamp', .38, .92, .39], ['stocking', .49, 5.69, .65],
    ['ball', .63, 3.36, .58], ['gift', .29, 5.32, .65], ['lamp', .23, 2.92, .43],
    ['cane', .62, 4.61, .59], ['ball', .33, 4.12, .65], ['lamp', .83, .83, .40],
    ['stocking', .72, 1.70, .58], ['ball', .49, 2.95, .57], ['gift', .08, 2.38, .70],
];
const finishes = [0xff91bc, 0xffd19a, 0xa194ff, 0x8bdef1, 0xf57f9e];

function soup(parts) {
    const positions = [];
    const normals = [];
    const colors = [];
    const color = new THREE.Color();
    for (const [part, tint] of parts) {
        const geo = part.index ? part.toNonIndexed() : part;
        const { position, normal, uv } = geo.attributes;
        for (let i = 0; i < position.count; i++) {
            positions.push(position.getX(i), position.getY(i), position.getZ(i));
            normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
            color.set(typeof tint === 'function' ? tint(uv.getX(i), uv.getY(i)) : tint);
            colors.push(color.r, color.g, color.b);
        }
        if (geo !== part) geo.dispose();
        part.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
}

function makeShapes() {
    const box = (x, y, z, lift = 0) => new THREE.BoxGeometry(x, y, z).translate(0, lift, 0);
    const ring = (x, y, tilt) => new THREE.TorusGeometry(.17, .037, 5, 11)
        .rotateZ(tilt).translate(x, y, 0);
    const stocking = new THREE.Shape();
    stocking.moveTo(-.38, .60);
    stocking.lineTo(.29, .60);
    stocking.lineTo(.22, -.04);
    stocking.quadraticCurveTo(.76, -.12, .73, -.42);
    stocking.quadraticCurveTo(.64, -.71, .02, -.58);
    stocking.quadraticCurveTo(-.44, -.50, -.40, -.17);
    stocking.closePath();
    const cane = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-.21, -.72, 0), new THREE.Vector3(-.21, .35, 0),
        new THREE.Vector3(-.08, .62, 0), new THREE.Vector3(.20, .65, 0),
        new THREE.Vector3(.38, .43, 0), new THREE.Vector3(.37, .28, 0),
    ]);
    return {
        ball: soup([
            [new THREE.SphereGeometry(.57, 14, 10), 0xffebf9],
            [new THREE.CylinderGeometry(.17, .20, .18, 9).translate(0, .60, 0), 0xffe1a7],
            [ring(0, .75, 0).scale(.57, 1, 1), 0xffecbe],
        ]),
        gift: soup([
            [box(1.05, .85, .91), 0xc15586], [box(1.08, .12, .94, .42), 0xdf79a5],
            [box(.16, .89, .953), 0xffd49a], [box(1.09, .88, .15), 0xffdfa7],
            [ring(-.16, .55, .52), 0xffe1a5], [ring(.16, .55, -.52), 0xffe1a5],
        ]),
        stocking: soup([
            [new THREE.ExtrudeGeometry(stocking, { depth: .17, bevelSize: .046, bevelThickness: .043,
                bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -.085), 0xd6406b],
            [box(.76, .25, .35, .57), 0xffead7],
        ]),
        cane: soup([
            [new THREE.TubeGeometry(cane, 45, .115, 7, false),
                u => Math.floor(u * 12) % 2 ? 0xd94470 : 0xffefe0],
        ]),
        lamp: soup([
            [new THREE.SphereGeometry(.48, 10, 8).scale(.73, 1.22, .73), 0xffe7ff],
            [new THREE.CylinderGeometry(.23, .23, .22, 8).translate(0, .53, 0), 0xeac69a],
        ]),
    };
}

export function createOrnaments() {
    const group = new THREE.Group();
    const shapes = makeShapes();
    const batches = [];
    const limit = { low: 18, medium: 31, high: 36 }[CONFIG.activeQuality];
    for (const [kind, geometry] of Object.entries(shapes)) {
        const specs = mounts.slice(0, limit).filter(mount => mount[0] === kind);
        const batch = new THREE.InstancedMesh(geometry, material, specs.length);
        batch.frustumCulled = false;
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const pieces = specs.map(([, level, angle, size], index) => {
            const radius = 10.65 * (1 - level) ** 0.96;
            const holder = new THREE.Object3D();
            holder.scale.setScalar(size * 1.54);
            const position = new THREE.Vector3(radius * Math.cos(angle), (level - .5) * CONFIG.particles.treeHeight,
                radius * Math.sin(angle));
            const particle = new Particle(holder, 'DECORATION', false, { position });
            particleSystem.push(particle);
            if (kind === 'ball' || kind === 'lamp') batch.setColorAt(index, new THREE.Color(finishes[index % finishes.length]));
            return particle;
        });
        group.add(batch);
        batches.push({ batch, pieces });
    }
    const observer = new THREE.Vector3();
    group.userData.update = (camera, parent, time) => {
        parent.worldToLocal(observer.copy(camera.position));
        for (const { batch, pieces } of batches) {
            pieces.forEach(({ mesh, phase }, index) => {
                const { x, z } = mesh.position;
                const facing = Math.atan2(observer.x - x, observer.z - z);
                const sway = Math.sin(phase + time * .92);
                mesh.rotation.set(.11 * sway, facing + .12 * sway, .20 * sway);
                mesh.updateMatrix();
                batch.setMatrixAt(index, mesh.matrix);
            });
            batch.instanceMatrix.needsUpdate = true;
        }
    };
    return group;
}
