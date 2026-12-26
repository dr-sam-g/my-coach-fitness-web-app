// Renders contact sheets of every animation for review: npx vite-node or esbuild, then node
import sharp from 'sharp'; import { ANIMS } from '../src/anim/moves'; import { draw, CSS, reach } from '../src/anim/figure';
const vars = 'svg{--fg-skin:#c98a62;--fg-shirt:#1f3bff;--fg-short:#1b2440;--fg-shoe:#ffc400;--fg-hair:#2a1d18;--fg-skin2:#a06a49;--fg-shirt2:#1629b8;--fg-short2:#10172c;--fg-shoe2:#c79800;--fg-line:#9aa4b8;--fg-bar:#5b6475}';
const flat = (s: string) => s; const out = process.argv[2]; const only = process.argv[3]?.split(',');
const list = ANIMS.filter((a) => !only || only.includes(a.id)); const W = 150, H = 150, N = 7, per = 9; const css = vars + CSS;
for (let s = 0; s * per < list.length; s++) {
  const rows = list.slice(s * per, s * per + per); let body = '';
  rows.forEach((a, r) => { reach.max = 0; for (let i = 0; i <= 60; i++) draw(a, i / 60); if (reach.max > 1.03) console.log('over-reach', a.id, reach.max.toFixed(3)); for (let i = 0; i < N; i++) { const u = [0, 0.12, 0.25, 0.4, 0.5, 0.7, 0.88][i]; body += `<svg x="${i * W}" y="${r * H}" width="${W}" height="${H}" viewBox="${a.vb.join(' ')}">${draw(a, u)}</svg>`; } body += `<text x="4" y="${r * H + 14}" font-size="13" font-family="sans-serif">${a.id}</text>`; });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * N}" height="${H * rows.length}"><style>${css.replace(/var\((--[\w-]+)\)/g, (_, v) => vars.match(new RegExp(v + ':(#\\w+)'))![1])}</style><rect width="100%" height="100%" fill="#eef1f6"/>${flat(body)}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${out}/sheet${s}.png`);
}
console.log(ANIMS.length, 'animations');
