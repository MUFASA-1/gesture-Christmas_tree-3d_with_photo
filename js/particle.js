import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { camera, mainGroup, clock } from './scene.js';
import { damp } from './utils.js';

const target = new THREE.Vector3();
const inverse = new THREE.Matrix4();
const worldPhoto = new THREE.Vector3();
const inverseTreeRotation = new THREE.Quaternion();
const worldFacing = new THREE.Euler(0, 0, 0, 'YXZ');
const FOCUS_WORLD_POS = new THREE.Vector3(0, 2, 35);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let previousMode = 'TREE';
let transitionAge = 0;
let scatterAngle = 0;
let scatterSin = 0;
let scatterCos = 1;
export const particleSystem = [];

export class Particle {
    constructor(mesh, type, isDust = false, placement = null) {
        this.mesh = mesh;
        this.type = type;
        this.isDust = isDust;
        this.baseScale = mesh.scale.x;
        this.posTree = new THREE.Vector3();
        this.posScatter = new THREE.Vector3();
        const random = placement?.random ?? Math.random;
        this.phase = random() * Math.PI * 2;
        this.calculatePositions(random, placement?.position);
        if (type !== 'PHOTO') {
            const settled = CONFIG.colors.crown && !isDust;
            this.mesh.position.copy(settled ? this.posTree : this.posScatter);
            this.mesh.scale.setScalar(settled && type !== 'DECORATION' ? this.baseScale : 0);
        }
    }

    calculatePositions(random, position) {
        // 两条松散旋臂和薄厚不一的盘面，给散开的星尘一个清楚的轮廓。
        const radius = 2 + Math.sqrt(random()) * (this.isDust ? 23 : 19);
        const arm = random() < 0.5 ? Math.PI : 0;
        const angle = arm + radius * 0.28 + (random() - 0.5) * 1.4;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (CONFIG.colors.crown) {
            const spread = random() * 2 - 1;
            const depth = (random() - .5) * 16;
            const ribbon = this.isDust ? random() < .54 : random() < .73;
            const sweep = Math.sin(spread * 2.5);
            if (ribbon) {
                const breadth = 1.15 + 3.8 * (1 - Math.abs(spread));
                const cross = (random() + random() - 1) * breadth;
                this.posScatter.set(spread * 13.0 + cross * .72, sweep * 8.65 + cross + .7, depth);
            } else {
                this.posScatter.set((random() - .5) * 33, (random() - .5) * 28, depth);
            }
        } else {
            this.posScatter.set(x, y * 0.53 + 2, y * 0.3 + (random() - 0.5) * 4);
        }
        if (this.type === 'PHOTO') return;
        if (position) {
            this.posTree.copy(position);
            return;
        }

        const { treeHeight, treeRadius } = CONFIG.particles;
        const level = Math.pow(random(), 0.8);
        const treeAngle = level * Math.PI * 2 * 3 + (random() - 0.5) * 0.9;
        // 用较宽的散布填满圆锥，三圈主走向只保留为密度变化。
        const spread = treeAngle + (random() < 0.74 ? random() * Math.PI * 2 : 0);
        const height = (level - 0.5) * treeHeight + (random() - 0.5) * 0.5;
        const r = Math.max(treeRadius * (1 - level), 0.5) * (0.78 + random() * 0.26);
        this.posTree.set(Math.cos(spread) * r, height, Math.sin(spread) * r);
    }

