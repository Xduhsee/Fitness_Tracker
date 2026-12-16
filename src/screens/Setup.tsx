import { useState } from 'react';
import { ProgramLoader } from '../components/ProgramLoader';
import { Header, Icon, NumField, toast } from '../components/ui';
import { importAll } from '../lib/backup';
import { addDays, dow, fmtLong, fmtShort } from '../lib/dates';
import { BUILTIN, type Program } from '../lib/plan';
import { NO_PROGRAM } from '../lib/program';
import { actions } from '../lib/store';
import { kcalOf, type Macro } from '../lib/types';

type Choice = 'builtin' | 'none' | 'file';

const nextMonday = (today: string) => (dow(today) === 0 ? today : addDays(today, 7 - dow(today)));
const zero: Macro = { p: 0, c: 0, f: 0 };

export function Setup({ today }: { today: string }) {
  const [step, setStep] = useState(0);
  const [weight, setWeight] = useState<number | undefined>();
  const [goal, setGoal] = useState<number | undefined>();
  const [goalDate, setGoalDate] = useState(addDays(today, 84));
  const [start, setStart] = useState(nextMonday(today));
  const [train, setTrain] = useState<Macro>(zero);
  const [rest, setRest] = useState<Macro>(zero);
  const [same, setSame] = useState(false);
  const [choice, setChoice] = useState<Choice | undefined>();
  const [loaded, setLoaded] = useState<Program | undefined>();
  const [conditioning, setConditioning] = useState(false);
  const [busy, setBusy] = useState(false);

  const restM = same ? train : rest;
  const macrosOk = train.p > 0 && kcalOf(train) > 0 && kcalOf(restM) > 0;
  const stepOk = step === 0 ? !!goal && !!goalDate && !!start : step === 1 ? macrosOk : !!choice && (choice !== 'file' || !!loaded);

  const finish = () => {
    const program = choice === 'builtin' ? undefined : choice === 'none' ? NO_PROGRAM : loaded;
    actions.completeSetup({ weight, goalLb: goal!, goalDate, train, rest: restM, program, programStart: start, today });
    actions.setSettings({ conditioning });
  };

  const setM = (set: (m: Macro) => void, m: Macro, k: keyof Macro, n: number | undefined) => set({ ...m, [k]: n ?? 0 });

  return (
    <div className="app">
      <main className="scroll" id="main">
        <div className="stack">
          <Header kicker={`Step ${step + 1} of 3 · ${fmtLong(today)}`} title={step === 0 ? 'Welcome' : step === 1 ? 'Daily macros' : 'Training program'} />

          {step === 0 && (
            <>
              <p className="body">A few numbers to get started. Everything stays on this phone, and you can change any of it later in Settings.</p>
              <div className="card stack">
                <div className="grid2">
                  <NumField label="Weight today" unit="lb" value={weight} onChange={setWeight} placeholder="optional" />
                  <NumField label="Goal weight" unit="lb" value={goal} onChange={setGoal} />
                </div>
                <div className="grid2">
                  <label className="field"><span>Goal date</span><input className="input text" type="date" value={goalDate} onChange={(e) => e.target.value && setGoalDate(e.target.value)} /></label>
                  <label className="field"><span>Week 1 starts (Monday)</span><input className="input text" type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></label>
                </div>
                {start && dow(start) !== 0 && <p className="small red" role="alert">{fmtShort(start)} is not a Monday. Weeks run Monday to Sunday, so pick a Monday.</p>}
              </div>
              <RestoreLink busy={busy} setBusy={setBusy} />
            </>
          )}

          {step === 1 && (
            <>
              <p className="body">Enter the targets your coach gave you. Training days use the first row, rest days the second.</p>
              {([['Training days', train, setTrain], ['Rest days', restM, setRest]] as const).map(([label, m, set], idx) => (
                <div key={label} className="card stack" style={same && idx === 1 ? { opacity: 0.5 } : undefined}>
                  <div className="row between small">
                    <span style={{ fontWeight: 600 }}>{label}</span>
                    <span className="purple sg">{kcalOf(m).toLocaleString()} kcal</span>
                  </div>
                  <div className="grid3">
                    {(['p', 'c', 'f'] as const).map((k) => (
                      <NumField key={k} label={k === 'p' ? 'Protein' : k === 'c' ? 'Carbs' : 'Fat'} unit="g" value={m[k] || undefined} decimals={false} onChange={(n) => !(same && idx === 1) && setM(set as (m: Macro) => void, m, k, n)} />
                    ))}
                  </div>
                </div>
              ))}
              <label className="row small body" style={{ minHeight: 44 }}>
                <input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#39FF14' }} /> Same macros every day
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <p className="body">Load the program your coach sent, use the built-in 16-week cut, or start with no program and log free workouts.</p>
              <div className="card stack">
                <ProgramLoader onLoad={(p) => { setLoaded(p); setChoice('file'); }} />
                {loaded && (
                  <button className="listrow" aria-pressed={choice === 'file'} onClick={() => setChoice('file')} style={{ background: 'none', border: 0, textAlign: 'left', color: 'inherit', width: '100%' }}>
                    <span className="grow"><b>{loaded.name}</b><br /><span className="small muted">{loaded.weeks.length} weeks · {loaded.days.length} days a week{loaded.author ? ` · ${loaded.author}` : ''}</span></span>
                    {choice === 'file' && <Icon name="check" size={20} />}
                  </button>
                )}
              </div>
              {([['builtin', `Use the ${BUILTIN.name}`, `${BUILTIN.weeks.length} weeks · ${BUILTIN.days.length} days a week`], ['none', 'No program yet', 'Log free workouts and add one later']] as const).map(([id, title, sub]) => (
                <button key={id} className="card row between" aria-pressed={choice === id} onClick={() => setChoice(id)} style={{ color: 'inherit', textAlign: 'left', width: '100%', borderColor: choice === id ? 'var(--green)' : undefined }}>
                  <span><span className="sg" style={{ fontSize: 17, display: 'block' }}>{title}</span><span className="small muted">{sub}</span></span>
                  {choice === id && <Icon name="check" size={20} />}
                </button>
              ))}
              <label className="row small body" style={{ minHeight: 44 }}>
                <input type="checkbox" checked={conditioning} onChange={(e) => setConditioning(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#39FF14' }} /> Show the incline walk and Friday PT cards
              </label>
            </>
          )}

          <div className="row" style={{ position: 'sticky', bottom: 0, paddingBottom: 'var(--safe-b)', background: 'var(--bg)', gap: 10 }}>
            {step > 0 && <button className="btn ghost grow" onClick={() => setStep(step - 1)}>Back</button>}
            {step < 2 ? (
              <button className="btn primary grow" disabled={!stepOk || (step === 0 && dow(start) !== 0)} onClick={() => setStep(step + 1)}>Next</button>
            ) : (
              <button className="btn primary grow" disabled={!stepOk} onClick={finish}>Start</button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function RestoreLink({ busy, setBusy }: { busy: boolean; setBusy: (b: boolean) => void }) {
  return (
    <label className="small muted" style={{ display: 'block' }}>
      Moving from another phone?{' '}
      <span className="link" style={{ cursor: 'pointer' }}>{busy ? 'Restoring…' : 'Restore a backup'}</span>
      <input
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try {
            await importAll(f);
            toast('Backup restored');
          } catch (err) {
            toast(err instanceof Error ? err.message : 'Could not restore that file');
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
}
