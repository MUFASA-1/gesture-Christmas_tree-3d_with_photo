const audio = document.getElementById('bgm');
const toggle = document.getElementById('music-btn');
const next = document.getElementById('music-next');
const credit = document.getElementById('music-credit');
const storageKey = 'grand-luxury-tree:music-track';
let tracks = [{ number: 1, credit: credit.textContent }];
let index = 0;
let interacted = false;
let wantsMusic = false;

function selectTrack() {
    const track = tracks[index];
    audio.src = `assets/music-${track.number}.mp3`;
    credit.textContent = track.credit;
}

async function loadPlaylist() {
    try {
        const response = await fetch('assets/music.json');
        if (!response.ok) return;
        const entries = await response.json();
        if (!Array.isArray(entries)) return;
        const configured = entries.flatMap((entry, offset) =>
            typeof entry?.credit === 'string' ? [{ number: offset + 1, credit: entry.credit }] : []
        );
        if (configured[0]?.number !== 1) return;
        tracks = configured;
        next.disabled = tracks.length < 2;

        if (!interacted) {
            const saved = Number(localStorage.getItem(storageKey));
            index = Math.max(0, tracks.findIndex((track) => track.number === saved));
            if (index !== 0) selectTrack();
        }
    } catch {
        // The first track also works if the playlist or storage is unavailable.
    }
}

function updateToggle() {
    toggle.textContent = audio.paused ? '🔇' : '🔊';
    toggle.setAttribute('aria-pressed', String(!audio.paused));
}

function play() {
    audio.play().catch(() => {});
}

function startOnce(event) {
    if (interacted || toggle.contains(event.target) || next.contains(event.target)) return;
    interacted = true;
    wantsMusic = true;
    play();
}

document.addEventListener('pointerdown', startOnce);
document.addEventListener('keydown', startOnce);
audio.addEventListener('play', updateToggle);
audio.addEventListener('pause', updateToggle);
audio.addEventListener('emptied', updateToggle);
audio.addEventListener('error', updateToggle);

toggle.addEventListener('click', () => {
    interacted = true;
    wantsMusic = audio.paused;
    if (wantsMusic) play();
    else audio.pause();
});

next.addEventListener('click', () => {
    interacted = true;
    index = (index + 1) % tracks.length;
    selectTrack();
    try {
        localStorage.setItem(storageKey, String(tracks[index].number));
    } catch {
        // Switching still works when storage is unavailable.
    }
    if (wantsMusic) play();
});

loadPlaylist();
