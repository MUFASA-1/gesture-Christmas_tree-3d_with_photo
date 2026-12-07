/**
 * 全局配置与运行时状态。
 * 想调效果基本只改这一个文件就够了。
 */

export const CONFIG = {
    photoFrame: {
        unit: 1.4,
        primary: 2.95,
        secondary: 2.18,
        inset: 0.048,
        paper: '#50354f',
        trim: '#aa7797',
        photoEdge: '#896280',
    },
    colors: {
        bg: 0x050d1a,            // 深邃午夜蓝
        fog: 0x050d1a,
        champagneGold: 0xffd966,
        deepGreen: 0x03180a,
        accentRed: 0x990000,
        snowTint: 0xf1dcaf,
        skyGlow: 0x427052,
        aurora: [0x3dd7a6, 0x348d86, 0x3b6ca7],
        treeGradient: [0x1e7c53, 0x45905b, 0x8eae58],
    },

    /** 按设备能力分配粒子预算和像素倍率。 */
    quality: {
        high:   { count: 3300, dustCount: 3300, snowCount: 1200 },
        medium: { count: 2460, dustCount: 2350, snowCount: 900 },
        low:    { count: 1720, dustCount: 1500, snowCount: 600 },
    },

    particles: {
        // count / dustCount / snowCount 由 applyQuality() 在启动时按设备填入
        treeHeight: 24,
        treeRadius: 8,
    },

    camera: {
        z: 50,
        minDistance: 15,
        maxDistance: 120,
    },

    photos: {
        maxCount: 120,           // 上限，防止选中一个上千张的文件夹后显存爆掉
        loops: 3,                // 照片沿树身螺旋绕几圈
        placeholderCount: 5,     // 一张照片都加载不到时挂几张占位图
    },

    preload: {
        /**
         * 把照片放进 ./images/，再建一个 images/manifest.json 列出文件名即可自动加载。
         * 参考 images/manifest.example.json。没有这个文件就静默跳过 —— 不会产生 404 刷屏。
         */
        manifest: './images/manifest.json',

        // 没有任何本地照片时的兜底示例图（来自 Unsplash）
        fallbackImages: [
            'https://images.unsplash.com/photo-1543589077-47d81606c1bf?q=80&w=600',
            'https://images.unsplash.com/photo-1576919228236-a097c32a5cd4?q=80&w=600',
            'https://images.unsplash.com/photo-1512389142860-9c449e58a543?q=80&w=600',
        ],
    },

    gestures: {
        pinchRatio: 0.52,          // 低于此值判定为捏合
        minHandSize: 0.02,         // 手太小（太远）时忽略，避免抖动
    },
};

/**
 * 风格预设：用 URL 参数切换整棵树的配色，?style=pink / anime / ice / purple，不带参数为经典金绿。
 * gold = 装饰球+相框，green = 树身方块，red = 点缀球，bg/fog = 背景。
 */
const STYLE_PRESETS = {
    pink:  {
        bg: 0x2b0a1e, fog: 0x2b0a1e, champagneGold: 0xffb7d5, deepGreen: 0x7a1f4d, accentRed: 0xff5c8a, snowTint: 0xffcade, skyGlow: 0xc64b8d,
        aurora: [0xe965b8, 0x9466eb, 0x554297],
        treeGradient: [0xa63c77, 0xdf649f, 0xffb7d5],
    },
    anime: {
        bg: 0x2b4a73, fog: 0x2b4a73, champagneGold: 0xffe066, deepGreen: 0x2fbf71, accentRed: 0xff6b81, snowTint: 0xb9dcff, skyGlow: 0x80bcea,
        aurora: [0x4dbfdb, 0x6396ff, 0x577bcf],
        treeGradient: [0x258b75, 0x43ab84, 0xf4db82],
    },
    purple: {
        bg: 0x10081f, fog: 0x10081f, champagneGold: 0xc593ff, deepGreen: 0xa878ff, accentRed: 0xff68c7, snowTint: 0xc8b9ff, skyGlow: 0x9461d3,
        aurora: [0xad84e3, 0x7756c6, 0xc1a5df],
        treeGradient: [0x7042a8, 0x9161c8, 0xc393e3], treeHighlights: [0xf3aacb, 0xf6f0e4],
        crown: {
            seed: 71293,
            core: 0x311b42,
            needles: 0x765272,
            warmLight: 0xf5ac8d,
            route: 0xffcdb1,
            photoAnchors: [[-5.2, -0.55, 6.7], [3.18, 4.0, 5.4], [5.55, -6.1, 7.45]],
        },
    },
    ice:   {
        bg: 0x04101f, fog: 0x04101f, champagneGold: 0xdfe9ff, deepGreen: 0x0d3b4c, accentRed: 0x6fd3ff, snowTint: 0xc6eaff, skyGlow: 0x386f9f,
        aurora: [0x87c9ec, 0x9abff9, 0xbedee8],
        treeGradient: [0x387397, 0x82bbde, 0xe8f4ff],
    },
};

(function applyStyle() {
    const name = new URLSearchParams(location.search).get('style');
    if (name && Object.prototype.hasOwnProperty.call(STYLE_PRESETS, name)) {
        Object.assign(CONFIG.colors, STYLE_PRESETS[name]);
        CONFIG.activeStyle = name;
    }
})();

/** 运行时状态，模块之间共享读写。 */
export const STATE = {
    mode: 'TREE',                  // TREE | SCATTER | FOCUS
    focusTarget: null,
    hand: { detected: false, positioned: false, x: 0, y: 0 },
    photoHover: null,
    opening: null,
    rotation: { x: 0, y: 0 },
    userControllingCamera: false,  // 鼠标拖拽期间暂停自转
};

/**
 * 按设备能力挑一档画质，并把结果写回 CONFIG.particles。
 *
 * 判断依据有意保守：手机上跑满 1500 个装饰物 + 2000 粒金尘 + Bloom 会直接掉到
 * 十几帧，宁可少一点也要保证顺滑 —— 卡顿比粒子少更劝退。
 * 想强制某一档可以加 URL 参数：?quality=high|medium|low
 */
export function applyQuality() {
    const forced = new URLSearchParams(location.search).get('quality');
    // 必须用 hasOwnProperty：CONFIG.quality 是普通对象字面量，?quality=toString
    // 之类会顺着原型链取到函数，通过真值判断后解构出一堆 undefined，
    // 最终 setPixelRatio(NaN) 把画布尺寸变成 0，用户看到的是一片空白。
    const valid = forced !== null && Object.prototype.hasOwnProperty.call(CONFIG.quality, forced);
    const tier = valid ? forced : detectTier();

    const { count, dustCount, snowCount } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, dustCount, snowCount });
    CONFIG.activeQuality = tier;

    return tier;
}

function detectTier() {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    return isTouch ? 'medium' : 'high';
}
