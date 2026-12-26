// Draws the original app icon: a figure hanging from a bar, seen as an "M".
import sharp from 'sharp'; import { writeFileSync } from 'node:fs';
const mark = (s = 1) => `<g transform="translate(256 256) scale(${s}) translate(-256 -256)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M88 128H424" stroke="#f0ede3" stroke-width="34"/><path d="M152 128L196 268L256 336L316 268L360 128" stroke="#dfc28a" stroke-width="50"/><path d="M256 336V420" stroke="#dfc28a" stroke-width="62"/><circle cx="256" cy="212" r="42" fill="#f0ede3"/></g>`;
const svg = (r, s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${r}" fill="#14342c"/>${mark(s)}</svg>`; const o = 'public/icons/';
writeFileSync(o + 'icon.svg', svg(112, 1)); const p = (s, n, f) => sharp(Buffer.from(s), { density: 200 }).resize(n, n).png({ compressionLevel: 9 }).toFile(o + f);
await p(svg(0, 0.92), 180, 'apple-touch-icon.png'); await p(svg(112, 1), 192, 'icon-192.png'); await p(svg(112, 1), 512, 'icon-512.png'); await p(svg(0, 0.76), 512, 'maskable-512.png');
await p(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${mark(1.1).replace(/#dfc28a/g, '#fff')}</svg>`, 96, 'badge.png');
