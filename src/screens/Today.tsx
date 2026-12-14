import { useEffect, useState } from 'react';
import { Header, Icon, MacroBar, NumField, Ring, Sheet, Tile, SheetActions } from '../components/ui';
import { backupDue } from '../lib/backup';
import { avg7, calibration, foodOn, r0, r1, totals, weekDelta, weightOn } from '../lib/calc';
import { diffDays, dow, fmtLong, fmtShort } from '../lib/dates';
import { listPhotos } from '../lib/photos';
import { weekInfo, weekNumber } from '../lib/plan';
import { canRest, dayOn, isRestTaken, targetsOn } from '../lib/schedule';
import { RestSheet } from '../components/Rest';
import { VersionTag } from '../components/Version';
import { FREE } from '../lib/session';
import { actions, useStore } from '../lib/store';
import { kcalOf } from '../lib/types';
import { startToday } from './Train';
import { LogWeight } from './Weight';

type Tab = 'today' | 'train' | 'food' | 'weight' | 'plan';

export function Today({ today, go, open }: { today: string; go: (t: Tab) => void; open: (o: 'settings' | 'photos') => void }) {
  const s = useStore();
  const [weigh, setWeigh] = useState(false);
  const [daily, setDaily] = useState(false);
  const [photoDue, setPhotoDue] = useState(false);
  const [restSheet, setRestSheet] = useState(false);

  useEffect(() => {
    listPhotos()
      .then((p) => {
        const last = p[0]?.date;
        setPhotoDue(today >= s.settings.calStart && (!last || diffDays(today, last) >= 28));
      })
      .catch(() => setPhotoDue(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const wk = weekNumber(s.settings.programStart, today);
  const w = weekInfo(wk);
  const target = targetsOn(s, today);
  const restTaken = isRestTaken(s, today);
  const tot = totals(foodOn(s, today));
  const tKcal = kcalOf(target);
  const left = tKcal - tot.kcal;
  const day = wk === 0 ? undefined : dayOn(s, today);
  const sess = s.sessions.find((x) => x.date === today && (day ? x.dayKey === day.key : x.dayKey === FREE));
  const anySess = s.sessions.find((x) => x.date === today);
  const dd = s.daily.find((x) => x.date === today);
  const todayW = weightOn(s.weights, today);
  const a7 = avg7(s.weights, today);
  const delta = weekDelta(s.weights, today);
  const cal = calibration(s, today);
  const inCal = today >= s.settings.calStart && today < s.settings.resetDate;
  const resetDue = today >= s.settings.resetDate && !s.settings.resetApplied;
  const calDays = diffDays(s.settings.resetDate, s.settings.calStart) + 1;
  const calDone = Math.min(calDays, Math.max(0, diffDays(today, s.settings.calStart) + 1));

  const kicker = wk >= 1 && wk <= 16 ? `Week ${wk} of 16 · ${fmtLong(today)}` : wk === 0 ? `Bridge week · ${fmtLong(today)}` : fmtLong(today);
  const chip = w?.dietBreak ? 'Diet break' : w?.kind === 'deload' ? 'Deload' : w?.kind === 'retest' ? 'Retest' : inCal ? 'Calibration' : undefined;

  return (
    <div className="stack">
      <Header
        kicker={kicker}
        title="Today"
        right={
          <div className="row" style={{ gap: 8 }}>
            {chip && <span className="chip">{chip}</span>}
            <button className="icon-btn" aria-label="Settings" onClick={() => open('settings')}><Icon name="gear" size={20} /></button>
          </div>
        }
      />

      {backupDue(s.settings.lastBackup, today) && (s.weights.length + s.food.length + s.sessions.length > 0) && (
        <div className="banner">
          <span>{s.settings.lastBackup ? 'It has been over a week since your last backup.' : 'You have never backed up your data.'} It only lives on this phone.</span>
          <button className="link" onClick={() => open('settings')}>Back up</button>
        </div>
      )}
      {photoDue && (
        <div className="banner">
          <span>Progress photos are due. Same light, same spot.</span>
          <button className="link" onClick={() => open('photos')}>Take</button>
        </div>
      )}

      <button className="card row" style={{ gap: 16, color: 'inherit', width: '100%', textAlign: 'left' }} onClick={() => go('food')} aria-label="Open food log">
        <Ring value={tot.kcal} goal={tKcal} label={Math.abs(left).toLocaleString()} sub={left >= 0 ? 'kcal left' : 'kcal over'} />
        <div className="grow stack" style={{ gap: 10 }}>
          <MacroBar name="Protein" cur={tot.p} goal={target.p} color="#39FF14" />
          <MacroBar name="Carbs" cur={tot.c} goal={target.c} color="#B026FF" />
          <MacroBar name="Fat" cur={tot.f} goal={target.f} color="#D9D9E0" />
        </div>
      </button>

      <div className="card">
        {wk === 0 || !day ? (
          <>
            <div className="label">{wk === 0 ? 'Bridge week' : restTaken ? 'Rest day taken' : 'Recovery'}</div>
            <div className="sg" style={{ fontSize: 22, margin: '6px 0 4px' }}>{anySess ? anySess.title : wk === 0 ? 'Your current routine' : 'Rest day'}</div>
            <p className="small body" style={{ marginBottom: 12 }}>
              {wk === 0 ? `The new split starts ${fmtShort(s.settings.programStart)}. Until then, log what you lift as a free workout.` : 'No lifting. Sleep 7 to 8 hours and hit your protein.'}
            </p>
            {wk === 0 && (
              <button className="btn primary block" onClick={() => { startToday(today, FREE); go('train'); }}>{sess ? 'Open workout' : 'Start free workout'}</button>
            )}
            {wk !== 0 && anySess && <button className="btn ghost block" onClick={() => go('train')}>Open workout</button>}
            {wk !== 0 && restTaken && !anySess && <button className="btn ghost block" onClick={() => setRestSheet(true)}>Undo rest day</button>}
          </>
        ) : (
          <>
            <div className="label">Today's session{w ? ` · block ${w.block}` : ''}</div>
            <div className="sg" style={{ fontSize: 22, margin: '6px 0 4px' }}>{day.title}</div>
            <div className="small body">{day.exercises.slice(0, 3).map((e) => e.name).join(' · ')} · +{day.exercises.length - 3} more</div>
            <div className="row" style={{ margin: '12px 0', flexWrap: 'wrap' }}>
              {w && <span className="chip">{w.left} reps left</span>}
              <span className="chip gray">{day.exercises.length} exercises</span>
            </div>
            <button
              className="btn primary block"
              onClick={() => {
                startToday(today, day.key);
                go('train');
              }}
            >
              {sess?.finishedAt ? 'View workout' : sess ? 'Continue workout' : 'Start workout'}
            </button>
            {!sess && wk >= 1 && canRest(s, today) && (
              <button className="link" style={{ display: 'block', margin: '6px auto 0' }} onClick={() => setRestSheet(true)}>Take a rest day instead</button>
            )}
          </>
        )}
      </div>

      <div className="card row between">
        <div>
          <div className="label">Morning weigh-in</div>
          <div className="sg" style={{ fontSize: 28, marginTop: 4 }}>
            {todayW !== undefined ? todayW.toFixed(1) : '–'} <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>lb</span>
          </div>
        </div>
        <div className="stack" style={{ alignItems: 'flex-end', gap: 6 }}>
          {a7 !== undefined && <div className="small muted">7-day avg {r1(a7).toFixed(1)}</div>}
          {delta !== undefined && <span className="chip green">{delta > 0 ? '+' : ''}{r1(delta)} lb / week</span>}
          {todayW === undefined && <button className="btn primary sm" onClick={() => setWeigh(true)}>Log weight</button>}
          {todayW !== undefined && <button className="link" onClick={() => setWeigh(true)}>Edit</button>}
        </div>
      </div>

      {(inCal || resetDue) && (
        <div className="card tight">
          <div className="row between">
            <div className="label">{resetDue ? 'Calibration finished' : `Calibration · day ${calDone} of ${calDays}`}</div>
            <div className="small purple">{resetDue ? 'Reset ready' : `${fmtShort(s.settings.resetDate)} reset`}</div>
          </div>
          <div className="bar" style={{ margin: '10px 0 8px' }} aria-hidden="true"><i style={{ width: `${(calDone / calDays) * 100}%`, background: '#B026FF' }} /></div>
          <div className="row between small body">
            <span>{resetDue ? 'Work out your new calories.' : 'Weigh your food every day. Weigh in every morning.'}</span>
            {resetDue && <button className="link" onClick={() => go('weight')}>Open</button>}
          </div>
          {!resetDue && cal.avgKcal && <div className="small muted" style={{ marginTop: 4 }}>Avg intake so far {r0(cal.avgKcal).toLocaleString()} kcal ({cal.days} days)</div>}
        </div>
      )}

      <div className="grid3">
        <Tile label="Steps" value={dd?.steps ? dd.steps.toLocaleString() : '–'} sub="of 10,000" onClick={() => setDaily(true)} />
        <Tile label="Walk" value={dd?.walk ? 'Done' : day && dow(today) !== 4 ? '25 min' : '–'} sub={day && dow(today) !== 4 ? 'after lifting' : 'not today'} onClick={() => setDaily(true)} />
        <Tile label="Water" value={`${r1((dd?.water ?? 0) / 128)} gal`} sub="of 1 gal" onClick={() => setDaily(true)} />
      </div>

      <div className="center"><VersionTag onClick={() => open('settings')} /></div>

      {restSheet && <RestSheet date={today} on={!restTaken} onClose={() => setRestSheet(false)} />}
      {weigh && <LogWeight today={today} onClose={() => setWeigh(false)} />}
      {daily && <DailySheet date={today} onClose={() => setDaily(false)} />}
    </div>
  );
}

function DailySheet({ date, onClose }: { date: string; onClose: () => void }) {
  const s = useStore();
  const d = s.daily.find((x) => x.date === date);
  const set = actions.setDaily.bind(null, date);
  return (
    <Sheet title="Today's basics" onClose={onClose}>
      <div className="grid2">
        <NumField label="Steps" value={d?.steps} onChange={(n) => set({ steps: n })} decimals={false} />
        <NumField label="Sleep last night" unit="h" value={d?.sleep} onChange={(n) => set({ sleep: n })} />
      </div>
      <div>
        <div className="row between">
          <span className="label">Water</span>
          <span className="sg">{d?.water ?? 0} oz <span className="muted small" style={{ fontWeight: 500 }}>of 128</span></span>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          {[8, 16, 32].map((n) => (
            <button key={n} className="btn ghost sm grow" onClick={() => set({ water: (d?.water ?? 0) + n })}>+{n} oz</button>
          ))}
          <button className="btn ghost sm" aria-label="Reset water" onClick={() => set({ water: 0 })}>Reset</button>
        </div>
      </div>
      <button className="btn ghost block" aria-pressed={!!d?.walk} onClick={() => set({ walk: !d?.walk })}>
        {d?.walk ? <><Icon name="check" size={18} /> Incline walk done</> : 'Mark incline walk done'}
      </button>
      <label className="field">
        <span>Pain or issues</span>
        <input className="input text" value={d?.pain ?? ''} onChange={(e) => set({ pain: e.target.value })} placeholder="None" />
      </label>
      <SheetActions><button className="btn primary block" onClick={onClose}>Done</button></SheetActions>
    </Sheet>
  );
}
