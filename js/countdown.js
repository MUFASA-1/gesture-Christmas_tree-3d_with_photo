const SECOND = 1000;
const DAY = 86400;

export function christmasDate(value, now) {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
    if (parts) {
        const [year, month, day] = parts.slice(1).map(Number);
        const date = new Date(0);
        date.setFullYear(year, month - 1, day);
        date.setHours(0, 0, 0, 0);
        if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) return date;
    }
    return new Date(now.getFullYear(), 11, 25);
}

export function christmasText(now, target) {
    const seconds = Math.ceil((target - now) / SECOND);
    if (seconds <= 0) return '圣诞快乐';
    const days = Math.floor(seconds / DAY);
    const hours = Math.floor(seconds / 3600) % 24;
    const minutes = Math.floor(seconds / 60) % 60;
    const time = [hours, minutes, seconds % 60].map(number => String(number).padStart(2, '0')).join(':');
    return `距离圣诞还有 ${days}天 ${time}`;
}

export function initCountdown() {
    const badge = document.getElementById('christmas-countdown');
    const value = new URLSearchParams(location.search).get('target');
    const target = christmasDate(value, new Date());
    badge.hidden = false;

    function tick() {
        const now = new Date();
        badge.textContent = christmasText(now, target);
        if (now < target) setTimeout(tick, SECOND - now.getTime() % SECOND);
    }
    tick();
}
