// Usage: node scripts/import-exercises.mjs <path to a free-exercise-db clone>
// Converts photos to small WebP files and writes a slim exercise list.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
const src = process.argv[2]; if (!src) throw new Error('pass the clone path');
const all = JSON.parse(fs.readFileSync(path.join(src, 'dist/exercises.json'), 'utf8'));
const out = 'public/ex'; fs.mkdirSync(out, { recursive: true });
const safe = (s) => /^[\w.,'()&+-]+$/.test(s);
let bytes = 0, skipped = 0; const list = []; const jobs = [];
for (const e of all) {
  if (!safe(e.id)) { skipped++; continue; }
  const imgs = (e.images || []).slice(0, 2);
  let n = 0;
  for (const im of imgs) {
    const f = path.join(src, 'exercises', im);
    if (!path.resolve(f).startsWith(path.resolve(src)) || !fs.existsSync(f)) continue;
    const name = `${out}/${e.id}-${n}.webp`; n++;
    jobs.push(() => sharp(f).resize(420, 300, { fit: 'inside' }).webp({ quality: 52, effort: 5 }).toFile(name).then((i) => { bytes += i.size; }));
  }
  list.push({ id: e.id, n: e.name, l: e.level, c: e.category, q: e.equipment || 'body only', f: e.force || '', m: e.mechanic || '', p: e.primaryMuscles, s: e.secondaryMuscles, i: e.instructions, k: n });
}
const work = async () => { while (jobs.length) await jobs.pop()(); };
await Promise.all([work(), work(), work(), work()]);
list.sort((a, b) => a.n.localeCompare(b.n));
fs.writeFileSync('src/data/exercises.json', JSON.stringify(list));
console.log(list.length, 'exercises', skipped, 'skipped', (bytes / 1e6).toFixed(1), 'MB', list.filter((x) => x.k < 2).length, 'without 2 photos');
