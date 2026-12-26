import type { ISODate, Shift, ShiftKind, ShiftTemplate } from './types';
import { addDays, diffDays, dow, validDate, zurich, MONTHS } from './dates';

export const toShift = (t: ShiftTemplate): Shift => ({ kind: t.kind, start: t.start, end: t.end, name: t.name });
const p2 = (n: number | string) => String(n).padStart(2, '0');
const DAY_WORDS = [['mon', 'monday', 'mo', 'montag'], ['tue', 'tues', 'tuesday', 'di', 'dienstag'], ['wed', 'wednesday', 'mi', 'mittwoch'], ['thu', 'thur', 'thurs', 'thursday', 'do', 'donnerstag'], ['fri', 'friday', 'fr', 'freitag'], ['sat', 'saturday', 'sa', 'samstag'], ['sun', 'sunday', 'so', 'sonntag']];
const MON = MONTHS.map((m) => m.toLowerCase());
/** Guesses the kind of shift from its times. */
export function kindFromTimes(start: string, end: string): ShiftKind { const a = +start.slice(0, 2), b = +end.slice(0, 2); if (a >= 18 || (b <= 10 && a >= 15)) return 'night'; if (a >= 11) return 'late'; return 'day'; }
export function matchTemplate(word: string, ts: ShiftTemplate[]): ShiftTemplate | undefined { const w = word.trim().toLowerCase(); return ts.find((t) => t.name.toLowerCase() === w || t.codes.includes(w)); }
export interface Parsed { shifts: Record<ISODate, Shift>; skipped: string[] }
/** Understands one shift per line ("Mon 12.1. Night", "2026-01-12 07:00-19:30") or a row of codes ("D D N N O"). */
export function parseRoster(text: string, ts: ShiftTemplate[], start: ISODate): Parsed {
  const shifts: Record<ISODate, Shift> = {}; const skipped: string[] = []; const year = +start.slice(0, 4);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean); let cursor = start;
  for (const line of lines) {
    let rest = ' ' + line.replace(/[|\t;]+/g, ' ') + ' '; let date: ISODate | null = null;
    let m = rest.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) { date = `${m[1]}-${p2(m[2])}-${p2(m[3])}`; rest = rest.replace(m[0], ' '); }
    if (!date && (m = rest.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?\.?(?=[\s,:]|$)/))) { let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : year; let d = `${y}-${p2(m[2])}-${p2(m[1])}`; if (!m[3] && validDate(d) && diffDays(start, d) > 180) d = `${++y}-${p2(m[2])}-${p2(m[1])}`; date = d; rest = rest.replace(m[0], ' '); }
    if (!date && (m = rest.toLowerCase().match(/\b(\d{1,2})\.?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?/))) { let y = m[3] ? +m[3] : year; let d = `${y}-${p2(MON.indexOf(m[2]) + 1)}-${p2(m[1])}`; if (!m[3] && validDate(d) && diffDays(start, d) > 180) d = `${++y}${d.slice(4)}`; date = d; const at = rest.toLowerCase().indexOf(m[0]); rest = rest.slice(0, at) + ' ' + rest.slice(at + m[0].length); }
    if (date && !validDate(date)) { skipped.push(line); continue; }
    const words = rest.trim().split(/[\s,]+/).filter(Boolean); const wd = words.length ? DAY_WORDS.findIndex((l) => l.includes(words[0].toLowerCase().replace(/[.:]$/, ''))) : -1;
    // a row of codes such as "D D N N O O"
    const times = rest.match(/(\d{1,2})[:.h]?(\d{2})?\s*(?:-|–|to|bis)\s*(\d{1,2})[:.h]?(\d{2})?(?!\d)/);
    if (!date && !times && words.length > 1 && words.every((w) => matchTemplate(w, ts))) { for (const w of words) { shifts[cursor] = toShift(matchTemplate(w, ts)!); cursor = addDays(cursor, 1); } continue; }
    if (wd >= 0) { words.shift(); if (!date) { let n = (wd - dow(cursor) + 7) % 7; if (shifts[addDays(cursor, n)]) n += 7; date = addDays(cursor, n); } }
    if (!date) { if (lines.length > 0 && (times || words.some((w) => matchTemplate(w, ts)))) date = cursor; else { skipped.push(line); continue; } }
    let tpl = matchTemplate(words.join(' '), ts); if (!tpl) for (const w of words) { tpl = matchTemplate(w.replace(/[()]/g, ''), ts); if (tpl) break; }
    if (times && +times[1] < 25 && +times[3] < 25) { const a = `${p2(+times[1] % 24)}:${times[2] ?? '00'}`, b = `${p2(+times[3] % 24)}:${times[4] ?? '00'}`; shifts[date] = { kind: tpl && tpl.kind !== 'off' ? tpl.kind : kindFromTimes(a, b), start: a, end: b, name: tpl?.name ?? 'Shift' }; }
    else if (tpl) shifts[date] = toShift(tpl); else { skipped.push(line); continue; }
    cursor = addDays(date, 1);
  }
  return { shifts, skipped };
}
export function copyWeek(all: Record<ISODate, Shift>, from: ISODate, to: ISODate): Record<ISODate, Shift> { const n = { ...all }; for (let i = 0; i < 7; i++) { const s = all[addDays(from, i)]; if (s) n[addDays(to, i)] = { ...s }; else delete n[addDays(to, i)]; } return n; }

