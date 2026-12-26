import type { State } from './types';
import { freshState } from './engine';
import { validDate } from './dates';
export function exportBackup(st: State): string { const { pushSecret, pushId, ...settings } = st.settings; void pushSecret; void pushId; return JSON.stringify({ app: 'my-coach', version: 1, saved: new Date().toISOString(), state: { ...st, undo: [], settings: { ...settings, pushOn: false } } }, null, 1); }
const isObj = (x: any): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Checks the shape before anything is replaced. Throws a readable error. */
export function importBackup(text: string): State {
  let j: any; try { j = JSON.parse(text); } catch { throw new Error('This file is not a My Coach backup.'); }
  if (!isObj(j) || j.app !== 'my-coach' || !isObj(j.state)) throw new Error('This file is not a My Coach backup.'); if (j.version !== 1) throw new Error('This backup comes from a newer version of the app.');
  const f = freshState(), s = j.state; const out: any = { ...f };
  for (const k of Object.keys(f) as (keyof State)[]) { const a = (f as any)[k], b = s[k]; if (b === undefined) continue; if (Array.isArray(a) ? !Array.isArray(b) : isObj(a) ? !isObj(b) : a !== null && typeof a !== typeof b) throw new Error('This backup is damaged and was not loaded.'); out[k] = b; }
  out.settings = { ...f.settings, ...s.settings, pushOn: false, pushId: '', pushSecret: '' }; out.settings.reminders = { ...f.settings.reminders, ...(s.settings?.reminders ?? {}) }; out.v = 1;
  if (![...out.sessions, ...out.activities].every((x: any) => isObj(x) && validDate(x.date) && typeof x.id === 'string' && isFinite(x.minutes))) throw new Error('This backup is damaged and was not loaded.');
  return out;
}
