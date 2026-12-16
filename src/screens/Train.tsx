import { useEffect, useMemo, useState } from 'react';
import { Confirm, Header, Icon, NumField, SetInput, Sheet, toast, SheetActions } from '../components/ui';
import { est1RM, lastSets, liftHistory, liftKey, sessionVolume } from '../lib/calc';
import { DOW_SHORT, dow, fmtLong } from '../lib/dates';
import { useTick } from '../lib/hooks';
import { DAYS, dayByKey, hasProgram, programWeeks, weekInfo, weekNumber, type Day } from '../lib/plan';
import { canRest, dayOn, isRestTaken } from '../lib/schedule';
import { RestSheet } from '../components/Rest';
import { FREE, buildSession, buildSets, bumpHint, defFor, fmtSets, mmss, round5 } from '../lib/session';
import { actions, getState, useStore } from '../lib/store';
import { startRest } from '../lib/timer';
import type { ExLog, Session, SetLog } from '../lib/types';
import { Lifts } from './Lifts';

export function startToday(today: string, key: string): void {
  const { sessions, settings } = getState();
  if (sessions.some((x) => x.date === today && x.dayKey === key)) return;
  const wk = weekNumber(settings.programStart, today);
  actions.saveSession(buildSession(today, dayByKey(key), wk, sessions));
}

export function Train({ today }: { today: string }) {
  const s = useStore();
  const [view, setView] = useState<'session' | 'history'>('session');
  const wk = weekNumber(s.settings.programStart, today);
  const w = weekInfo(wk);
  const defaultKey = wk === 0 ? FREE : dayOn(s, today)?.key ?? 'rest';
  const [restSheet, setRestSheet] = useState(false);
  const restTaken = isRestTaken(s, today);
  const [pick, setPick] = useState<string | undefined>();
  const key = pick ?? defaultKey;
  const sess = s.sessions.find((x) => x.date === today && x.dayKey === key);
  const day = dayByKey(key);

  if (view === 'history') return <Lifts onBack={() => setView('session')} />;

  const kicker = `${fmtLong(today)} · ${wk >= 1 && wk <= programWeeks() ? `week ${wk}${w ? ` · block ${w.block}` : ''}` : !hasProgram() ? 'free training' : wk === 0 ? 'bridge week' : 'program complete'}`;

  return (
    <div className="stack">
      <Header
        kicker={kicker}
        title={sess ? sess.title.split(',')[0].split(' +')[0] : key === 'rest' ? 'Rest day' : day ? day.title.split(',')[0].split(' +')[0] : 'Workout'}
        right={
          <button className="btn ghost sm" onClick={() => setView('history')}>
            History
          </button>
        }
      />

      {wk === 0 && hasProgram() && (
        <div className="banner">
          <span>Bridge week. The new split starts {fmtLong(s.settings.programStart)}. Keep your current routine and log it as a free workout.</span>
        </div>
      )}
      {w && sess?.dayKey !== FREE && key !== 'rest' && (
        <div className="card tight row between">
          <div>
            <div className="label">{w.kind === 'deload' ? 'Deload week' : w.kind === 'retest' ? 'Retest week' : 'This week'}</div>
            <div className="small body">{w.blurb}</div>
          </div>
          {w.left && <span className="chip">{w.left} reps left</span>}
        </div>
      )}

      <div className="pills" role="group" aria-label="Choose a day">
        {wk === 0 && <button className="pill" aria-pressed={key === FREE} onClick={() => setPick(FREE)}>Free</button>}
        {DAYS.map((d) => (
          <button key={d.key} className="pill" aria-pressed={key === d.key} onClick={() => setPick(d.key)}>
            {DOW_SHORT[d.dow]}
          </button>
        ))}
        {wk >= 1 && <button className="pill" aria-pressed={key === FREE} onClick={() => setPick(FREE)}>Free</button>}
      </div>

      {key === 'rest' && !sess && (
        <div className="card stack">
          <div className="label">{restTaken ? 'Rest day taken' : 'Rest day'}</div>
          <p className="body">
            {restTaken ? "You took today off. This week's sessions have been moved forward." : 'No lifting today. Walk, eat, sleep. Pick a day above to make up a missed session.'}
          </p>
          {restTaken && <button className="btn ghost block" onClick={() => setRestSheet(true)}>Undo rest day</button>}
        </div>
      )}

      {!sess && key !== 'rest' && <Preview today={today} dayKey={key} day={day} week={wk} />}
      {sess && <SessionView key={sess.id} sess={sess} week={wk} />}

      <Conditioning today={today} dow={dow(today)} lifting={!!sess || !!dayOn(s, today)} />
      {restSheet && <RestSheet date={today} on={!restTaken} onClose={() => setRestSheet(false)} />}
    </div>
  );
}

