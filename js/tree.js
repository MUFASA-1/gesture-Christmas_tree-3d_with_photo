/** 批量绘制亮芯星粒，顶星保留立体轮廓。 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { scene, mainGroup, camera, clock } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { glowTexture } from './utils.js';

import { createGifts } from './gifts.js';

let star;
let gifts;
let ornaments;
let dust;
const white = new THREE.Color(0xffffff);
const twinkleTime = { value: 0 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let starTexture;

function starlightTexture() {
    if (starTexture) return starTexture;
    const texture = document.createElement('canvas');
    texture.width = texture.height = 128;
    const ctx = texture.getContext('2d');
    const radial = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    radial.addColorStop(0, 'rgba(255,255,255,1)');
    radial.addColorStop(0.18, 'rgba(255,255,255,1)');
    radial.addColorStop(0.43, 'rgba(255,255,255,.88)');
    radial.addColorStop(0.52, 'rgba(255,255,255,.13)');
    radial.addColorStop(0.78, 'rgba(255,255,255,.035)');
    radial.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 128, 128);
    starTexture = new THREE.CanvasTexture(texture);
    return starTexture;
}

export function createTree() {
    const { colors } = CONFIG;
    const base = new THREE.Color(colors.deepGreen).lerp(new THREE.Color(colors.skyGlow), 0.27);
    const gold = new THREE.Color(colors.champagneGold);
    const mid = colors.treeGradient
        ? colors.treeGradient.map((color) => new THREE.Color(color))
        : [base.clone().lerp(gold, 0.33), gold.clone().lerp(base, 0.24), gold];
    const accentColor = new THREE.Color(colors.treeHighlights?.[0] ?? colors.accentRed).lerp(gold, 0.25);
    const light = new THREE.Color(colors.treeHighlights?.[1] ?? colors.champagneGold).lerp(white, 0.68);
    const particles = [];
    const flareCount = Math.round(CONFIG.particles.count * 0.12);
    for (let i = 0; i < CONFIG.particles.count; i++) {
        const holder = new THREE.Object3D();
        const shade = Math.random();
        const flare = (i * 17) % CONFIG.particles.count < flareCount;
        const size = 0.28 + Math.random() * 0.22;
        holder.scale.setScalar(size * (flare ? 1.3 + Math.random() * 0.4 : 1));
        const particle = new Particle(holder, 'ORNAMENT');
        const level = THREE.MathUtils.clamp(particle.posTree.y / CONFIG.particles.treeHeight + 0.5, 0, 1);
        const band = Math.min(1, Math.floor(level * 2));
        const color = mid[band].clone().lerp(mid[band + 1], level * 2 - band);
        if (shade < 0.34) color.lerp(base, 0.61).multiplyScalar(0.73);
        else if (shade > 0.9) color.lerp(light, 0.81);
        else if (shade > 0.81) color.lerp(accentColor, 0.62);
        else color.lerp(light, 0.15);
        particle.flare = flare;
        if (flare) color.lerp(light, 0.78);
        particle.color = color;
        particles.push(particle);
    }
    ornaments = makePoints(particles, 0.92);
    mainGroup.add(ornaments);
    particleSystem.push(...particles);

    star = createStar();
    scene.add(star);
    gifts = createGifts();
    mainGroup.add(gifts);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0xffc978, map: glowTexture(), opacity: 0.3,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    halo.scale.setScalar(4.8);
    halo.position.z = 0.22;
    star.add(halo);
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

export function reduceTreeDetail() {
    const geometry = ornaments.geometry;
    const particles = ornaments.userData.particles;
    const current = Math.min(particles.length, geometry.drawRange.count);
    const next = Math.max(1650, Math.floor(current * 0.84));
    if (next >= current) return false;
    geometry.setDrawRange(0, next);
    for (let i = next; i < current; i++) particles[i].detailCulled = true;
    return true;
}

export function updateStar(dt) {
    const reveal = STATE.opening?.star ?? 1;
    star.visible = reveal > 0;
    star.scale.setScalar(reveal);
    star.lookAt(camera.position);
    gifts.scale.setScalar(STATE.opening ? THREE.MathUtils.smoothstep(STATE.opening.gather, 0.6, 1) : 1);
    star.material.emissiveIntensity = 0.6;
    const halo = star.children[0];
    halo.material.opacity = reduceMotion.matches ? 0.30 : 0.31 + 0.03 * Math.sin(clock.elapsedTime * 1.6);

    if (!reduceMotion.matches) twinkleTime.value = clock.elapsedTime;
    refreshPoints(ornaments);
    const dustOpacity = STATE.mode === 'TREE' ? 0 : 0.51;
    dust.material.opacity = THREE.MathUtils.damp(dust.material.opacity, dustOpacity, 3, dt);
    dust.visible = dust.material.opacity > 0.01;
    if (dust.visible) refreshPoints(dust);
}

function makePoints(particles, opacity) {
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.Float32BufferAttribute(new Float32Array(particles.length * 3), 3);
    const scales = new THREE.Float32BufferAttribute(new Float32Array(particles.length), 1);
    const colors = new THREE.Float32BufferAttribute(new Float32Array(particles.length * 3), 3);
    const variation = new THREE.Float32BufferAttribute(new Float32Array(particles.length * 2), 2);
    particles.forEach((particle, index) => {
        const { r, g, b } = particle.color;
        colors.setXYZ(index, r * 1.18, g * 1.18, b * 1.18);
        variation.setXY(index, particle.phase, particle.flare ? 1 : 0);
    });
    geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('particleSize', scales.setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', colors);
    geometry.setAttribute('particleVariation', variation);
    const material = new THREE.PointsMaterial({
        size: 1.02, map: starlightTexture(), opacity, vertexColors: true,
        transparent: true, depthWrite: false, fog: Boolean(particles[0]?.isDust),
        // 正常混合让浅色背景上的同色辉光也保留细节。
        blending: THREE.NormalBlending,
    });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.twinkleTime = twinkleTime;
        const varyings = 'varying float vFlare; varying float vSparkle; varying float vParticleSize;';
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', `${varyings}
                attribute float particleSize; attribute vec2 particleVariation; uniform float twinkleTime;
                void main() {`)
            .replace('gl_PointSize = size;', `
                vParticleSize = particleSize;
                vFlare = particleVariation.y;
                float phase = particleVariation.x;
                float pulse = 0.5 + 0.5 * sin(twinkleTime * (1.55 + 0.16 * phase) + phase);
                vSparkle = mix(0.80 + 0.20 * pulse, 0.38 + 0.62 * pow(pulse, 3.0), vFlare);
                gl_PointSize = size * particleSize;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', varyings + 'void main() {')
            .replace('#include <map_particle_fragment>', `#include <map_particle_fragment>
                if (vFlare > 0.5) {
                    vec2 d = abs(gl_PointCoord - 0.5) * 2.0;
                    float rays = (1.0 - smoothstep(0.04, 0.21, min(d.x, d.y)))
                        * (1.0 - smoothstep(0.15, 0.97, max(d.x, d.y)));
                    diffuseColor.a = max(diffuseColor.a * 0.8, rays * 0.86);
                }
                diffuseColor.a *= vSparkle * smoothstep(0.0, 0.09, vParticleSize);`);
    };
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.userData.particles = particles;
    return points;
}

function refreshPoints(points) {
    const { position, particleSize } = points.geometry.attributes;
    const particles = points.userData.particles;
    const count = Math.min(points.geometry.drawRange.count, particles.length);
    for (let i = 0; i < count; i++) {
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
        color: 0xffd9a0,
        emissive: 0xffb84d, emissiveIntensity: 0.6,
        metalness: 0.3, roughness: 0.35, envMapIntensity: 0.38, fog: false,
    });

    const star = new THREE.Mesh(geometry, material);
    star.position.set(0, CONFIG.particles.treeHeight / 2 + 1.2, 0);
    return star;
}
