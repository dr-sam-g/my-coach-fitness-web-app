import { useMemo, useState } from 'preact/hooks';
import { SECTION, showAnswer, visible } from '../data/questions';
import { approve, propose } from '../core/engine';
import { makePlans } from '../core/profile';
import { today } from '../core/dates';
import { Btn, Figure, Icon, IconBtn, Note, useSettled } from './kit';
import { Flow, rankOf } from './questions';
import { Proposal } from './plan';
import { get, go, isIos, set, standalone, toast, useStore } from './store';

export function Welcome() {
  const st = useStore(); const cont = !!st.interviewPos; const first = visible(st.answers)[0].id;
  return <div class="welcome"><h1>My Coach</h1><p>{cont ? 'Your answers are saved. Carry on where you stopped.' : 'Short daily strength at home, and every other plan you have, in one week that you can really do.'}</p><div class="pic"><Figure id="pull_up" /></div>
    {isIos() && !standalone() && <Note icon="share"><b>Add it to your home screen first.</b> In Safari, tap Share, then “Add to Home Screen”, and open it from there. iPhone keeps the installed app’s data separate from Safari.</Note>}
    <Btn kind="go" big wide onClick={() => { set((s) => ({ ...s, interviewPos: s.interviewPos ?? first })); go('interview'); }}>{cont ? 'Continue the interview' : 'Start the interview'}</Btn>
    <Btn wide onClick={() => go('train')}>{cont ? 'Look around first' : 'I have a backup, or want to look around'}</Btn></div>;
}
export function Interview() {
  const st = useStore(); const pos = st.interviewPos ?? visible(st.answers)[0].id; const setPos = (id: string) => set((s) => ({ ...s, interviewPos: id })); const [ret, setRet] = useState<string[] | null>(null);
  const later = () => { toast('Saved. Come back any time.'); go('today', true); };
  if (pos === 'proposal') return <Offer back={() => setPos('summary')} later={later} />;
  if (pos === 'summary') return <Summary edit={(id) => { setRet(visible(get().answers).map((q) => q.id)); setPos(id); }} back={() => setPos(visible(st.answers).at(-1)!.id)} next={() => setPos('proposal')} later={later} />;
  // editing from the summary: this question, then only follow-ups that are new because of it
  if (ret) return <Flow key="edit" a={st.answers} setA={(answers) => set((s) => ({ ...s, answers }))} pos={pos} setPos={setPos} list={(a) => { const v = visible(a); const at = v.findIndex((q) => q.id === pos); return v.filter((q, i) => i === at || (!ret.includes(q.id))); }} done={() => { setRet(null); setPos('summary'); }} exit={() => { setRet(null); setPos('summary'); }} exitLabel="Back to summary" last="Done" />;
  return <Flow a={st.answers} setA={(answers) => set((s) => ({ ...s, answers }))} pos={pos} setPos={setPos} list={visible} done={() => setPos('summary')} exit={later} exitLabel="Save and leave" later={later} last="To the summary" />;
}
export function AnswerList({ edit }: { edit: (id: string) => void }) {
  const st = useStore(); const qs = visible(st.answers); const secs = [...new Set(qs.map((q) => q.sec))];
  return <>{secs.map((s) => <><div class="sec"><h2>{SECTION[s]}</h2></div><div class="card list">{qs.filter((q) => q.sec === s).map((q) => <button type="button" class="row" onClick={() => edit(q.id)}><span class="row-t"><small>{q.title}</small><b>{showAnswer(q, q.type === 'rank' ? rankOf(st.answers) : st.answers[q.id])}</b></span><span class="row-r"><Icon n="edit" s={18} /></span></button>)}</div></>)}</>;
}
const Summary = ({ edit, back, next, later }: { edit: (id: string) => void; back: () => void; next: () => void; later: () => void }) => <div class="iv"><div class="iv-h sb"><IconBtn n="back" label="Back" onClick={back} /><Btn kind="ghost" onClick={later}>Save for later</Btn></div><main class="iv-m"><h1>Did I get this right?</h1><p class="hint">Tap any line to change it.</p><AnswerList edit={edit} /></main><div class="iv-f"><Btn kind="main" big onClick={next}>Show my plan</Btn></div></div>;
function Offer({ back, later }: { back: () => void; later: () => void }) {
  const st = useStore(); const r = useMemo(() => propose(st, makePlans(st.answers, today())), [st.answers]);
  const ready = useSettled(); const yes = () => { set((s) => approve(s, r.plans)); void navigator.storage?.persist?.(); go('today', true); toast(st.answers.work === 'shifts' ? 'Your plan is live. Add your shifts next.' : 'Your plan is live.', st.answers.work === 'shifts' ? { label: 'Add shifts', run: () => go('calendar/shifts') } : undefined); };
  return <div class="iv"><div class="iv-h sb"><IconBtn n="back" label="Back to summary" onClick={back} /><Btn kind="ghost" onClick={later}>Save for later</Btn></div><main class="iv-m"><h1>Here is what I suggest</h1><Note>Nothing is in your calendar yet. It starts when you approve.</Note><Proposal st={st} plans={r.plans} conflicts={r.conflicts} /></main><div class="iv-f"><Btn big class="sk" onClick={back}>Change</Btn><Btn kind="go" big disabled={!ready} onClick={yes}>Approve plan</Btn></div></div>;
}
