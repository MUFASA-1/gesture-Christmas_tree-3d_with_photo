const params = new URLSearchParams(location.search);
const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

function readLine(key, limit) {
    const value = (params.get(key) ?? '').replace(/\s+/g, ' ').trim();
    const characters = segmenter
        ? Array.from(segmenter.segment(value), ({ segment }) => segment)
        : Array.from(value);
    return characters.slice(0, limit).join('');
}

const name = readLine('to', 12);
export const greeting = {
    to: name ? `To ${name}` : '',
    message: readLine('msg', 30),
};