    update(mode, focused, time, opening, move, focusMove, resize) {
        const isPhoto = this.type === 'PHOTO';
        const isDecoration = this.type === 'DECORATION';
        const isFocused = focused === this.mesh;
        let destination = this.posTree;
        if (this.featureAnchor && mode === 'TREE') {
            destination = target.copy(this.featureAnchor);
            destination.y += Math.sin(time * 0.81 + this.phase) * 0.22;
            destination.applyMatrix4(inverse);
        }
        if (opening && !isPhoto && !this.isDust) {
            destination = target.copy(this.posScatter).lerp(this.posTree, opening.gather);
        } else if (isFocused) {
            destination = target.copy(FOCUS_WORLD_POS).applyMatrix4(inverse);
        } else if (mode !== 'TREE') {
            destination = target.copy(this.posScatter);
            if (CONFIG.colors.crown) {
                const { x, y } = destination;
                destination.x = x * scatterCos - (y - 1) * scatterSin;
                destination.y = 1 + x * scatterSin + (y - 1) * scatterCos;
                if (isPhoto || isDecoration) {
                    const nearStar = 1 - THREE.MathUtils.smoothstep(Math.abs(destination.x), 2.6, 6);
                    destination.y -= Math.max(0, destination.y - 8.0) * nearStar * 0.88;
                }
            }
            const breath = reduceMotion.matches ? 0 : Math.sin(time * 0.66 + this.phase);
            destination.y += breath * 0.75;
            destination.x += breath * 0.45;
        }
        let motion = isFocused ? focusMove : move;
        if (CONFIG.colors.crown && !opening && !isFocused && !reduceMotion.matches) {
            const delay = mode === 'TREE'
                ? this.crownRole === 'tip' ? 0.22 : (isPhoto || isDecoration ? 0.32 : 0)
                : this.crownRole === 'core' ? 0.34 : (isPhoto || isDecoration ? 0.39 : this.crownRole === 'tip' ? 0 : 0.12);
            motion *= THREE.MathUtils.smoothstep(transitionAge, delay, delay + 0.18) * (isPhoto || isDecoration ? 0.86 : 1);
        }
        this.mesh.position.lerp(destination, motion);

        let size = this.baseScale;
        if (opening && isDecoration) size *= opening.light;
        else if (opening && isPhoto && !this.featureAnchor) size *= opening.ornaments;
        else if (opening && !this.isDust) size *= opening.reveal;
        else if (this.isDust) size *= mode === 'TREE' ? 0 : 0.88 + 0.22 * Math.sin(time * 0.9 + this.phase);
        else if (isFocused) size = 4.5;
        else if (isPhoto && mode === 'SCATTER' && !this.featureAnchor) size *= CONFIG.photoFrame.secondary / CONFIG.photoFrame.unit;
        else if (isDecoration && mode !== 'TREE') size *= 1.03;
        else if (!isPhoto && mode !== 'TREE') size *= CONFIG.colors.crown ? 0.83 : 0.69;
        if (isPhoto && !this.featureAnchor) {
            const stowed = mode === 'TREE';
            if (stowed) size = 0;
            this.mesh.userData.photo.interactive = !stowed;
        }
        if (isPhoto && STATE.photoHover === this.mesh) size *= 1.3;

        this.mesh.scale.setScalar(THREE.MathUtils.lerp(this.mesh.scale.x, size, resize));
        if (isPhoto) {
            this.mesh.getWorldPosition(worldPhoto);
            worldFacing.y = Math.atan2(camera.position.x - worldPhoto.x, camera.position.z - worldPhoto.z);
            worldFacing.z = Math.sin(this.phase) * 0.06;
            this.mesh.quaternion.setFromEuler(worldFacing).premultiply(inverseTreeRotation);
        }
    }
}

export function updateParticles(dt, mode, focusTarget) {
    if (mode !== previousMode) {
        previousMode = mode;
        transitionAge = 0;
    } else {
        transitionAge += dt;
    }
    const focused = mode === 'FOCUS' ? focusTarget : null;
    inverse.copy(mainGroup.matrixWorld).invert();
    mainGroup.getWorldQuaternion(inverseTreeRotation).invert();
    const move = damp(mode === 'TREE' ? 2.05 : 1.23, dt);
    const focusMove = damp(5, dt);
    const resize = damp(4, dt);
    const time = clock.elapsedTime;
    if (CONFIG.colors.crown && mode !== 'TREE' && !reduceMotion.matches) {
        scatterAngle = (scatterAngle + dt * 0.13) % (2 * Math.PI);
        scatterSin = Math.sin(scatterAngle);
        scatterCos = Math.cos(scatterAngle);
    }
    for (const particle of particleSystem) {
        if (!particle.detailCulled) particle.update(mode, focused, time, STATE.opening, move, focusMove, resize);
    }
}
