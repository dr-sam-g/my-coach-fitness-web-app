/** A small original 2D figure. Limb lengths are fixed; elbows and knees are solved so contact points never slide. */
export type P = [number, number];
export interface Pose {
  hip: P; torso: number; curve?: number; head?: number;
  /** wrist and ankle targets, or explicit angles for free limbs (degrees, 90 = up, 0 = right) */
  hl?: P; hr?: P; al?: P; ar?: P; fl?: P; fr?: P; ll?: P; lr?: P;
  bhl?: number; bhr?: number; bfl?: number; bfr?: number; tl?: number; tr?: number; sh?: number; /** shoulder blades: arm roots slide along the spine, + = shrugged up */ dep?: number;
}
export interface Anim { id: string; name: string; view: 'side' | 'front'; dur: number; keys: [number, Pose][]; bar?: number | P; wall?: number; floor?: boolean; vb: [number, number, number, number]; still?: number; above?: boolean }
export const L = { torso: 52, ua: 27, fa: 27, th: 44, sh: 42, head: 19, r: 11, foot: 13, sw: 17, hw: 8 };
const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (d: number, n: number): P => [Math.cos(rad(d)) * n, -Math.sin(rad(d)) * n];
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
export const reach = { max: 0 };
function ik(a: P, b: P, l1: number, l2: number, bend: number): [P, P] {
  let dx = b[0] - a[0], dy = b[1] - a[1]; let d = Math.hypot(dx, dy) || 0.001; reach.max = Math.max(reach.max, d / (l1 + l2)); const m = l1 + l2 - 0.01; let end = b;
  if (d > m) { end = [a[0] + (dx / d) * m, a[1] + (dy / d) * m]; dx = end[0] - a[0]; dy = end[1] - a[1]; d = m; }
  d = Math.max(d, Math.abs(l1 - l2) + 0.5); const x = (d * d + l1 * l1 - l2 * l2) / (2 * d); const h = Math.sqrt(Math.max(0, l1 * l1 - x * x)) * bend; const ux = dx / d, uy = dy / d;
  return [[a[0] + ux * x + uy * h, a[1] + uy * x - ux * h], end];
}
export interface Joints { hip: P; sho: P; head: P; ctrl: P; arms: [P, P, P][]; legs: [P, P, P, P][]; front: number; torso: number }
export function solve(p: Pose, view: 'side' | 'front'): Joints {
  const sho = add(p.hip, dir(p.torso, L.torso)); const n = dir(p.torso - 90, 1); const mid: P = [(p.hip[0] + sho[0]) / 2 + n[0] * (p.curve ?? 0), (p.hip[1] + sho[1]) / 2 + n[1] * (p.curve ?? 0)];
  // the neck follows the end of the spine curve
  const neck = Math.atan2(-(sho[1] - mid[1]), sho[0] - mid[0]) * 180 / Math.PI; const head = add(sho, dir((p.curve ? (neck + p.torso) / 2 : p.torso) + (p.head ?? 0), L.head - (p.sh ?? 0)));
  const f = view === 'front' ? 1 : 0; const perp = dir(p.torso - 90, 1);
  const dp = dir(p.torso, p.dep ?? 0); const sL: P = add(add(sho, dp), [-perp[0] * L.sw * f, -perp[1] * L.sw * f]), sR: P = add(add(sho, dp), [perp[0] * L.sw * f, perp[1] * L.sw * f]); const hL: P = add(p.hip, [-perp[0] * L.hw * f, -perp[1] * L.hw * f]), hR: P = add(p.hip, [perp[0] * L.hw * f, perp[1] * L.hw * f]);
  const arm = (s: P, t: P | undefined, a: P | undefined, b: number): [P, P, P] => { if (t) { const [e, w] = ik(s, t, L.ua, L.fa, b); return [s, e, w]; } const q = a ?? [-90, -90]; const e = add(s, dir(q[0], L.ua)); return [s, e, add(e, dir(q[1], L.fa))]; };
  const leg = (s: P, t: P | undefined, a: P | undefined, b: number, toe: number): [P, P, P, P] => { let k: P, an: P; if (t) [k, an] = ik(s, t, L.th, L.sh, b); else { const q = a ?? [-90, -90]; k = add(s, dir(q[0], L.th)); an = add(k, dir(q[1], L.sh)); } return [s, k, an, add(an, dir(toe, f ? 8 : L.foot))]; };
  return { hip: p.hip, sho, head, ctrl: mid, torso: p.torso, front: f, arms: [arm(sL, p.hl, p.al, p.bhl ?? (f ? 1 : -1)), arm(sR, p.hr, p.ar, p.bhr ?? -1)], legs: [leg(hL, p.fl, p.ll, p.bfl ?? (f ? -1 : 1), p.tl ?? (f ? -110 : 0)), leg(hR, p.fr, p.lr, p.bfr ?? 1, p.tr ?? (f ? -70 : 0))] };
}
const mix = (a: any, b: any, t: number): any => (Array.isArray(a) ? a.map((x, i) => x + ((b?.[i] ?? x) - x) * t) : typeof a === 'number' ? a + ((b ?? a) - a) * t : b ?? a);
export function poseAt(a: Anim, u: number): Pose {
  const t = ((u % 1) + 1) % 1; const k = a.keys; let i = 0; while (i < k.length - 1 && k[i + 1][0] <= t) i++;
  const A = k[i], B = k[i + 1] ?? [1, k[0][1]]; const s = Math.min(1, Math.max(0, (t - A[0]) / Math.max(1e-6, B[0] - A[0]))); const e = s * s * (3 - 2 * s); const out: any = {};
  for (const key of new Set([...Object.keys(A[1]), ...Object.keys(B[1])])) { const x = (A[1] as any)[key], y = (B[1] as any)[key]; out[key] = x === undefined ? mix(defaults[key] ?? y, y, e) : y === undefined ? mix(x, defaults[key] ?? x, e) : mix(x, y, e); }
  return out;
}
const defaults: Record<string, number> = { curve: 0, head: 0, sh: 0, dep: 0 };
const n1 = (x: number) => Math.round(x * 10) / 10; const pt = (p: P) => `${n1(p[0])} ${n1(p[1])}`;
const seg = (a: P, b: P, w: number, c: string) => `<path d="M${pt(a)}L${pt(b)}" stroke-width="${w}" class="${c}"/>`;
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** SVG markup for one frame. Colours come from CSS classes so both themes work. */
export function draw(a: Anim, u: number): string {
  const j = solve(poseAt(a, u), a.view); const o: string[] = []; const F = 236;
  if (a.floor !== false) o.push(`<path d="M${a.vb[0] + 6} ${F + 3}H${a.vb[0] + a.vb[2] - 6}" class="fg-line"/>`);
  if (a.wall !== undefined) o.push(`<path d="M${a.wall} ${a.vb[1] + 6}V${F + 3}" class="fg-line"/>`);
  const armBack = a.view === 'front' ? [] : [0], legBack = a.view === 'front' ? [] : [0];
  const arm = (i: number, far: boolean) => { const [s, e, w] = j.arms[i]; const c = far ? '2' : ''; return seg(s, e, 11, 'fg-skin' + c) + seg(e, w, 9, 'fg-skin' + c) + seg(s, lerp(s, e, 0.45), 13.5, 'fg-shirt' + c) + `<circle cx="${n1(w[0])}" cy="${n1(w[1])}" r="5.2" class="fg-skinf${c}"/>`; };
  const leg = (i: number, far: boolean) => { const [h, k, n, t] = j.legs[i]; const c = far ? '2' : ''; return seg(n, t, 8.5, 'fg-shoe' + c) + seg(h, k, 15, 'fg-skin' + c) + seg(k, n, 11, 'fg-skin' + c) + seg(h, lerp(h, k, 0.62), 17, 'fg-short' + c); };
  const bar = Array.isArray(a.bar) ? `<circle cx="${a.bar[0]}" cy="${a.bar[1]}" r="6.5" class="fg-bar"/>` : a.bar !== undefined ? `<path d="M${a.vb[0] + 22} ${a.bar}H${a.vb[0] + a.vb[2] - 22}" class="fg-barl"/>` : '';
  armBack.forEach((i) => o.push(arm(i, true))); legBack.forEach((i) => o.push(leg(i, true)));
  const nk = lerp(j.sho, j.head, 0.55);
  if (j.front) { const sl = j.arms[0][0], sr = j.arms[1][0], hl = j.legs[0][0], hr = j.legs[1][0]; o.push(leg(0, false), leg(1, false), seg(j.sho, nk, 9, 'fg-skin'), `<path d="M${pt(sl)}L${pt(sr)}L${pt(hr)}L${pt(hl)}Z" class="fg-torso"/>`); }
  else o.push(seg(j.sho, nk, 9, 'fg-skin'), `<path d="M${pt(j.hip)}Q${pt(j.ctrl)} ${pt(j.sho)}" stroke-width="23" class="fg-shirt"/>`, leg(1, false));
  const up = Math.atan2(j.head[1] - j.sho[1], j.head[0] - j.sho[0]); const deg = (up * 180) / Math.PI + 90; const [hx, hy] = j.head;
  const face = a.above ? `<circle cx="${n1(hx)}" cy="${n1(hy)}" r="11.6" class="fg-hair"/>` : j.front ? `<path d="M${n1(hx - 11.4)} ${n1(hy)}A11.4 11.4 0 0 1 ${n1(hx + 11.4)} ${n1(hy)}L${n1(hx + 9)} ${n1(hy - 3)}H${n1(hx - 9)}Z" class="fg-hair"/>` : `<path d="M${n1(hx + 6)} ${n1(hy - 9.8)}A11.6 11.6 0 1 0 ${n1(hx - 5)} ${n1(hy + 10.4)}L${n1(hx - 2)} ${n1(hy - 1)}Z" class="fg-hair"/><circle cx="${n1(hx + 10.6)}" cy="${n1(hy + 1.5)}" r="2.6" class="fg-skinf"/>`;
  o.push(`<g transform="rotate(${n1(deg)} ${n1(hx)} ${n1(hy)})"><circle cx="${n1(hx)}" cy="${n1(hy)}" r="${L.r}" class="fg-skinf"/>${face}</g>`);
  if (a.view === 'front') o.push(bar, arm(0, false), arm(1, false)); else o.push(arm(1, false), bar);
  return o.join('');
}
const base = '.fg-skin,.fg-shirt,.fg-short,.fg-shoe,.fg-skin2,.fg-shirt2,.fg-short2,.fg-shoe2,.fg-line,.fg-barl{fill:none;stroke-linecap:round;stroke-linejoin:round}.fg-torso{fill:var(--fg-shirt);stroke:var(--fg-shirt);stroke-width:13;stroke-linejoin:round}.fg-hair{fill:var(--fg-hair)}.fg-line{stroke:var(--fg-line);stroke-width:3}.fg-bar{fill:var(--fg-bar)}.fg-barl{stroke:var(--fg-bar);stroke-width:8}';
export const CSS = base + ['skin', 'shirt', 'short', 'shoe'].map((k) => `.fg-${k}{stroke:var(--fg-${k})}.fg-${k}2{stroke:var(--fg-${k}2)}`).join('') + '.fg-skinf{fill:var(--fg-skin)}.fg-skinf2{fill:var(--fg-skin2)}';