// ---- calendar files
interface VEvent { date: ISODate; start: string | null; end: string | null; endDate: ISODate; title: string }
const unfold = (t: string) => t.replace(/\r?\n[ \t]/g, '');
function when(line: string): { date: ISODate; time: string | null } | null {
  const m = line.match(/:(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?\s*$/); if (!m) return null; const date = `${m[1]}-${m[2]}-${m[3]}`; if (!validDate(date)) return null; if (!m[4]) return { date, time: null };
  if (m[7]) { const z = zurich(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])); return { date: z.date, time: z.time }; }
  return { date, time: `${m[4]}:${m[5]}` };
}
export function parseIcs(text: string, from: ISODate, to: ISODate): VEvent[] {
  const out: VEvent[] = [];
  for (const block of unfold(text).split('BEGIN:VEVENT').slice(1)) {
    const body = block.split('END:VEVENT')[0].split(/\r?\n/); const get = (k: string) => body.find((l) => l.startsWith(k + ':') || l.startsWith(k + ';'));
    if (/^STATUS:CANCELLED/m.test(body.join('\n'))) continue;
    const s = get('DTSTART') && when(get('DTSTART')!); if (!s) continue; let e = get('DTEND') ? when(get('DTEND')!) : null;
    if (!e) { const d = get('DURATION')?.match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/); const mins = d ? (+(d[1] ?? 0) * 1440 + +(d[2] ?? 0) * 60 + +(d[3] ?? 0)) : 0; if (s.time) { const t = +s.time.slice(0, 2) * 60 + +s.time.slice(3) + (mins || 480); e = { date: addDays(s.date, Math.floor(t / 1440)), time: `${p2(Math.floor((t % 1440) / 60))}:${p2(t % 60)}` }; } else e = { date: addDays(s.date, 1), time: null }; }
    const title = (get('SUMMARY') ?? ':Shift').replace(/^SUMMARY[^:]*:/, '').replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim().slice(0, 60); const len = diffDays(e.date, s.date);
    const push = (d: ISODate) => { if (d >= from && d <= to && !skip.has(d)) out.push({ date: d, start: s.time, end: e!.time, endDate: addDays(d, len), title }); };
    const skip = new Set(body.filter((l) => l.startsWith('EXDATE')).flatMap((l) => l.slice(l.indexOf(':') + 1).split(',').map((x) => when(':' + x)?.date ?? '')));
    const rr = get('RRULE'); if (!rr) { if (!s.time) for (let i = 0; i < Math.max(1, len); i++) push(addDays(s.date, i)); else push(s.date); continue; }
    const r = Object.fromEntries(rr.slice(rr.indexOf(':') + 1).split(';').map((x) => x.split('='))); const iv = Math.max(1, +(r.INTERVAL ?? 1)); const until = r.UNTIL ? when(':' + r.UNTIL)?.date ?? to : to; let left = r.COUNT ? +r.COUNT : 5000; const by = r.BYDAY ? r.BYDAY.split(',').map((x: string) => ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(x.slice(-2))) : [dow(s.date)];
    if (r.FREQ !== 'DAILY' && r.FREQ !== 'WEEKLY') { push(s.date); continue; }
    const w0 = addDays(s.date, -dow(s.date)); for (let d = s.date; d <= until && d <= to && left > 0; d = addDays(d, 1)) { const n = diffDays(d, s.date); const hit = r.FREQ === 'DAILY' ? n % iv === 0 : by.includes(dow(d)) && Math.floor(diffDays(d, w0) / 7) % iv === 0; if (hit) { left--; push(d); } }
  }
  return out;
}
export function eventsToShifts(ev: VEvent[], ts: ShiftTemplate[]): { date: ISODate; shift: Shift; title: string }[] {
  return ev.map((e) => {
    const words = [e.title, ...e.title.split(/[\s:,()/-]+/)]; let t: ShiftTemplate | undefined; for (const w of words) { t = matchTemplate(w, ts); if (t) break; }
    if (e.start && e.end) return { date: e.date, title: e.title, shift: { kind: t && t.kind !== 'off' ? t.kind : kindFromTimes(e.start, e.end), start: e.start, end: e.end, name: t?.name ?? e.title } };
    return { date: e.date, title: e.title, shift: t ? toShift(t) : { kind: 'off' as const, start: '00:00', end: '00:00', name: e.title } };
  });
}
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (l: string) => { const out: string[] = []; let b = new TextEncoder().encode(l); if (b.length <= 74) return l; let cur = ''; let n = 0; for (const ch of l) { const s = new TextEncoder().encode(ch).length; if (n + s > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += s; } out.push(cur); return out.join('\r\n'); };
export function exportIcs(list: { id: string; date: ISODate; start: string | null; minutes: number; title: string }[], stamp: string): string {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My Coach//Training plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:My Coach', 'BEGIN:VTIMEZONE', 'TZID:Europe/Zurich', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];
  for (const s of list) {
    const d = s.date.replace(/-/g, ''); L.push('BEGIN:VEVENT', `UID:${s.id.replace(/[^\w-]/g, '-')}@my-coach.app`, `DTSTAMP:${stamp}`);
    if (s.start) { const e = +s.start.slice(0, 2) * 60 + +s.start.slice(3) + s.minutes; const ed = addDays(s.date, Math.floor(e / 1440)).replace(/-/g, ''); L.push(`DTSTART;TZID=Europe/Zurich:${d}T${s.start.replace(':', '')}00`, `DTEND;TZID=Europe/Zurich:${ed}T${p2(Math.floor((e % 1440) / 60))}${p2(e % 60)}00`); }
    else L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(s.date, 1).replace(/-/g, '')}`);
    L.push(`SUMMARY:${esc(s.title)}`, `DESCRIPTION:${s.minutes} minutes\\, planned by My Coach`, 'END:VEVENT');
  }
  L.push('END:VCALENDAR'); return L.map(fold).join('\r\n') + '\r\n';
}
