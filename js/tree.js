/** 批量绘制亮芯星粒，顶星保留立体轮廓。 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { scene, mainGroup, camera, clock, renderer } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { glowTexture, seededRandom } from './utils.js';

import { createGifts } from './gifts.js';
import { createOrnaments } from './ornaments.js';

let star;
let gifts;
let ornaments;
let lightRoute;
let foliage;
let groundLights;
let hangingOrnaments;
let scatterStars;
let dust;
const white = new THREE.Color(0xffffff);
const twinkleTime = { value: 0 };
const openingLight = { value: 1 };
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
    const particles = colors.crown ? makeCrownParticles(colors.crown, mid, accentColor, light) : [];
    const flareCount = Math.round(CONFIG.particles.count * 0.12);
    for (let i = particles.length; i < CONFIG.particles.count; i++) {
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
    if (colors.crown) {
        foliage = createFoliage(colors.crown);
        foliage.renderOrder = -1;
        mainGroup.add(foliage);
        lightRoute = createLightRoute(colors.crown.route);
        mainGroup.add(lightRoute);
        groundLights = createGroundLights();
        mainGroup.add(groundLights);
        hangingOrnaments = createOrnaments();
        mainGroup.add(hangingOrnaments);
        scatterStars = createScatterStars();
        scene.add(scatterStars);
    }

    star = createStar();
    scene.add(star);
    gifts = createGifts();
    mainGroup.add(gifts);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        color: colors.crown ? 0xffaecf : 0xffc978, map: glowTexture(), opacity: 0.3,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    halo.scale.setScalar(colors.crown ? 7.4 : 4.8);
    halo.position.z = colors.crown ? 0.85 : 0.22;
    star.add(halo);
}

const branchLevels = [0.066, 0.158, 0.257, 0.368, 0.469, 0.58, 0.69, 0.783, 0.872, 0.946];
const turn = Math.PI * 2;
const routePhase = 0.66;
const crownRadius = level => 10.95 * (1 - level) ** 0.99 + 0.27;
const branchEnds = branchLevels.map(crownRadius);
const routeAngle = level => routePhase + turn * 3 * ((level - 0.054) / 0.875);

function createFoliage(palette) {
    const random = seededRandom(palette.seed + 67);
    const { treeHeight } = CONFIG.particles;
    const positions = [];
    const faces = [];
    const flecks = [];

    // A closed inner canopy keeps the silhouette readable from behind.
    const sides = 36;
    for (let i = 0; i <= 21; i++) {
        const level = i / 21;
        for (let j = 0; j < sides; j++) {
            const a = j / sides * turn;
            const radius = i === 0 ? 0.12 : crownRadius(level) *
                (0.66 + 0.055 * Math.sin(a * 5 + level * 7) + 0.027 * Math.sin(a * 9 - level * 16));
            positions.push(Math.cos(a) * radius, (level - .5) * treeHeight, Math.sin(a) * radius);
            flecks.push(.35);
            if (!i) continue;
            const prev = (i - 1) * sides;
            const next = (j + 1) % sides;
            faces.push(prev + j, prev + sides + j, prev + next, prev + next, prev + sides + j, prev + sides + next);
        }
    }

    function addSprig(start, end, width, variation) {
        const direction = end.clone().sub(start);
        const sideways = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
        const axis = direction.clone().normalize();
        const up = sideways.clone().cross(axis).normalize();
        const rings = [[0, .14], [.29, .74], [.53, 1], [.74, .58], [.93, .19], [1, .018]];
        const i0 = positions.length / 3;
        for (const [j, [at, cross]] of rings.entries()) {
            const p = start.clone().addScaledVector(direction, at);
            p.y -= Math.sin(at * Math.PI) * (.10 + width * .16);
            for (let k = 0; k < 7; k++) {
                const angle = k / 7 * turn;
                const r = width * cross * (.84 + random() * .27);
                const v = p.clone().addScaledVector(sideways, Math.cos(angle) * r)
                    .addScaledVector(up, Math.sin(angle) * r * .51);
                positions.push(v.x, v.y, v.z);
                flecks.push(variation + random() * .22);
                if (!j) continue;
                const base = i0 + (j - 1) * 7;
                const next = (k + 1) % 7;
                faces.push(base + k, base + k + 7, base + next, base + next, base + k + 7, base + next + 7);
            }
        }
        const needles = CONFIG.activeQuality === 'low' ? 9 : 15;
        for (let i = 0; i < needles; i++) {
            const at = .29 + random() * .60;
            const turn = random() * Math.PI * 2;
            const across = Math.sin(Math.PI * at) * width;
            const normal = sideways.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn) * .58);
            const base = start.clone().addScaledVector(direction, at).addScaledVector(normal, across * .78);
            const end = base.clone().addScaledVector(normal, width * (.22 + random() * .40))
                .addScaledVector(axis, width * (.22 + random() * .34));
            const edge = axis.clone().multiplyScalar(width * (.065 + random() * .045));
            const first = positions.length / 3;
            const tone = variation + .13 + random() * .28;
            for (const point of [base.clone().sub(edge), end, base.clone().add(edge)]) {
                positions.push(point.x, point.y, point.z);
                flecks.push(tone);
            }
            faces.push(first, first + 1, first + 2);
        }
    }

    branchLevels.forEach((level, layer) => {
        const count = layer < 4 ? 11 : layer < 8 ? 9 : 6;
        for (let i = 0; i < count; i++) {
            const a = i / count * turn + layer * 1.13 + (random() - .5) * .39;
            const h = THREE.MathUtils.clamp(level + (random() - .5) * .066, .045, .98);
            const radius = crownRadius(h);
            const reach = radius * (.87 + random() * .16);
            const y = (h - .5) * treeHeight;
            const start = new THREE.Vector3(Math.cos(a) * radius * .27, y + .64, Math.sin(a) * radius * .27);
            const end = new THREE.Vector3(Math.cos(a) * reach, y + (random() - .52) * .69, Math.sin(a) * reach);
            addSprig(start, end, radius * (.117 + random() * .035), .26 + random() * .50);
            for (const sign of [-1, 1]) {
                const root = start.clone().lerp(end, .31 + random() * .24);
                const spur = a + sign * (.24 + random() * .19);
                const r = reach * (.73 + random() * .20);
                addSprig(root, new THREE.Vector3(Math.cos(spur) * r, y - .14 + random() * .91, Math.sin(spur) * r),
                    radius * (.048 + random() * .025), .27 + random() * .52);
            }
        }
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('sprig', new THREE.Float32BufferAttribute(flecks, 1));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const material = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
            coverage: { value: 1 },
            shade: { value: new THREE.Color(palette.core) },
            needles: { value: new THREE.Color(palette.needles) },
            warm: { value: new THREE.Color(palette.warmLight) },
            treeHeight: { value: treeHeight },
            phase: { value: routePhase },
        },
        vertexShader: `
            attribute float sprig;
            uniform float treeHeight;
            uniform float phase;
            varying vec3 surface;
            varying float diffuse;
            varying float lamp;
            varying float tuft;
            void main() {
                surface = position;
                tuft = sprig;
                vec3 n = normalize(normal);
                diffuse = max(0.0, dot(n, normalize(vec3(-.48, .79, .42))));
                float level = position.y / treeHeight + .5;
                float route = phase + 18.849556 * ((level - .054) / .875);
                float radius = 10.95 * pow(clamp(1.0 - level, 0.0, 1.0), .99) + .27;
                float distanceToLight = length(position.xz - vec2(cos(route), sin(route)) * radius);
                lamp = exp(-distanceToLight * .70);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float coverage;
            uniform vec3 shade;
            uniform vec3 needles;
            uniform vec3 warm;
            varying vec3 surface;
            varying float diffuse;
            varying float lamp;
            varying float tuft;
            void main() {
                float stipple = fract(dot(mod(floor(gl_FragCoord.xy), 4.0), vec2(.75488, .56984)));
                if (coverage < stipple) discard;
                vec3 grid = floor(surface * vec3(23.0, 39.0, 23.0));
                float grain = fract(sin(dot(grid, vec3(12.9898, 78.233, 41.391))) * 43758.5453);
                vec3 broad = floor(surface * vec3(6.0, 9.0, 6.0));
                float bark = fract(sin(dot(broad, vec3(14.21, 55.19, 85.37))) * 13758.5417);
                float detail = grain * .71 + bark * .29;
                vec3 color = mix(shade, needles, clamp(tuft * .60 + detail * .20, 0.0, 1.0));
                color *= .38 + diffuse * .37 + detail * .34;
                color = mix(color, warm, lamp * (.04 + .15 * diffuse) * (.33 + detail * .67));
                gl_FragColor = vec4(color, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
    });
    return new THREE.Mesh(geometry, material);
}

function makeCrownParticles(palette, gradient, pink, cream) {
    const { count, treeHeight, treeRadius } = CONFIG.particles;
    const random = seededRandom(palette.seed);
    const core = new THREE.Color(palette.core);
    const roles = Array.from({ length: count }, (_, i) => {
        if (i < Math.round(count * 0.30)) return 'core';
        return i < Math.round(count * 0.85) ? 'branch' : 'tip';
    });
    // 随机交错角色，让动态降档截短 drawRange 时仍保留三层。
    for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [roles[i], roles[j]] = [roles[j], roles[i]];
    }

    return roles.map(role => {
        const holder = new THREE.Object3D();
        let level;
        let radius;
        let angle;

        if (role === 'core') {
            level = random() ** 1.42;
            radius = Math.max(0.17, treeRadius * 1.24 * (1 - level) ** 0.96) * (0.16 + Math.sqrt(random()) * 0.72);
            angle = random() * turn;
        } else {
            const layer = Math.min(branchLevels.length - 1, Math.floor(random() ** 1.40 * branchLevels.length));
            const tip = role === 'tip';
            const spoke = Math.floor(random() * (layer > 5 ? 6 : 8));
            const reach = tip ? 0.85 + random() * 0.20 : 0.43 + random() * 0.57;
            const spread = tip ? 0.20 : 0.38;
            angle = spoke * turn / (layer > 5 ? 6 : 8) + layer * 0.57 + (random() - 0.5) * spread * 2;
            radius = branchEnds[layer] * reach * (0.9 + random() * 0.22);
            level = branchLevels[layer] + (random() - 0.5) * (tip ? 0.078 : 0.14)
                - (reach - 0.6) * 0.065 + Math.sin(spoke * 1.8 + layer) * 0.026;
            level = THREE.MathUtils.clamp(level, 0.015, 0.98);
        }

        const facing = 0.52 + 0.48 * Math.cos(angle - 0.8);
        const gradientIndex = Math.min(1, Math.floor(level * 2));
        const color = gradient[gradientIndex].clone().lerp(gradient[gradientIndex + 1], level * 2 - gradientIndex);
        let flare = false;
        if (role === 'core') {
            holder.scale.setScalar(0.29 + random() * 0.24);
            color.lerp(core, 0.52).multiplyScalar(0.76 + 0.24 * facing);
        } else if (role === 'branch') {
            holder.scale.setScalar(0.34 + random() * 0.29);
            color.lerp(core, 0.45 * (1 - facing)).lerp(cream, 0.10 + facing * 0.18);
        } else {
            flare = random() < 0.15 && facing > 0.55;
            holder.scale.setScalar((0.52 + random() * 0.32) * (flare ? 1.55 : 1));
            color.lerp(random() < 0.68 ? pink : cream, 0.29 + facing * 0.58);
        }

        const position = new THREE.Vector3(Math.cos(angle) * radius,
            (level - 0.5) * treeHeight, Math.sin(angle) * radius);
        const particle = new Particle(holder, 'ORNAMENT', false, { position, random });
        particle.crownRole = role;
        particle.flare = flare;
        particle.color = color;
        return particle;
    });
}

function createLightRoute(color) {
    const { treeHeight } = CONFIG.particles;
    const points = Array.from({ length: 145 }, (_, i) => {
        const t = i / 144;
        const level = .054 + .875 * t;
        const angle = routeAngle(level);
        const radius = crownRadius(level) * .962 + .26 + Math.sin(angle * 2.0) * .07;
        return new THREE.Vector3(Math.cos(angle) * radius,
            (level - .5) * treeHeight + .18 * Math.sin(angle * 1.63), Math.sin(angle) * radius);
    });
    const path = new THREE.CatmullRomCurve3(points);
    const route = new THREE.Group();
    const uniforms = {
        tint: { value: new THREE.Color(color) },
        strength: { value: 0 },
        pathReveal: { value: 1 },
    };
    for (const [radius, alpha, shell] of [[.069, .94, 0], [.152, .18, 1]]) {
        const material = new THREE.ShaderMaterial({
            transparent: true, depthTest: true, depthWrite: false,
            blending: shell ? THREE.AdditiveBlending : THREE.NormalBlending,
            uniforms: { ...uniforms, alpha: { value: alpha }, shell: { value: shell } },
            vertexShader: `
                varying vec2 routeUv;
                varying vec3 n;
                varying vec3 view;
                void main() {
                    routeUv = uv;
                    n = normalize(normalMatrix * normal);
                    vec4 p = modelViewMatrix * vec4(position, 1.0);
                    view = normalize(-p.xyz);
                    gl_Position = projectionMatrix * p;
                }
            `,
            fragmentShader: `
                uniform vec3 tint;
                uniform float strength;
                uniform float pathReveal;
                uniform float alpha;
                uniform float shell;
                varying vec2 routeUv;
                varying vec3 n;
                varying vec3 view;
                void main() {
                    float reveal = 1.0 - smoothstep(pathReveal, pathReveal + .04, routeUv.x);
                    float ends = smoothstep(0.0, .013, routeUv.x) * (1.0 - smoothstep(.98, 1.0, routeUv.x));
                    float soft = mix(1.0, smoothstep(.02, .78, dot(normalize(n), normalize(view))), shell);
                    gl_FragColor = vec4(tint, strength * reveal * ends * alpha * soft);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `,
        });
        route.add(new THREE.Mesh(new THREE.TubeGeometry(path, 195, radius, 8, false), material));
    }
    route.userData.light = uniforms;
    return route;
}

function createGroundLights() {
    const random = seededRandom(CONFIG.colors.crown.seed + 166);
    const count = { low: 290, medium: 920, high: 1260 }[CONFIG.activeQuality];
    const positions = [];
    const colors = [];
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
        const ring = Math.floor(random() * 6);
        const a = random() * turn;
        const radius = 3.1 + ring * 2.55 + (random() - 0.5) * (0.60 + ring * 0.14);
        positions.push(Math.cos(a) * radius, -CONFIG.particles.treeHeight / 2 - 0.96 + random() * 0.095,
            Math.sin(a) * radius);
        tint.set(i % 6 === 0 ? 0xf9d3cb : 0xc38df5).multiplyScalar((0.29 + random() * 0.55) * (0.52 + 0.48 * Math.max(0, Math.sin(a))));
        colors.push(tint.r, tint.g, tint.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
        size: 0.27, map: starlightTexture(), vertexColors: true, opacity: 0.60,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    return points;
}

function createScatterStars() {
    const random = seededRandom(CONFIG.colors.crown.seed + 621);
    const count = { low: 480, medium: 1450, high: 2400 }[CONFIG.activeQuality];
    const positions = [];
    const seeds = [];
    for (let i = 0; i < count; i++) {
        const x = (random() * 2 - 1);
        const ribbon = random() < .51;
        const y = ribbon ? Math.sin(x * 2.45) * 8.8 + (random() + random() - 1) * 7.3
            : (random() - .5) * 33;
        positions.push(x * (ribbon ? 16 : 27), y, (random() - .56) * 38);
        seeds.push(random(), random());
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 2));
    const material = new THREE.ShaderMaterial({
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        uniforms: { clock: twinkleTime, visibility: { value: 0 }, pixelRatio: { value: 1 } },
        vertexShader: `
            attribute vec2 seed;
            uniform float clock;
            uniform float pixelRatio;
            varying vec2 speck;
            varying float sparkle;
            void main() {
                speck = seed;
                vec3 p = position;
                p.x += sin(clock * .30 + seed.x * 20.0 + p.y * .13) * .59;
                p.y += cos(clock * .43 + seed.x * 12.0) * .38;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                sparkle = .50 + .50 * pow(.5 + .5 * sin(clock * (1.4 + seed.y) + seed.x * 26.0), 2.0);
                gl_PointSize = min(10.0, (1.9 + pow(seed.y, 6.0) * 4.8) * 42.0 / -mv.z) * pixelRatio;
                gl_Position = projectionMatrix * mv;
            }
        `,
        fragmentShader: `
            uniform float visibility;
            varying vec2 speck;
            varying float sparkle;
            void main() {
                vec2 p = abs(gl_PointCoord - .5) * 2.0;
                float r = length(p);
                float core = 1.0 - smoothstep(.12, .42, r);
                float haze = pow(max(0.0, 1.0 - r), 2.1) * .48;
                float cross = step(.925, speck.y) * (1.0 - smoothstep(.06, .22, min(p.x,p.y)))
                    * (1.0 - smoothstep(.0, .94, max(p.x,p.y)));
                vec3 tint = mix(vec3(.26, .12, .78), vec3(1.0, .41, .59), smoothstep(.05, .70, speck.x));
                tint = mix(tint, vec3(1.0, .78, .53), step(.88, speck.x));
                gl_FragColor = vec4(tint, max(core + haze, cross) * visibility * sparkle);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.visible = false;
    return points;
}

export function createDust() {
    const particles = [];
    const color = new THREE.Color(CONFIG.colors.champagneGold).lerp(white, 0.22);
    const count = Math.round(CONFIG.particles.dustCount * 0.28);
    const accents = [0xd078df, 0xfca7d4, 0x9485ff, 0x82d1ff, 0xffd6a0].map(tint => new THREE.Color(tint));
    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.1 + Math.random() * 0.22);
        const particle = new Particle(holder, 'DUST', true);
        particle.color = CONFIG.colors.crown ? accents[i % accents.length] : color;
        if (CONFIG.colors.crown) particle.flare = i % 14 === 0;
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
    gifts.scale.setScalar(STATE.opening && !CONFIG.colors.crown ? THREE.MathUtils.smoothstep(STATE.opening.gather, 0.6, 1) : 1);
    if (groundLights) {
        const glow = gifts.userData.floorGlow;
        glow.material.opacity = 0.47 * (STATE.opening?.rootLight ?? 1);
        groundLights.material.opacity = 0.68 * (STATE.opening?.rootLight ?? 1);
        hangingOrnaments.userData.update(camera, mainGroup, reduceMotion.matches ? 0 : clock.elapsedTime);
        const uniforms = scatterStars.material.uniforms;
        uniforms.visibility.value = THREE.MathUtils.damp(uniforms.visibility.value, STATE.mode === 'TREE' ? 0 : .86, 2.5, dt);
        uniforms.pixelRatio.value = renderer.getPixelRatio();
        scatterStars.visible = uniforms.visibility.value > .015;
    }
    star.material.emissiveIntensity = CONFIG.colors.crown ? 0.25 : 0.6;
    const halo = star.children[0];
    const haloOpacity = CONFIG.colors.crown ? 0.59 : 0.30;
    halo.material.opacity = haloOpacity + (reduceMotion.matches ? 0 : 0.03 * Math.sin(clock.elapsedTime * 1.6));

    if (!reduceMotion.matches) twinkleTime.value = clock.elapsedTime;
    refreshPoints(ornaments);
    if (lightRoute) {
        const uniforms = lightRoute.userData.light;
        const opacity = STATE.mode === 'TREE' ? (STATE.opening?.reveal ?? 1) : .29;
        uniforms.strength.value = THREE.MathUtils.damp(uniforms.strength.value, opacity, 5, dt);
        lightRoute.visible = uniforms.strength.value > 0.003;
        uniforms.pathReveal.value = STATE.opening?.light ?? 1;
        openingLight.value = uniforms.pathReveal.value;
        const coverage = foliage.material.uniforms.coverage;
        const target = STATE.mode === 'TREE'
            ? THREE.MathUtils.smoothstep(STATE.opening?.gather ?? 1, 0.45, 1) * (STATE.opening?.foliage ?? 1) : 0;
        coverage.value = reduceMotion.matches ? target : THREE.MathUtils.damp(coverage.value, target, 4.5, dt);
        foliage.visible = coverage.value > 0.003;
    }
    const dustOpacity = STATE.mode === 'TREE' ? 0 : (CONFIG.colors.crown ? 0.75 : 0.51);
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
        shader.uniforms.openingLight = openingLight;
        const varyings = 'varying float vFlare; varying float vSparkle; varying float vParticleSize;';
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', `${varyings}
                attribute float particleSize; attribute vec2 particleVariation;
                uniform float twinkleTime; uniform float openingLight;
                void main() {`)
            .replace('gl_PointSize = size;', `
                vParticleSize = particleSize;
                vFlare = particleVariation.y;
                float phase = particleVariation.x;
                float pulse = 0.5 + 0.5 * sin(twinkleTime * (1.55 + 0.16 * phase) + phase);
                vSparkle = mix(0.80 + 0.20 * pulse, 0.38 + 0.62 * pow(pulse, 3.0), vFlare);
                float height = position.y / 24.0 + 0.5;
                float revealed = smoothstep(height - 0.12, height + 0.018, openingLight);
                vSparkle *= mix(0.18, 1.0, max(revealed, step(1.0, openingLight)));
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
    if (CONFIG.colors.crown) return createFacetedStar();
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

function createFacetedStar() {
    const points = Array.from({ length: 10 }, (_, i) => {
        const angle = Math.PI / 2 + i * Math.PI / 5;
        const radius = i % 2 ? 0.73 : 1.54;
        return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    });
    const colors = [0xffe6ba, 0xce8061, 0xfff2d2, 0xdc9a7e, 0xffd9bc,
        0xc88273, 0xfcc4a6, 0xfff1d9, 0xd18b70, 0xffdbb4];
    const positions = [];
    const tints = [];
    for (const depth of [0.68, -0.55]) {
        points.forEach((point, i) => {
            const color = new THREE.Color(colors[i]);
            const next = points[(i + 1) % points.length];
            positions.push(0, 0, depth, ...(depth > 0 ? point : next), ...(depth > 0 ? next : point));
            for (let corner = 0; corner < 3; corner++) tints.push(color.r, color.g, color.b);
        });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
    geometry.computeVertexNormals();
    const star = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        vertexColors: true, emissive: 0x9d4510, emissiveIntensity: 0.25,
        metalness: 0.43, roughness: 0.36, envMapIntensity: 0.45, fog: false,
    }));
    star.position.y = CONFIG.particles.treeHeight / 2 + 0.85;
    return star;
}
