import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
/** Writes sw.js with the exact list of files that must work offline. */
function offline(): Plugin {
  return { name: 'offline', apply: 'build', closeBundle() {
    const d = 'dist'; const walk = (p: string): string[] => readdirSync(p, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'ex' ? [] : walk(join(p, e.name))) : [relative(d, join(p, e.name)).replace(/\\/g, '/')]));
    const ids = [...new Set([...readFileSync('src/data/moves.ts', 'utf8').matchAll(/db: '([^']+)'/g)].map((m) => m[1]))]; const pics = ids.flatMap((i) => [`ex/${i}-0.webp`, `ex/${i}-1.webp`]).filter((f) => existsSync(join(d, f)));
    const files = [...walk(d).filter((f) => f !== 'sw.js' && !f.endsWith('.map')), ...pics].sort(); const src = readFileSync('src/sw.js', 'utf8'); const h = createHash('sha256').update(src); files.forEach((f) => h.update(f).update(readFileSync(join(d, f))));
    writeFileSync(join(d, 'sw.js'), src.replace('__LIST__;', JSON.stringify(files) + ';').replace("'mc-__VER__'", `'mc-${h.digest('hex').slice(0, 12)}'`));
  } };
}
export default defineConfig({ base: './', plugins: [preact(), offline()], build: { target: 'es2022', chunkSizeWarningLimit: 1200 } });
