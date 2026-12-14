import { useMemo, useState } from 'react';
import { Header, Icon, Legend, LineChart, NumField, Sheet, Tile, toast, type Series, SheetActions } from '../components/ui';
import { avg7, calibration, retarget, r0, r1, weeklyAvgKcal, weekDelta, weightOn } from '../lib/calc';
import { addDays, diffDays, fmtLong, fmtShort } from '../lib/dates';
import { actions, useStore } from '../lib/store';

type Range = 14 | 30 | 90 | 0;

export function Weight({ today, go }: { today: string; go: (v: 'report' | 'photos') => void }) {
  const s = useStore();
  const [range, setRange] = useState<Range>(30);
  const [logging, setLogging] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [cal, setCal] = useState(false);

  const ws = s.weights;
  const todayW = weightOn(ws, today);
  const latest = ws[ws.length - 1];
  const a7 = avg7(ws, today);
  const delta = weekDelta(ws, today);
  const { goalLb, goalDate } = s.settings;

  const from = range === 0 ? (ws[0]?.date ?? today) : addDays(today, -(range - 1));
  const inRange = ws.filter((w) => w.date >= from);
  const t0 = inRange[0]?.date ?? from;

  const { daily, avg, target } = useMemo(() => {
    const daily: Series = inRange.map((w) => ({ x: diffDays(w.date, t0), y: w.lb }));
    const avg: Series = inRange
      .map((w) => ({ w, a: avg7(ws, w.date) }))
      .filter((x): x is { w: typeof x.w; a: number } => x.a !== undefined)
      .map((x) => ({ x: diffDays(x.w.date, t0), y: r1(x.a) }));
    // Target pace: from the first 7-day average toward the goal on the goal date, 0.5-0.75 lb a week.
    let target: Series = [];
    const first = ws[0];
    if (first && avg.length) {
      const startAvg = avg7(ws, addDays(first.date, 6)) ?? first.lb;
      const totalDays = diffDays(goalDate, first.date);
      const pace = totalDays > 0 ? (startAvg - goalLb) / totalDays : 0;
      const yAt = (d: string) => Math.max(goalLb, startAvg - pace * diffDays(d, first.date));
      target = [{ x: diffDays(inRange[0].date, t0), y: yAt(inRange[0].date) }, { x: diffDays(addDays(today, 0), t0), y: yAt(today) }];
    }
    return { daily, avg, target };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws, range, today, goalLb, goalDate]);

  const meas = s.meas[s.meas.length - 1];
  const toGo = a7 !== undefined ? r1(a7 - goalLb) : undefined;
  const startW = ws[0] ? (avg7(ws, addDays(ws[0].date, 6)) ?? ws[0].lb) : undefined;
  const prog = startW && a7 !== undefined && startW > goalLb ? Math.max(0, Math.min(100, ((startW - a7) / (startW - goalLb)) * 100)) : 0;
  const rate = delta;
  const status = rate === undefined ? undefined : rate <= -0.45 && rate >= -1.2 ? 'on' : rate > -0.3 ? 'slow' : rate < -1.2 ? 'fast' : 'ok';

  return (
    <div className="stack">
      <Header kicker="Daily · morning" title="Weight" right={<span className="chip gray">{ws.length} {ws.length === 1 ? 'weigh-in' : 'weigh-ins'}</span>} />

      <div className="card row between">
        <div>
          <div className="label">{todayW !== undefined ? 'Today' : 'Latest'}</div>
          <div className="sg" style={{ fontSize: 48, lineHeight: 1.05, marginTop: 2 }}>
            {(todayW ?? latest?.lb)?.toFixed(1) ?? '–'} <span className="muted" style={{ fontSize: 16, fontWeight: 500 }}>lb</span>
          </div>
          {todayW === undefined && latest && <div className="small muted">{fmtShort(latest.date)}</div>}
        </div>
        <div className="stack" style={{ alignItems: 'flex-end', gap: 8 }}>
          <div className="small muted">7-day avg {a7 !== undefined ? r1(a7).toFixed(1) : '–'} lb</div>
          {status && <span className={`chip ${status === 'on' ? 'green' : status === 'fast' ? 'red' : ''}`}>{status === 'on' ? 'On pace' : status === 'slow' ? 'Slow' : status === 'fast' ? 'Too fast' : 'Close'}</span>}
          {delta !== undefined && <div className="small muted">{delta > 0 ? '+' : ''}{r1(delta)} lb vs last week</div>}
        </div>
      </div>

      <div className="card" style={{ padding: 12 }}>
        <div className="seg" style={{ marginBottom: 10 }} role="group" aria-label="Chart range">
          {([[14, '2 wk'], [30, '30 d'], [90, '90 d'], [0, 'All']] as [Range, string][]).map(([r, l]) => (
            <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{l}</button>
          ))}
        </div>
        <Legend items={[{ color: '#8A8A98', label: 'Daily', kind: 'dot' }, { color: '#39FF14', label: '7-day average' }, { color: '#B026FF', label: 'Target pace', kind: 'dash' }]} />
        <LineChart daily={daily} avg={avg} target={target} xLabels={inRange.length > 1 ? [fmtShort(inRange[0].date), fmtShort(inRange[inRange.length - 1].date)] : undefined} ariaLabel="Daily weight, 7-day average and target pace" />
      </div>

      <div className="grid3">
        <Tile label="Waist" value={meas?.waist ? `${meas.waist} in` : '–'} sub={meas ? fmtShort(meas.date) : 'not logged'} onClick={() => setMeasuring(true)} />
        <Tile label="Chest" value={meas?.chest ? `${meas.chest} in` : '–'} sub={meas ? fmtShort(meas.date) : 'not logged'} onClick={() => setMeasuring(true)} />
        <Tile label="Arm" value={meas?.arm ? `${meas.arm} in` : '–'} sub={meas ? fmtShort(meas.date) : 'not logged'} onClick={() => setMeasuring(true)} />
      </div>

      <div className="card tight">
        <div className="row between small">
          <span className="label">Goal {goalLb} lb · {fmtShort(goalDate)}</span>
          <span className="purple">{toGo !== undefined ? (toGo > 0 ? `${toGo} lb to go` : 'Goal reached') : 'Log weight to track'}</span>
        </div>
        <div className="bar" style={{ marginTop: 10 }} aria-hidden="true"><i style={{ width: `${prog}%`, background: '#B026FF' }} /></div>
      </div>

      <div className="row">
        <button className="btn primary grow" onClick={() => setLogging(true)}>Log weigh-in</button>
        <button className="btn purple grow" onClick={() => go('report')}>Check-in report</button>
      </div>
      <div className="row">
        <button className="btn ghost grow sm" onClick={() => go('photos')}><Icon name="camera" size={18} /> Photos</button>
        <button className="btn ghost grow sm" onClick={() => setCal(true)}>Calories reset</button>
      </div>

      {ws.length > 0 && (
        <details className="card tight">
          <summary className="label">All weigh-ins</summary>
          <div>
            {ws.slice().reverse().slice(0, 60).map((w) => (
              <div key={w.date} className="listrow">
                <span>{fmtLong(w.date)}</span>
                <span className="sg">{w.lb.toFixed(1)}</span>
                <button className="icon-btn" aria-label={`Delete ${w.date}`} onClick={() => actions.deleteWeight(w.date)}><Icon name="trash" size={18} /></button>
              </div>
            ))}
          </div>
        </details>
      )}

      {logging && <LogWeight today={today} onClose={() => setLogging(false)} />}
      {measuring && <LogMeas today={today} onClose={() => setMeasuring(false)} />}
      {cal && <Calibrate today={today} onClose={() => setCal(false)} />}
    </div>
  );
}

