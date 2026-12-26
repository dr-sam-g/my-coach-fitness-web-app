import { ranked, type Load, type Muscle } from '../core/muscles';

const both = (f: (s: 1 | -1) => string) => f(1) + f(-1);
const oval = (x: number, y: number, a: number, b: number, tilt = 0) => both((s) => `<ellipse cx="${s * x}" cy="${y}" rx="${a}" ry="${b}" transform="rotate(${s * tilt} ${s * x} ${y})"/>`);
const flip = (d: string) => `<path d="${d}"/><path d="${d}" transform="scale(-1 1)"/>`;
const BASE = `<circle cx="0" cy="15" r="11.500"/><path d="M-5 24H5V38H-5Z"/><path d="M-25 41Q0 33 25 41L20 82L18 107H-18L-20 82Z"/>${both((s) => `<path d="M${s * 28} 47L${s * 36} 78" class="b1"/><path d="M${s * 36} 78L${s * 41} 108" class="b2"/><path d="M${s * 10} 108L${s * 12} 150" class="b3"/><path d="M${s * 12} 150L${s * 12} 195" class="b4"/><circle cx="${s * 42}" cy="113" r="5"/><path d="M${s * 12} 199L${s * 17} 201" class="b5"/>`)}`;
const ARMS = { shoulders: oval(28, 47, 8, 8.5, -20), forearms: oval(39, 93, 4.6, 11, -10) };
const FRONT: Partial<Record<Muscle, string>> = { ...ARMS, chest: flip('M1.500 45Q12 40 20 47Q21 59 12 62Q5 63 1.500 59Z'), biceps: oval(32.5, 65, 5, 10, -14), abdominals: [66, 76, 86].map((y) => both((s) => `<rect x="${s > 0 ? 1 : -9}" y="${y}" width="8" height="8" rx="2.500"/>`)).join('') + flip('M1 96H8L6 104H1Z'), quadriceps: oval(11.5, 130, 7.5, 18, -2) };
const BACK: Partial<Record<Muscle, string>> = { ...ARMS, 'middle back': '<path d="M0 36L14 43L7 66L0 73L-7 66L-14 43Z"/>', lats: flip('M9 65L21 53L18.500 80L6 90L3 76Z'), triceps: oval(32.5, 65, 5, 10, -14), 'lower back': '<rect x="-5.500" y="86" width="11" height="14" rx="4"/>', glutes: oval(9, 111, 8.5, 8.5), hamstrings: oval(11.5, 138, 7, 15, -2), calves: oval(12, 170, 6, 12) };
export const name = (m: string) => m.charAt(0).toUpperCase() + m.slice(1);
/** Front and back of the body. Darker means more work; the words next to it carry the same facts. */
export function BodyMap({ load, top }: { load: Load; top?: number }) {
  const max = top ?? Math.max(1, ...Object.values(load)); const part = (set: Partial<Record<Muscle, string>>) => Object.entries(set).map(([m, d]) => { const v = load[m as Muscle] ?? 0; return `<g class="m${v <= 0 ? 0 : v / max > 0.66 ? 3 : v / max > 0.33 ? 2 : 1}">${d}</g>`; }).join('');
  const l = ranked(load).map(([m]) => m); const html = `<g transform="translate(50 2)"><g class="base">${BASE}</g>${part(FRONT)}</g><g transform="translate(156 2)"><g class="base">${BASE}</g>${part(BACK)}</g>`;
  return <svg class="body" viewBox="0 0 206 208" role="img" aria-label={l.length ? `Body map, front and back. Works ${l.join(', ')}` : 'Body map, nothing trained yet'} dangerouslySetInnerHTML={{ __html: html }} />;
}
/** Map plus the plain list, most worked first. */
export function Works({ load, sets }: { load: Load; sets?: boolean }) {
  const l = ranked(load); if (!l.length) return null;
  return <div class="works"><BodyMap load={load} /><ul>{l.slice(0, 5).map(([m, v]) => <li><b>{name(m)}</b>{sets && <small>{Math.round(v)} {Math.round(v) === 1 ? 'set' : 'sets'}</small>}</li>)}{l.length > 5 && <li><small>and {l.length - 5} more</small></li>}</ul></div>;
}
