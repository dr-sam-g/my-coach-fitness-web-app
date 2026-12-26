import { get } from './store';
let ctx: AudioContext | null = null;
/** Must run inside a tap: iPhones only allow sound after one. */
export function unlock() {
  const s = get().settings; try { if ((navigator as any).audioSession) (navigator as any).audioSession.type = 'transient'; } catch { /* older phones */ }
  if (s.sound) { try { ctx ??= new AudioContext(); void ctx.resume(); const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(); } catch { ctx = null; } }
  if (s.voice && 'speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
}
export function beep(f = 660, ms = 120, vol = 0.35) { if (!get().settings.sound || !ctx) return; if (ctx.state !== 'running') void ctx.resume(); const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + ms / 1000 + 0.02); }
export const goBeep = () => beep(990, 420, 0.4);
export function say(text: string) { if (!get().settings.voice || !('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-GB'; u.rate = 1.02; const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith('en') && x.localService); if (v) u.voice = v; speechSynthesis.speak(u); }
export const hush = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };

let lock: any = null; let want = false; let on = false; const subs = new Set<(v: boolean) => void>(); const tell = (v: boolean) => { on = v; subs.forEach((f) => f(v)); };
async function take() { if (!want || lock || document.visibilityState !== 'visible') return; try { const l = await (navigator as any).wakeLock.request('screen'); if (!want) { void l.release(); return; } lock = l; tell(true); l.addEventListener('release', () => { lock = null; tell(false); }); } catch { tell(false); } }
document.addEventListener('visibilitychange', () => void take());
/** Keeps the screen on while something is running. The callback gets the honest status. */
export function awake(cb: (v: boolean) => void) { want = true; subs.add(cb); cb(on); void take(); return () => { subs.delete(cb); if (!subs.size) { want = false; void lock?.release(); lock = null; } }; }