// ------------------------------------------------------------------ before starting

function Preview({ today, dayKey, day, week }: { today: string; dayKey: string; day?: Day; week: number }) {
  const s = useStore();
  const [rest, setRest] = useState(false);
  const start = () => actions.saveSession(buildSession(today, day, week, s.sessions));
  return (
    <>
      {day ? (
        <div className="card">
          <div className="label">{day.focus}</div>
          {day.exercises.map((ex) => {
            const sets = buildSets(ex, week, undefined, s.sessions, today);
            const work = sets.filter((x) => !x.tag).length;
            return (
              <div key={ex.id} className="listrow" style={{ minHeight: 40 }}>
                <span style={{ fontSize: 14, fontWeight: ex.main ? 600 : 500 }}>{ex.name}</span>
                <span className="small muted">{ex.main ? `${work} × ${weekInfo(week)?.main[0]?.reps ?? ex.reps}` : `${work} × ${ex.reps}`}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <p className="body">Log whatever you do. Add exercises as you go and the app remembers them for next time.</p>
        </div>
      )}
      <button className="btn primary block" onClick={start} data-testid={`start-${dayKey}`}>
        Start workout
      </button>
      {week >= 1 && week <= programWeeks() && canRest(s, today) && (
        <button className="btn ghost block" onClick={() => setRest(true)}>Take a rest day</button>
      )}
      {rest && <RestSheet date={today} on onClose={() => setRest(false)} />}
    </>
  );
}

// ------------------------------------------------------------------ the session

function SessionView({ sess, week }: { sess: Session; week: number }) {
  const s = useStore();
  const finished = !!sess.finishedAt;
  useTick(!finished);
  const [open, setOpen] = useState<number>(() => Math.max(0, sess.exercises.findIndex((e) => e.sets.some((x) => !x.done))));
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [del, setDel] = useState(false);

  const save = (next: Session) => actions.saveSession(next);
  const patchEx = (i: number, fn: (e: ExLog) => ExLog) => save({ ...sess, exercises: sess.exercises.map((e, j) => (j === i ? fn(e) : e)) });

  const doneSets = sess.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const totalSets = sess.exercises.reduce((a, e) => a + e.sets.length, 0);
  const elapsed = (sess.finishedAt ?? Date.now()) - sess.startedAt;

  return (
    <>
      <div className="row between">
        <span className="chip gray">{finished ? `Done · ${mmss(elapsed)}` : `${mmss(elapsed)} elapsed`}</span>
        <span className="small muted">{doneSets}/{totalSets} sets</span>
      </div>

      {sess.exercises.map((ex, i) => (
        <Exercise
          key={ex.exId + i}
          index={i}
          ex={ex}
          sess={sess}
          week={week}
          open={open === i}
          onOpen={() => setOpen(open === i ? -1 : i)}
          onChange={(fn) => patchEx(i, fn)}
          onAllDone={() => i + 1 < sess.exercises.length && setOpen(i + 1)}
          history={s.sessions}
        />
      ))}

      <button className="btn ghost block" onClick={() => setAdding(true)}>
        <Icon name="plus" size={18} /> Add exercise
      </button>

      {!finished ? (
        <button className="btn primary block" onClick={() => setFinishing(true)} disabled={doneSets === 0}>
          Finish workout
        </button>
      ) : (
        <div className="row">
          <button className="btn ghost grow" onClick={() => save({ ...sess, finishedAt: undefined })}>Reopen</button>
          <button className="btn danger grow" onClick={() => setDel(true)}>Delete</button>
        </div>
      )}
      {!finished && (
        <button className="link" onClick={() => setDel(true)} style={{ alignSelf: 'center' }}>Discard this workout</button>
      )}

      {adding && (
        <AddExercise
          onClose={() => setAdding(false)}
          onAdd={(name) => {
            const exId = `x-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
            const last = lastSets(s.sessions, exId, undefined, sess.date);
            const base = last?.sets.filter((x) => !x.tag) ?? [];
            const sets: SetLog[] = (base.length ? base : [{ lb: 0, reps: 10 }, { lb: 0, reps: 10 }, { lb: 0, reps: 10 }]).map((b) => ({ lb: b.lb, reps: b.reps, done: false }));
            save({ ...sess, exercises: [...sess.exercises, { exId, name, sets }] });
            setOpen(sess.exercises.length);
            setAdding(false);
          }}
        />
      )}
      {finishing && <Finish sess={sess} onClose={() => setFinishing(false)} />}
      {del && (
        <Confirm
          title="Delete this workout?"
          body="All sets logged in it will be removed. This can't be undone."
          action="Delete"
          onNo={() => setDel(false)}
          onYes={() => {
            actions.deleteSession(sess.id);
            setDel(false);
          }}
        />
      )}
    </>
  );
}

function Exercise({
  index,
  ex,
  sess,
  week,
  open,
  onOpen,
  onChange,
  onAllDone,
  history,
}: {
  index: number;
  ex: ExLog;
  sess: Session;
  week: number;
  open: boolean;
  onOpen: () => void;
  onChange: (fn: (e: ExLog) => ExLog) => void;
  onAllDone: () => void;
  history: Session[];
}) {
  const def = defFor(sess, ex);
  const shown = ex.version ?? ex.name;
  const done = ex.sets.filter((x) => x.done).length;
  const allDone = done === ex.sets.length && ex.sets.length > 0;
  const work = ex.sets.filter((x) => !x.tag);
  const last = lastSets(history, ex.exId, ex.version, sess.date);
  const hint = bumpHint(def, last?.sets);
  const perHand = ex.version ? def.alt?.perHand : def.perHand;
  const scheme = def.main ? `${work.length} × ${weekInfo(week)?.main[0]?.reps ?? def.reps}` : `${work.length} × ${def.reps}`;
  const [pendingSwap, setPendingSwap] = useState(false);

  const setSet = (i: number, patch: Partial<SetLog>) =>
    onChange((e) => {
      let sets = e.sets.map((x, j) => (j === i ? { ...x, ...patch } : x));
      // Editing the top set of a main lift re-derives the back-off weights that are still to do.
      if (def.main && i === 0 && patch.lb !== undefined) {
        const top = patch.lb;
        sets = sets.map((x, j) => (j > 0 && !x.done && x.pct && x.pct < 100 && !x.tag ? { ...x, lb: top ? round5((top * x.pct) / 100) : 0 } : x));
      }
      return { ...e, sets };
    });

  const log = (i: number) => {
    const x = ex.sets[i];
    if (x.done) return setSet(i, { done: false });
    if (!x.reps) return toast('Enter the reps');
    if (!x.lb && !def.bw && !def.main) return toast('Enter the weight');
    if (!x.lb && def.main && !def.bw) return toast('Enter the weight');
    setSet(i, { done: true });
    const nextOpen = ex.sets.findIndex((y, j) => j !== i && !y.done);
    if (nextOpen < 0) onAllDone();
    startRest(def.rest, shown);
  };

  const addSet = () =>
    onChange((e) => {
      const lastW = e.sets.filter((x) => !x.tag).slice(-1)[0] ?? { lb: 0, reps: 8 };
      return { ...e, sets: [...e.sets, { lb: lastW.lb, reps: lastW.reps, done: false }] };
    });

  const swap = () => {
    if (!def.alt) return;
    if (ex.sets.some((x) => x.done)) return setPendingSwap(true);
    doSwap();
  };
  const doSwap = () => {
    const next = ex.version ? undefined : def.alt!.name;
    onChange((e) => ({ ...e, version: next, sets: buildSets(def, week, next, history, sess.date) }));
    setPendingSwap(false);
  };

  if (!open) {
    return (
      <button className="exrow" onClick={onOpen} aria-label={`${shown}, ${done} of ${ex.sets.length} sets done`}>
        <span className={`exnum ${allDone ? 'done' : ''}`}>{allDone ? <Icon name="check" size={16} /> : index + 1}</span>
        <span className="grow">
          <span style={{ fontWeight: 600, fontSize: 15, display: 'block' }}>{shown}</span>
          <span className="small muted">{done > 0 ? `${done}/${ex.sets.length} sets · ${fmtSets(ex.sets.filter((x) => x.done))}` : `${scheme}${def.perLeg ? ' per leg' : ''}`}</span>
        </span>
        <Icon name="chev" size={18} className="muted" />
      </button>
    );
  }

  return (
    <div className="card stack" style={{ gap: 10 }}>
      <button className="row" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', width: '100%' }} onClick={onOpen} aria-expanded="true">
        <span className={`exnum ${allDone ? 'done' : ''}`} style={allDone ? undefined : { background: 'var(--green)', color: '#0a0a0c' }}>{allDone ? <Icon name="check" size={16} /> : index + 1}</span>
        <span className="sg grow" style={{ fontSize: 20 }}>{shown}</span>
        <span className="sg green" style={{ fontSize: 15 }}>{scheme}</span>
      </button>

      <div className="row between small">
        <span className="muted">{last ? `Last: ${fmtSets(last.sets)}` : 'First time. Start light.'}</span>
        {def.alt && (
          <button className="link" onClick={swap} aria-label={`Swap to ${ex.version ? def.name : def.alt.name}`}>
            <Icon name="swap" size={14} /> {ex.version ? def.name : def.alt.name}
          </button>
        )}
      </div>
      <div className="small muted">
        {perHand ? 'Weight is per hand. ' : ''}{def.perLeg ? 'Reps are per leg. ' : ''}{def.main && weekInfo(week)?.left ? `Leave ${weekInfo(week)!.left} in the tank.` : ''}
      </div>
      {hint && <div className="small green">{hint}</div>}

      <div className="setgrid label" style={{ textAlign: 'center' }} aria-hidden="true">
        <div>Set</div><div>Lbs</div><div>Reps</div><div>Left</div><div />
      </div>
      {ex.sets.map((x, i) => {
        const firstTodo = ex.sets.findIndex((y) => !y.done);
        const state = x.done ? 'done' : i === firstTodo ? 'active' : 'todo';
        return (
          <div key={i} className={`setgrid setrow ${state}`} data-testid={`set-${index}-${i}`}>
            <div className="sg center" style={{ fontSize: 15, color: state === 'todo' || x.done ? 'var(--muted)' : 'var(--text)' }}>{x.tag === 'burnout' ? 'B' : i + 1}</div>
            <SetInput label={`Set ${i + 1} weight`} value={x.lb || undefined} onChange={(n) => setSet(i, { lb: n ?? 0 })} placeholder={def.bw ? 'BW' : '-'} step={0.5} />
            <SetInput label={`Set ${i + 1} reps`} value={x.reps || undefined} onChange={(n) => setSet(i, { reps: n ?? 0 })} />
            <SetInput label={`Set ${i + 1} reps left`} value={x.left} onChange={(n) => setSet(i, { left: n })} />
            <button className={`logbtn ${x.done ? 'done' : ''}`} onClick={() => log(i)} aria-label={x.done ? `Undo set ${i + 1}` : `Log set ${i + 1}`} aria-pressed={x.done}>
              {x.done ? <Icon name="check" size={20} /> : 'LOG'}
            </button>
          </div>
        );
      })}
      <div className="row" style={{ justifyContent: 'center', gap: 20 }}>
        <button className="link" onClick={addSet}>+ Add set</button>
        {ex.sets.length > 1 && !ex.sets[ex.sets.length - 1].done && (
          <button className="link" onClick={() => onChange((e) => ({ ...e, sets: e.sets.slice(0, -1) }))}>Remove last</button>
        )}
      </div>
      {def.note && <p className="small muted">{def.note}</p>}
      {pendingSwap && (
        <Confirm
          title="Swap version?"
          body="Sets you've already logged on this lift will be replaced. Each version keeps its own history."
          action="Swap"
          onNo={() => setPendingSwap(false)}
          onYes={doSwap}
        />
      )}
    </div>
  );
}

function AddExercise({ onAdd, onClose }: { onAdd: (name: string) => void; onClose: () => void }) {
  const s = useStore();
  const [name, setName] = useState('');
  const known = useMemo(() => {
    const names = new Set<string>();
    for (const d of DAYS) for (const e of d.exercises) names.add(e.name);
    for (const x of s.sessions) for (const e of x.exercises) names.add(e.name);
    return [...names].sort();
  }, [s.sessions]);
  const matches = name.trim().length > 0 ? known.filter((n) => n.toLowerCase().includes(name.trim().toLowerCase())).slice(0, 6) : [];
  return (
    <Sheet title="Add exercise" onClose={onClose}>
      <label className="field">
        <span>Name</span>
        <input className="input text" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Incline walk, cable curl…" />
      </label>
      {matches.map((m) => (
        <button key={m} className="listrow btn ghost" style={{ justifyContent: 'flex-start', height: 44 }} onClick={() => onAdd(m)}>{m}</button>
      ))}
      <SheetActions>
        <button className="btn primary block" disabled={!name.trim()} onClick={() => onAdd(name.trim())}>Add</button>
      </SheetActions>
    </Sheet>
  );
}

function Finish({ sess, onClose }: { sess: Session; onClose: () => void }) {
  const s = useStore();
  const [note, setNote] = useState(sess.note ?? '');
  const [pain, setPain] = useState('');
  const [result, setResult] = useState<null | { prs: string[] }>(null);

  const finish = () => {
    // PRs: estimated 1RM better than any earlier session for the same lift.
    const before = liftHistory(s.sessions.filter((x) => x.id !== sess.id && x.date <= sess.date));
    const prs: string[] = [];
    for (const ex of sess.exercises) {
      if (ex.sets.some((x) => x.tag)) {
        /* burnouts don't count, handled below */
      }
      const done = ex.sets.filter((x) => x.done && !x.tag && x.reps > 0 && x.lb > 0);
      if (!done.length) continue;
      const best = Math.max(...done.map((x) => est1RM(x.lb, x.reps)));
      const prev = before.get(liftKey(ex.exId, ex.version))?.points ?? [];
      if (prev.length && best > Math.max(...prev.map((p) => p.e1rm)) + 0.05) prs.push(ex.version ?? ex.name);
    }
    actions.saveSession({ ...sess, note: note.trim() || undefined, finishedAt: Date.now() });
    if (pain.trim()) actions.setDaily(sess.date, { pain: pain.trim() });
    setResult({ prs });
  };

  if (result) {
    const vol = sessionVolume({ ...sess });
    return (
      <Sheet title="Workout saved" onClose={onClose}>
        <div className="grid2">
          <div className="tile"><div className="label">Volume</div><div className="v">{vol.toLocaleString()} lb</div></div>
          <div className="tile"><div className="label">Time</div><div className="v">{mmss(Date.now() - sess.startedAt)}</div></div>
        </div>
        {result.prs.length > 0 && (
          <div className="card hot">
            <div className="label purple">New estimated PRs</div>
            {result.prs.map((p) => <div key={p} className="sg" style={{ fontSize: 16, marginTop: 4 }}>{p}</div>)}
          </div>
        )}
        <SheetActions><button className="btn primary block" onClick={onClose}>Done</button></SheetActions>
      </Sheet>
    );
  }

  return (
    <Sheet title="Finish workout" onClose={onClose}>
      <label className="field">
        <span>Pain or issues (optional)</span>
        <input className="input text" value={pain} onChange={(e) => setPain(e.target.value)} placeholder="Left shoulder pinch on incline" />
      </label>
      <label className="field">
        <span>Note (optional)</span>
        <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <SheetActions><button className="btn primary block" onClick={finish}>Save workout</button></SheetActions>
    </Sheet>
  );
}

// ------------------------------------------------------------------ walk + Friday PT

function Conditioning({ today, dow: d, lifting }: { today: string; dow: number; lifting: boolean }) {
  const s = useStore();
  const daily = s.daily.find((x) => x.date === today);
  const pt = s.pt.find((x) => x.date === today);
  const [sets, setSets] = useState<number | undefined>(pt?.extraSets ?? 0);
  const [min, setMin] = useState<number | undefined>(pt?.extraMin ?? 0);
  useEffect(() => {
    setSets(pt?.extraSets ?? 0);
    setMin(pt?.extraMin ?? 0);
  }, [pt?.extraSets, pt?.extraMin]);

  const over = (sets ?? 0) > 4 || (min ?? 0) > 10;
  if (s.settings.conditioning === false) return null;
  return (
    <>
      {d !== 4 && lifting && (
        <button className="card row between" style={{ color: 'inherit', textAlign: 'left', width: '100%' }} onClick={() => actions.setDaily(today, { walk: !daily?.walk })} aria-pressed={!!daily?.walk}>
          <span>
            <span className="label" style={{ display: 'block' }}>After lifting</span>
            <span className="sg" style={{ fontSize: 18 }}>Incline walk · 25 min</span>
            <span className="small muted" style={{ display: 'block' }}>3 mph at 9% incline</span>
          </span>
          <span className={`logbtn ${daily?.walk ? 'done' : ''}`} aria-hidden="true">{daily?.walk ? <Icon name="check" size={20} /> : ''}</span>
        </button>
      )}
      {d === 4 && (
        <div className="card stack">
          <div>
            <div className="label">Friday PT</div>
            <div className="small body">Sled drills count as your conditioning. Extras are capped at 4 sets and 10 minutes, the same every week.</div>
          </div>
          <div className="grid2">
            <NumField label="Extra sets" value={sets} onChange={setSets} decimals={false} />
            <NumField label="Extra minutes" value={min} onChange={setMin} decimals={false} />
          </div>
          {over && <p className="small red" role="alert">Over the cap. If it changes week to week, the scale and your lifts stop meaning anything.</p>}
          <button className="btn ghost block" onClick={() => { actions.logPT({ date: today, extraSets: sets ?? 0, extraMin: min ?? 0 }); toast('Friday extras logged'); }}>
            Log Friday extras
          </button>
        </div>
      )}
    </>
  );
}