export function LogWeight({ today, onClose }: { today: string; onClose: () => void }) {
  const s = useStore();
  const [date, setDate] = useState(today);
  const [lb, setLb] = useState<number | undefined>(weightOn(s.weights, today) ?? s.weights[s.weights.length - 1]?.lb);
  return (
    <Sheet title="Log weigh-in" onClose={onClose}>
      <NumField label="Weight" unit="lb" value={lb} onChange={setLb} autoFocus />
      <label className="field">
        <span>Date</span>
        <input className="input text" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      </label>
      {lb !== undefined && (lb < 60 || lb > 700) && <p className="small red">That doesn't look like pounds.</p>}
      <SheetActions>
        <button
          className="btn primary block"
          disabled={!lb || lb < 60 || lb > 700}
          onClick={() => {
            actions.logWeight(date, r1(lb!));
            toast('Weight saved');
            onClose();
          }}
        >
          Save weigh-in
        </button>
      </SheetActions>
    </Sheet>
  );
}

function LogMeas({ today, onClose }: { today: string; onClose: () => void }) {
  const s = useStore();
  const last = s.meas[s.meas.length - 1];
  const [waist, setWaist] = useState<number | undefined>(last?.waist);
  const [chest, setChest] = useState<number | undefined>(last?.chest);
  const [arm, setArm] = useState<number | undefined>(last?.arm);
  return (
    <Sheet title="Measurements" onClose={onClose}>
      <p className="small muted">Waist at the navel, same time of day, relaxed. Inches.</p>
      <div className="grid3">
        <NumField label="Waist" unit="in" value={waist} onChange={setWaist} />
        <NumField label="Chest" unit="in" value={chest} onChange={setChest} />
        <NumField label="Arm" unit="in" value={arm} onChange={setArm} />
      </div>
      <SheetActions>
        <button
          className="btn primary block"
          disabled={!waist && !chest && !arm}
          onClick={() => {
            actions.logMeas({ date: today, waist, chest, arm });
            toast('Measurements saved');
            onClose();
          }}
        >
          Save for {fmtShort(today)}
        </button>
      </SheetActions>
    </Sheet>
  );
}

function Calibrate({ today, onClose }: { today: string; onClose: () => void }) {
  const s = useStore();
  const c = calibration(s, today);
  const { resetDate } = s.settings;
  const t = s.settings.targets;
  const avgNow = weeklyAvgKcal(t);
  const next = c.suggested ? retarget(s.settings, c.suggested) : undefined;
  const nextAvg = next ? weeklyAvgKcal(next) : undefined;
  const belowFloor = nextAvg !== undefined && nextAvg < s.settings.calorieFloor;
  return (
    <Sheet title="Calories reset" onClose={onClose}>
      <p className="small body">
        Calibration runs {fmtShort(s.settings.calStart)} to {fmtShort(resetDate)}. Maintenance = average intake + 500 × pounds lost per week. Targets then drop to about 300 kcal under it.
      </p>
      <div className="grid2">
        <div className="tile"><div className="label">Avg intake</div><div className="v">{c.avgKcal ? r0(c.avgKcal).toLocaleString() : '–'}</div><div className="small muted">{c.days} days logged</div></div>
        <div className="tile"><div className="label">Weight trend</div><div className="v">{c.slope !== undefined ? `${c.slope > 0 ? '+' : ''}${r1(c.slope)}` : '–'}</div><div className="small muted">lb per week</div></div>
        <div className="tile"><div className="label">Maintenance</div><div className="v green">{c.maintenance?.toLocaleString() ?? '–'}</div><div className="small muted">kcal a day</div></div>
        <div className="tile"><div className="label">New target</div><div className="v purple">{c.suggested?.toLocaleString() ?? '–'}</div><div className="small muted">weekly average</div></div>
      </div>
      {!c.ready && <p className="small muted">{c.reason}</p>}
      {c.ready && next && (
        <div className="card tight small body">
          Current weekly average {avgNow.toLocaleString()} kcal. Applying shifts carbs only:
          <div className="sg" style={{ marginTop: 4 }}>
            Training {t.train.c} → {next.train.c} g · Rest {t.rest.c} → {next.rest.c} g
          </div>
          {belowFloor && <p className="red" style={{ marginTop: 6 }}>That lands under your {s.settings.calorieFloor.toLocaleString()} kcal floor. Eat at the floor and send me the numbers.</p>}
        </div>
      )}
      {s.settings.resetApplied && <p className="small muted">Last applied {fmtShort(s.settings.resetApplied)}.</p>}
      <SheetActions>
        <button
          className="btn primary block"
          disabled={!c.ready || !next || belowFloor || today < resetDate}
          onClick={() => {
            actions.setSettings({ targets: next!, resetApplied: today });
            toast('Targets updated');
            onClose();
          }}
        >
          {today < resetDate ? `Available on ${fmtShort(resetDate)}` : 'Apply new targets'}
        </button>
      </SheetActions>
    </Sheet>
  );
}

