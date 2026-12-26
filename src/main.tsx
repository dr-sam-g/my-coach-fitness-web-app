import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { CSS } from './anim/figure';
import { load, useStore, useRoute, go, getToasts, dropToast, wake, toast, saveError, get } from './ui/store';
import { Btn, Icon, Note } from './ui/kit';
import { Today } from './ui/today';
import { Interview } from './ui/interview';
import { Calendar, Changes, Shifts } from './ui/calendar';
import { Train, PlanPage, Templates, Setup, Exercises, ExercisePage, Custom } from './ui/train';
import { Player, Stop } from './ui/player';
import { Progress, Review, Test } from './ui/progress';
import { Gear, GoalPage, Goals, Level } from './ui/level';
import { ActivityPage, Gps, Import, Log } from './ui/log';
import { About, AnswersPage, Backup, Claude, Food, More, Pain, Pause, Reminders, Settings } from './ui/more';
import { syncSoon } from './ui/push';
import { getLive } from './ui/live';
import { Garmin } from './ui/garmin';
import { planSoon, startGarmin } from './ui/garmin-sync';

const TABS = [['today', 'Today'], ['calendar', 'Calendar'], ['train', 'Train'], ['progress', 'Progress'], ['more', 'More']];
const PARENT: Record<string, string> = { plan: 'train', plans: 'train', setup: 'train', exercises: 'train', exercise: 'train', custom: 'train', gps: 'train', import: 'train', log: 'train', activity: 'progress', test: 'progress', level: 'progress', goals: 'train', gear: 'train', food: 'more', answers: 'more', claude: 'more', garmin: 'more', reminders: 'more', settings: 'more', backup: 'more', about: 'more', pain: 'more', pause: 'more' };
function Screen() {
  const { tab, path } = useRoute(); const k = [tab, ...path].join('/');
  switch (tab) {
    case 'today': return <Today />; case 'interview': return get().approved ? <Today /> : <Interview />;
    case 'calendar': return path[0] === 'shifts' ? <Shifts /> : path[0] === 'changes' ? <Changes /> : <Calendar key={k} path={path} />;
    case 'train': return <Train />; case 'plan': return <PlanPage id={path[0]} />; case 'plans': return <Templates />; case 'setup': return <Setup key={k} id={path[0]} />; case 'exercises': return <Exercises />; case 'exercise': return <ExercisePage key={k} id={path[0]} />; case 'custom': return <Custom path={path} />;
    case 'play': return <Player />; case 'stop': return <Stop />; case 'progress': return <Progress />; case 'review': return <Review />; case 'test': return <Test />;
    case 'level': return <Level />; case 'goals': return path[0] ? <GoalPage key={k} id={path[0]} /> : <Goals />; case 'gear': return <Gear />;
    case 'log': return <Log key={k} id={path[0]} />; case 'gps': return <Gps />; case 'import': return <Import />; case 'activity': return <ActivityPage id={path[0]} />;
    case 'more': return <More />; case 'food': return <Food />; case 'answers': return <AnswersPage />; case 'claude': return <Claude key={k} imp={path[0] === 'import'} />; case 'garmin': return <Garmin />; case 'reminders': return <Reminders />; case 'settings': return <Settings />; case 'backup': return <Backup />; case 'about': return <About />; case 'pain': return <Pain />; case 'pause': return <Pause />;
    default: return <div class="app"><h1>This page does not exist</h1><Btn kind="main" onClick={() => go('today', true)}>Go to today</Btn></div>;
  }
}
function App() {
  const st = useStore(); const { tab, path } = useRoute(); const theme = st.settings.theme; const k = [tab, ...path].join('/');
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'); const f = () => { const d = theme === 'dark' || (theme === 'auto' && m.matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; document.querySelectorAll('meta[name=theme-color]').forEach((x) => { x.removeAttribute('media'); x.setAttribute('content', d ? '#0c1110' : '#f1f3f1'); }); }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [theme]);
  useEffect(() => { scrollTo(0, 0); document.body.classList.remove('locked'); }, [k]); useEffect(() => planSoon(), [st.sessions, st.pause, st.medicalHold, st.rx, st.answers]); useEffect(() => syncSoon(), [st.sessions, st.shifts, st.settings, st.pause, st.activities]);
  const bare = (tab === 'today' && !st.approved) || (tab === 'interview' && !st.approved) || ['play', 'stop', 'review', 'setup'].includes(tab); const on = PARENT[tab] ?? tab;
  return <>{saveError && <div style={{ padding: 'calc(var(--sat) + 10px) 16px 0', maxWidth: '560px', margin: '0 auto' }}><Note icon="pain" tone="bad"><b>Your data is not being saved.</b> The phone may be full, or this is a private window. Save a backup now.</Note></div>}<Screen />
    {!bare && <nav class="tabs" aria-label="Main"><div>{TABS.map(([t, l]) => <button type="button" class={on === t ? 'on' : ''} aria-current={on === t ? 'page' : undefined} onClick={() => go(t)}><Icon n={t} />{l}</button>)}</div></nav>}
    <div class="toasts" role="status">{getToasts().map((t) => <div class="toast" key={t.id}><span>{t.text}</span>{t.act && <button type="button" onClick={() => { dropToast(t.id); t.act!.run(); }}>{t.act.label}</button>}</div>)}</div></>;
}
const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
void load().then(() => {
  void startGarmin();
  render(<App />, document.getElementById('app')!); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); syncSoon(); } }); setInterval(wake, 60000);
  if (getLive()?.phase === 'run' && !location.hash.startsWith('#/play')) go('play');
});
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let had = !!navigator.serviceWorker.controller; const offer = (r: ServiceWorkerRegistration) => { if (r.waiting && had) toast('A new version is ready.', { label: 'Update', run: () => { const l = getLive(); if (l && l.phase === 'run') { toast('Finish your workout first.'); return; } navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); r.waiting?.postMessage('skip'); } }); };
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((r) => { offer(r); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(r); }); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void r.update().catch(() => {}); }); }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.go) location.hash = e.data.go; }); had = !!navigator.serviceWorker.controller;
}
