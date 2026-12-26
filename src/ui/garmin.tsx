import { useState } from 'preact/hooks';
import { nowMs, relDay, today, zurich } from '../core/dates';
import type { Scope } from '../core/garmin';
import { Btn, Card, Field, Note, Row, Seg, Sheet, Toggle, Top } from './kit';
import { go, toast, useStore } from './store';
import { AHEAD, connect, disconnect, getLink, isBusy, setLink, syncNow, useLink } from './garmin-sync';

export const garminLine = () => { const l = getLink(); return !l ? 'Send your plan, get your activities' : l.err ? 'Needs attention' : l.at ? `Connected, updated ${when(l.at)}` : 'Connected'; };
const when = (ms: number) => { const z = zurich(ms); return z.date === today() ? (nowMs() - ms < 90000 ? 'just now' : `at ${z.time}`) : relDay(z.date).toLowerCase(); };
/** Last night, from the watch. Nothing is shown when there is no data for today. */
export function Night() {
  const l = useLink(); const w = l?.well.find((x) => x.date === today()); if (!l?.body || !w) return null;
  return <div class="stats night" role="group" aria-label="From your watch">{w.sleep ? <div class="stat"><b>{Math.floor(w.sleep / 60)}:{String(w.sleep % 60).padStart(2, '0')}</b><small>hours of sleep</small></div> : null}{w.rhr ? <div class="stat"><b>{w.rhr}</b><small>resting pulse</small></div> : null}{w.hrv ? <div class="stat"><b>{Math.round(w.hrv)}</b><small>heart rate variability, ms</small></div> : null}</div>;
}
export function Garmin() {
  const l = useLink(); useStore(); const [key, setKey] = useState(''); const [err, setErr] = useState(''); const [wait, setWait] = useState(false); const [ask, setAsk] = useState(false);
  const act = async (f: () => Promise<string>) => { setErr(''); setWait(true); try { toast(await f()); setKey(''); } catch (e) { setErr(e instanceof Error ? e.message : 'That did not work.'); } setWait(false); };
  if (!l) return <div class="app full"><Top title="Garmin" to="more" /><p>Your planned sessions go to Garmin. Your activities, sleep and pulse come back here.</p>
    <Card><h3>Why a second service?</h3><p>Garmin only connects directly to companies. Intervals.icu is a free training site that is linked to Garmin, so it works as the bridge.</p></Card>
    <Card><h3>Set it up once</h3><ol class="num"><li>Open Intervals.icu and create a free account.</li><li>In its settings, find Garmin and tap Connect. Sign in to Garmin and allow everything it asks for.</li><li>Under Garmin in the same settings, tick activities, wellness data and “Upload planned workouts”.</li><li>In the same settings, find Developer Settings and create an API key. Copy it.</li><li>Paste it here.</li></ol><a class="btn b-main wide" href="https://intervals.icu" target="_blank" rel="noreferrer">Open Intervals.icu</a></Card>
    <Field label="Your Intervals.icu key"><input type="password" autocomplete="off" autocapitalize="off" spellcheck={false} value={key} onInput={(e) => setKey(e.currentTarget.value)} /></Field>{err && <Note icon="pain" tone="bad">{err}</Note>}<Btn kind="go" big disabled={!key.trim() || wait} onClick={() => void act(() => connect(key))}>{wait ? 'Connecting' : 'Connect'}</Btn>
    <Note icon="lock">The key stays on this phone and is only sent to Intervals.icu. It is never in a backup or in “Copy for Claude”. Treat it like a password.</Note><Note>Intervals.icu and Garmin will see the names, times and exercises of your sessions. They never get your shifts, answers or health notes.</Note></div>;
  const n = isBusy() || wait;
  return <div class="app full"><Top title="Garmin" to="more" />{l.err || err ? <Note icon="pain" tone="bad"><b>The last update did not work.</b> {l.err || err}</Note> : <Note icon="check" tone="ok"><b>Connected.</b> {l.at ? `Updated ${when(l.at)}.` : 'First update is running.'}</Note>}<Btn kind="main" big disabled={n} onClick={() => void act(syncNow)}>{n ? 'Updating' : 'Update now'}</Btn><p class="hint">It also updates when you open the app and when your plan changes.</p>
    {l.locked > 0 && <Note icon="info">{l.locked} activities came through Strava, which does not let other apps read them. Connect Garmin itself in Intervals.icu.</Note>}
    <Card><h3>Send to Garmin</h3><Seg label="Send to Garmin" v={l.scope} opts={[['all', 'Everything'], ['cardio', 'Endurance'], ['off', 'Nothing']]} on={(scope: Scope) => { setLink({ scope }); void act(syncNow); }} /><small>{l.scope === 'off' ? 'Your plan stays on this phone.' : `The next ${AHEAD} days. Runs and rides have timed steps. ${l.scope === 'all' ? 'Strength sessions arrive as a list to read. Use this app to be guided through them.' : 'Endurance means runs, rides and swims.'}`}</small></Card>
    <Card class="list"><Toggle title="Sleep and pulse" sub="On Today and in your daily check" on={l.body} set={(body) => { setLink({ body, well: body ? l.well : [] }); if (body) void act(syncNow); }} /></Card>
    <Card class="list"><Row icon="progress" title="My activities" sub="Everything that has arrived" onClick={() => go('progress')} /><Row icon="file" title="Import a file instead" sub="FIT, TCX or GPX" onClick={() => go('import')} /></Card>
    <Btn kind="bad" onClick={() => setAsk(true)}>Disconnect</Btn>{ask && <Sheet title="Disconnect Garmin?" close={() => setAsk(false)} foot={<><Btn onClick={() => setAsk(false)}>Keep it</Btn><Btn kind="bad" disabled={wait} onClick={() => void act(disconnect).then(() => setAsk(false))}>{wait ? 'Disconnecting' : 'Disconnect'}</Btn></>}><p>The key is deleted from this phone, and sessions this app planned are removed from Intervals.icu. Your history here stays.</p></Sheet>}</div>;
}
