import type { Activity, Session, Sport, State } from './types';
import { split } from './load';
import { diffDays, uid, zurich, toMin, today } from './dates';

export interface Raw { sport: Sport; epoch: number; minutes: number; km?: number; hr?: number; ascent?: number; track?: [number, number][]; name: string; source: 'fit' | 'tcx' | 'gpx' | 'garmin' }
const SPORTS: [RegExp, Sport][] = [[/multi|triathlon|transition/i, 'brick'], [/run|jog|treadmill/i, 'run'], [/bik|cycl|ride|virtualride/i, 'bike'], [/swim|pool|open.?water/i, 'swim'], [/strength|weight|training|gym|fitness/i, 'gym'], [/yoga|pilates|stretch|mobility/i, 'mobility']];
export const sportOf = (s: string): Sport => SPORTS.find(([r]) => r.test(s))?.[1] ?? 'other';
export function metres(a: [number, number], b: [number, number]) { const R = 6371000, r = Math.PI / 180; const dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); }
export const thin = (t: [number, number][], n = 160) => (t.length <= n ? t : Array.from({ length: n }, (_, i) => t[Math.round((i * (t.length - 1)) / (n - 1))])).map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5] as [number, number]);
const tagAll = (x: string, t: string) => [...x.matchAll(new RegExp(`<(?:\\w+:)?${t}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'g'))].map((m) => m[1]);
const text = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

export function parseGpx(x: string): Raw[] {
  return tagAll(x, 'trk').map((trk) => {
    const pts = [...trk.matchAll(/<(?:\w+:)?trkpt([^>]*)>([\s\S]*?)<\/(?:\w+:)?trkpt>/g)].map((m) => ({ lat: Number(m[1].match(/lat="([^"]+)"/)?.[1]), lon: Number(m[1].match(/lon="([^"]+)"/)?.[1]), t: Date.parse(tagAll(m[2], 'time')[0] ?? ''), ele: Number(tagAll(m[2], 'ele')[0] ?? NaN), hr: Number(tagAll(m[2], 'hr')[0] ?? NaN) })).filter((p) => isFinite(p.lat) && isFinite(p.lon));
    const timed = pts.filter((p) => isFinite(p.t)); if (timed.length < 2) return null; let d = 0, up = 0; for (let i = 1; i < pts.length; i++) { d += metres([pts[i - 1].lat, pts[i - 1].lon], [pts[i].lat, pts[i].lon]); const e = pts[i].ele - pts[i - 1].ele; if (e > 0.2) up += e; }
    const hrs = pts.map((p) => p.hr).filter(isFinite); const type = text(tagAll(trk, 'type')[0] ?? '') + ' ' + text(tagAll(trk, 'name')[0] ?? ''); const mins = (timed[timed.length - 1].t - timed[0].t) / 60000; const kmh = d / 1000 / (mins / 60);
    let sport = sportOf(type); if (sport === 'other') sport = kmh > 16 ? 'bike' : kmh > 6.5 ? 'run' : 'other';
    return { sport, epoch: timed[0].t, minutes: mins, km: d / 1000, hr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : undefined, ascent: Math.round(up) || undefined, track: thin(pts.map((p) => [p.lat, p.lon])), name: text(tagAll(trk, 'name')[0] ?? '') || 'Imported track', source: 'gpx' as const };
  }).filter((r): r is NonNullable<typeof r> => !!r);
}
export function parseTcx(x: string): Raw[] {
  return [...x.matchAll(/<(?:\w+:)?Activity\s+Sport="([^"]*)"[^>]*>([\s\S]*?)<\/(?:\w+:)?Activity>/g)].map((m) => {
    const laps = [...m[2].matchAll(/<(?:\w+:)?Lap\s+StartTime="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?Lap>/g)]; if (!laps.length) return null; let sec = 0, dist = 0, hrS = 0, hrT = 0; const track: [number, number][] = [];
    for (const l of laps) { const head = l[2].split(/<(?:\w+:)?Track[ >]/)[0]; const s = Number(tagAll(head, 'TotalTimeSeconds')[0] ?? 0); sec += s; dist += Number(tagAll(head, 'DistanceMeters')[0] ?? 0); const h = Number(tagAll(tagAll(head, 'AverageHeartRateBpm')[0] ?? '', 'Value')[0] ?? 0); if (h) { hrS += h * s; hrT += s; } for (const p of tagAll(l[2], 'Position')) { const la = Number(tagAll(p, 'LatitudeDegrees')[0]), lo = Number(tagAll(p, 'LongitudeDegrees')[0]); if (isFinite(la) && isFinite(lo)) track.push([la, lo]); } }
    const epoch = Date.parse(laps[0][1]); if (!isFinite(epoch) || sec < 1) return null; const sport = sportOf(m[1] + ' ' + text(tagAll(m[2], 'Notes')[0] ?? ''));
    return { sport, epoch, minutes: sec / 60, km: dist ? dist / 1000 : undefined, hr: hrT ? Math.round(hrS / hrT) : undefined, track: track.length ? thin(track) : undefined, name: 'Garmin ' + m[1].toLowerCase(), source: 'tcx' as const };
  }).filter((r): r is NonNullable<typeof r> => !!r);
}
const FIT_SPORT: Record<number, Sport> = { 1: 'run', 2: 'bike', 3: 'brick', 5: 'swim', 4: 'gym', 10: 'gym', 11: 'other', 17: 'other', 18: 'brick', 62: 'hiit' };
/** Small reader for the FIT binary format: only sessions, sport and position records. */
export function parseFit(buf: ArrayBuffer): Raw[] {
  const v = new DataView(buf); const head = v.getUint8(0); if (buf.byteLength < 14 || String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)) !== '.FIT') throw new Error('This is not a FIT activity file.');
  const end = Math.min(buf.byteLength, head + v.getUint32(4, true)); let o = head; type Def = { g: number; le: boolean; f: { n: number; s: number; t: number }[]; dev: number }; const defs: Record<number, Def> = {}; const sessions: Record<number, number>[] = []; const pts: [number, number][] = []; let subFromSport = -1, hrSum = 0, hrN = 0, lastTs = 0, firstTs = 0;
  const read = (p: number, s: number, t: number, le: boolean): number | null => {
    const b = t & 0x1f; if (p + s > buf.byteLength) return null;
    switch (b) { case 0: case 2: case 13: { const x = v.getUint8(p); return x === 0xff ? null : x; } case 1: { const x = v.getInt8(p); return x === 0x7f ? null : x; } case 3: { if (s < 2) return null; const x = v.getInt16(p, le); return x === 0x7fff ? null : x; } case 4: case 11: { if (s < 2) return null; const x = v.getUint16(p, le); return x === 0xffff ? null : x; } case 5: { if (s < 4) return null; const x = v.getInt32(p, le); return x === 0x7fffffff ? null : x; } case 6: case 12: { if (s < 4) return null; const x = v.getUint32(p, le); return x === 0xffffffff ? null : x; } case 8: return s < 4 ? null : v.getFloat32(p, le); default: return null; }
  };
  while (o < end) {
    const h = v.getUint8(o++); let local: number;
    if (h & 0x80) local = (h >> 5) & 3;
    else if (h & 0x40) { o++; const le = v.getUint8(o++) === 0; const g = v.getUint16(o, le); o += 2; const n = v.getUint8(o++); const f = []; for (let i = 0; i < n; i++) { f.push({ n: v.getUint8(o), s: v.getUint8(o + 1), t: v.getUint8(o + 2) }); o += 3; } let dev = 0; if (h & 0x20) { const k = v.getUint8(o++); for (let i = 0; i < k; i++) { dev += v.getUint8(o + 1); o += 3; } } defs[h & 15] = { g, le, f, dev }; continue; }
    else local = h & 15;
    const d = defs[local]; if (!d) throw new Error('This FIT file looks damaged.'); const row: Record<number, number> = {}; for (const f of d.f) { if (d.g === 18 || d.g === 20 || d.g === 12) { const x = read(o, f.s, f.t, d.le); if (x !== null) row[f.n] = x; } o += f.s; } o += d.dev;
    if (d.g === 18) sessions.push(row); else if (d.g === 12 && row[0] !== undefined) subFromSport = row[0]; else if (d.g === 20) { if (row[253]) { firstTs ||= row[253]; lastTs = row[253]; } if (row[0] !== undefined && row[1] !== undefined) pts.push([(row[0] * 180) / 2 ** 31, (row[1] * 180) / 2 ** 31]); if (row[3]) { hrSum += row[3]; hrN++; } }
  }
  const T0 = 631065600; const out: Raw[] = sessions.filter((s) => s[2] !== undefined || s[253] !== undefined).map((s) => { const sec = (s[8] ?? s[7] ?? 0) / 1000; const start = s[2] ?? s[253] - sec; const sport = FIT_SPORT[s[5] ?? subFromSport] ?? 'other'; return { sport, epoch: (start + T0) * 1000, minutes: sec / 60, km: s[9] ? s[9] / 1e5 : undefined, hr: s[16] ?? (hrN ? Math.round(hrSum / hrN) : undefined), ascent: s[22], track: sessions.length === 1 && pts.length ? thin(pts) : undefined, name: 'Garmin activity', source: 'fit' as const }; }).filter((r) => r.minutes > 0);
  if (!out.length && firstTs && lastTs > firstTs) out.push({ sport: FIT_SPORT[subFromSport] ?? 'other', epoch: (firstTs + T0) * 1000, minutes: (lastTs - firstTs) / 60, track: pts.length ? thin(pts) : undefined, hr: hrN ? Math.round(hrSum / hrN) : undefined, name: 'Garmin activity', source: 'fit' });
  return out;
}
export function parseFile(name: string, buf: ArrayBuffer): Raw[] {
  if (buf.byteLength > 60e6) throw new Error('This file is too large.'); const n = name.toLowerCase(); const b = new Uint8Array(buf);
  if (b.length > 12 && b[8] === 46 && b[9] === 70 && b[10] === 73 && b[11] === 84) return parseFit(buf);
  if (b[0] === 0x50 && b[1] === 0x4b) throw new Error('This is a ZIP file. Open it in the Files app first, then pick the .fit file inside.');
  const t = new TextDecoder().decode(buf); if (n.endsWith('.gpx') || t.includes('<gpx')) return parseGpx(t); if (n.endsWith('.tcx') || t.includes('TrainingCenterDatabase')) return parseTcx(t);
  throw new Error('Please choose a FIT, TCX or GPX file.');
}
export function toActivity(r: Raw, age: number | null): Activity {
  const z = zurich(r.epoch); const max = 208 - 0.7 * (age ?? 35); const f = r.hr ? r.hr / max : 0; const rpe = r.hr ? (f < 0.65 ? 2.5 : f < 0.75 ? 3.5 : f < 0.83 ? 5 : f < 0.9 ? 7 : 8.5) : 4.5; const minutes = Math.max(1, Math.round(r.minutes)); const load = Math.round(minutes * rpe); const [u, l] = split(r.sport, r.sport === 'gym' ? 'full' : 'cardio');
  return { id: uid(), date: z.date, start: z.time, startEpoch: r.epoch, sport: r.sport, name: r.name, minutes, rpe, km: r.km ? Math.round(r.km * 100) / 100 : undefined, hr: r.hr, ascent: r.ascent, load, upper: Math.round(load * u), lower: Math.round(load * l), source: r.source, countsFor: [], track: r.track };
}
/** A watch calls all of these strength or cardio, so the names may differ. */
const INDOOR: Sport[] = ['home', 'gym', 'hiit', 'mobility'];
/** Same workout recorded twice (watch and phone, or the same file again)? */
export function findDuplicate(a: Activity, list: Activity[]): Activity | undefined {
  return list.find((b) => {
    if (b.id === a.id) return false;
    if (a.startEpoch && b.startEpoch) { const gap = Math.abs(a.startEpoch - b.startEpoch) / 60000; if (gap <= 3 && Math.abs(a.minutes - b.minutes) <= Math.max(4, a.minutes * 0.2)) return true; const s = Math.max(a.startEpoch, b.startEpoch), e = Math.min(a.startEpoch + a.minutes * 60000, b.startEpoch + b.minutes * 60000); return (a.sport === b.sport || (INDOOR.includes(a.sport) && INDOOR.includes(b.sport))) && (e - s) / 60000 > Math.min(a.minutes, b.minutes) * 0.6; }
    return a.date === b.date && a.sport === b.sport && Math.abs(a.minutes - b.minutes) <= Math.max(5, a.minutes * 0.2) && (!a.start || !b.start || Math.abs(toMin(a.start) - toMin(b.start)) <= 45);
  });
}
const KIN: Partial<Record<Sport, Sport[]>> = { bike: ['bike', 'brick'], run: ['run'], brick: ['brick', 'race'], swim: ['swim'], gym: ['gym', 'home', 'hiit'], mobility: ['mobility', 'home'], hiit: ['hiit', 'home'] };
/** Best planned session for an activity: same day first, then one day either side. */
export function matchSession(a: Activity, sessions: Session[]): Session | undefined {
  const ok = sessions.filter((s) => ['planned', 'missed'].includes(s.status) && (KIN[a.sport] ?? []).includes(s.sport) && Math.abs(diffDays(s.date, a.date)) <= 1 && a.minutes >= s.minutes * 0.5);
  return ok.sort((x, y) => Math.abs(diffDays(x.date, a.date)) * 100 + Math.abs(x.minutes - a.minutes) - (Math.abs(diffDays(y.date, a.date)) * 100 + Math.abs(y.minutes - a.minutes)))[0];
}
/** Adds an activity, ticks off the matching session and keeps the richer copy of a duplicate. */
export function addActivity(st: State, a: Activity): { state: State; result: 'added' | 'duplicate' | 'matched'; session?: Session } {
  const dup = findDuplicate(a, st.activities);
  if (dup) { const merged = { ...dup, km: dup.km ?? a.km, hr: dup.hr ?? a.hr, ascent: dup.ascent ?? a.ascent, track: dup.track ?? a.track, startEpoch: dup.startEpoch ?? a.startEpoch, extId: dup.extId ?? a.extId }; return { state: { ...st, activities: st.activities.map((x) => (x.id === dup.id ? merged : x)) }, result: 'duplicate' }; }
  const s = a.sessionId ? st.sessions.find((x) => x.id === a.sessionId) : matchSession(a, st.sessions);
  const act = s ? { ...a, sessionId: s.id, countsFor: s.countsFor, focus: a.focus ?? s.focus, hardPull: a.hardPull ?? (s.hardPull && ['gym', 'home'].includes(a.sport)) } : a;
  return { state: { ...st, activities: [...st.activities, act].sort((x, y) => x.date.localeCompare(y.date) || (x.start ?? '').localeCompare(y.start ?? '')), sessions: s ? st.sessions.map((x) => (x.id === s.id ? { ...x, status: 'done' as const, activityId: act.id, date: act.date } : x)) : st.sessions }, result: s ? 'matched' : 'added', session: s };
}
export function removeActivity(st: State, id: string): State { return { ...st, activities: st.activities.filter((a) => a.id !== id), sessions: st.sessions.map((s) => (s.activityId === id ? { ...s, status: s.date >= today() ? ('planned' as const) : ('missed' as const), activityId: undefined } : s)) }; }
