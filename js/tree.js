/** 树身与星尘使用两批柔光圆点，顶星保留立体轮廓。 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { scene, mainGroup, camera, clock } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { glowTexture, glowStrength } from './utils.js';

let star;
let ornaments;
let dust;
const starPosition = new THREE.Vector3();
const white = new THREE.Color(0xffffff);

export function createTree() {
    const { colors } = CONFIG;
    const evergreen = new THREE.Color(colors.deepGreen).lerp(new THREE.Color(colors.skyGlow), 0.32);
    const gradient = colors.treeGradient
        ? colors.treeGradient.map((color) => new THREE.Color(color))
        : [evergreen, evergreen.clone().lerp(new THREE.Color(colors.champagneGold), 0.19),
            new THREE.Color(colors.champagneGold)];
    const highlights = (colors.treeHighlights ?? [colors.accentRed, colors.champagneGold])
        .map((color) => new THREE.Color(color));
    const particles = [];
    for (let i = 0; i < CONFIG.particles.count; i++) {
        const holder = new THREE.Object3D();
        const accent = Math.random();
        holder.scale.setScalar(accent < 0.12 ? 0.82 + Math.random() * 0.4 : 0.31 + Math.random() * 0.47);
        const particle = new Particle(holder, 'ORNAMENT');
        const level = particle.posTree.y / CONFIG.particles.treeHeight + 0.5;
        const color = new THREE.Color();
        if (accent < 0.17) color.copy(highlights[0]);
        else if (accent < (colors.treeGradient ? 0.37 : 0.48)) color.copy(highlights[1]);
        else if (level < 0.5) color.copy(gradient[0]).lerp(gradient[1], level * 2);
        else color.copy(gradient[1]).lerp(gradient[2], level * 2 - 1);
        particle.color = color.lerp(white, accent < 0.48 ? 0.23 : 0.11);
        particles.push(particle);
    }
    ornaments = makePoints(particles, 0.92);
    mainGroup.add(ornaments);
    particleSystem.push(...particles);

    star = createStar();
    scene.add(star);
    if (CONFIG.activeQuality !== 'low') {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            color: 0xffc16a, map: glowTexture(), opacity: 0.32 * glowStrength(),
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        halo.scale.setScalar(5.3);
        halo.position.z = 0.22;
        star.add(halo);
    }
}

export function createDust() {
    const particles = [];
    const color = new THREE.Color(CONFIG.colors.champagneGold).lerp(white, 0.22);
    const count = Math.round(CONFIG.particles.dustCount * 0.28);
    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.1 + Math.random() * 0.22);
        const particle = new Particle(holder, 'DUST', true);
        particle.color = color;
        particles.push(particle);
    }
    dust = makePoints(particles, 0.51);
    dust.material.opacity = 0;
    dust.visible = false;
    mainGroup.add(dust);
    particleSystem.push(...particles);
}

export function starScreenPosition() {
    if (!star?.visible) return null;
    return starPosition.copy(star.position).project(camera);
}

export function updateStar(dt) {
    const reveal = STATE.opening?.star ?? 1;
    star.visible = reveal > 0;
    star.scale.setScalar(reveal);
    star.lookAt(camera.position);
    star.material.emissiveIntensity = 0.9 + 0.25 * Math.sin(clock.elapsedTime * 1.6);
    const halo = star.children[0];
    if (halo) halo.material.opacity = (0.27 + 0.07 * Math.sin(clock.elapsedTime * 1.6)) * glowStrength();

    refreshPoints(ornaments);
    const dustOpacity = STATE.mode === 'TREE' ? 0 : 0.51;
    dust.material.opacity = THREE.MathUtils.damp(dust.material.opacity, dustOpacity, 3, dt);
    dust.visible = dust.material.opacity > 0.01;
    if (dust.visible) refreshPoints(dust);
}

function makePoints(particles, opacity, settled = false) {
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.Float32BufferAttribute(new Float32Array(particles.length * 3), 3);
    const scales = new THREE.Float32BufferAttribute(new Float32Array(particles.length), 1);
    const colors = new THREE.Float32BufferAttribute(new Float32Array(particles.length * 3), 3);
    particles.forEach((particle, index) => {
        const { r, g, b } = particle.color;
        colors.setXYZ(index, r, g, b);
        if (!settled) return;
        const { x, y, z } = particle.posTree;
        positions.setXYZ(index, x, y, z);
        scales.setX(index, particle.baseScale);
    });
    geometry.setAttribute('position', settled ? positions : positions.setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('particleSize', settled ? scales : scales.setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', colors);
    const material = new THREE.PointsMaterial({
        size: 1.26, map: glowTexture(), opacity, vertexColors: true,
        transparent: true, depthWrite: false, toneMapped: false,
        // 正常混合让浅色背景上的同色辉光也保留细节。
        blending: THREE.NormalBlending,
    });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', 'attribute float particleSize; varying float vParticleSize; void main() {')
            .replace('gl_PointSize = size;', 'vParticleSize = particleSize; gl_PointSize = size * particleSize;');
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'varying float vParticleSize; void main() {')
            .replace('#include <map_particle_fragment>', `#include <map_particle_fragment>
                diffuseColor.a = sqrt(diffuseColor.a) * smoothstep(0.0, 0.09, vParticleSize);`);
    };
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.userData.particles = particles;
    return points;
}

function refreshPoints(points) {
    const { position, particleSize } = points.geometry.attributes;
    const particles = points.userData.particles;
    for (let i = 0; i < particles.length; i++) {
        const { mesh } = particles[i];
        position.setXYZ(i, mesh.position.x, mesh.position.y, mesh.position.z);
        particleSize.setX(i, mesh.scale.x);
    }
    position.needsUpdate = true;
    particleSize.needsUpdate = true;
}

function createStar() {
    const shape = new THREE.Shape();
    const points = 5;
    const outerRadius = 1.5;
    const innerRadius = 0.7;

    for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points + Math.PI / 2;
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.4,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 2,
    });
    geometry.center();

    const material = new THREE.MeshStandardMaterial({
        color: 0xffdd88,
        emissive: 0xffaa00, emissiveIntensity: 1.0,
        metalness: 1.0, roughness: 0,
    });

    const star = new THREE.Mesh(geometry, material);
    star.position.set(0, CONFIG.particles.treeHeight / 2 + 1.2, 0);
    return star;
}


/** 为贺卡生成树形定格，借用实时场景的材质与环境贴图。 */
export function createCardTree() {
    const cardScene = new THREE.Scene();
    cardScene.background = new THREE.Color(CONFIG.colors.bg);
    cardScene.environment = scene.environment;
    cardScene.fog = scene.fog;
    for (const child of [...scene.children, ...mainGroup.children]) {
        if (child.isLight) cardScene.add(child.clone());
    }
    const cardStar = new THREE.Mesh(star.geometry, star.material);
    cardStar.position.copy(star.position);
    cardScene.add(cardStar);
    // 正交相机的 PointsMaterial 默认使用像素大小，按输出比例放大圆点。
    const cardPoints = makePoints(ornaments.userData.particles, 0.92, true);
    cardScene.add(cardPoints);
    for (const particle of particleSystem) {
        if (particle.type !== 'PHOTO') continue;
        const photo = particle.mesh.clone();
        photo.position.copy(particle.posTree);
        photo.scale.setScalar(particle.baseScale);
        photo.lookAt(0, photo.position.y, 0);
        photo.rotateY(Math.PI);
        cardScene.add(photo);
    }
    return { cardScene, cardPoints };
}
