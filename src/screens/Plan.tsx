import { useState } from 'react';
import { Header } from '../components/ui';
import { addDays, DOW_SHORT, fmtLong, fmtShort } from '../lib/dates';
import { DAYS, getProgram, hasProgram, programWeeks, targetsFor, weekInfo, weekNumber, weekStart } from '../lib/plan';
import { canRest, scheduleFor } from '../lib/schedule';
import { RestSheet } from '../components/Rest';
import { useStore } from '../lib/store';
import { kcalOf } from '../lib/types';

function mainSummary(rows: { reps: string; pct: number }[]): string {
  const out: string[] = [];
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j + 1 < rows.length && rows[j + 1].reps === rows[i].reps && rows[j + 1].pct === rows[i].pct) j++;
    const n = j - i + 1;
    out.push(`${n} × ${rows[i].reps}${rows[i].pct < 100 ? ` at ${rows[i].pct}% of top weight` : ''}`);
    i = j + 1;
  }
  return out.join(', then ');
}

export function Plan({ today }: { today: string }) {
  const s = useStore();
  const { programStart, targets } = s.settings;
  const cur = weekNumber(programStart, today);
  const nWeeks = programWeeks();
  const [sel, setSel] = useState<number>(cur >= 1 && cur <= nWeeks ? cur : 1);
  const w = weekInfo(sel);
  const start = weekStart(programStart, sel);
  const end = addDays(start, 6);
  const sch = scheduleFor(s, start);
  const [restFor, setRestFor] = useState<null | { date: string; on: boolean }>(null);

  if (!hasProgram() || !w) {
    return (
      <div className="stack">
        <Header kicker="No program loaded" title="Plan" />
        <div className="card stack">
          <p className="body">There is no training program yet. Log workouts as free sessions on the Train tab, or import a program file from Settings.</p>
        </div>
        <div className="grid2">
          {(['train', 'rest'] as const).map((k) => (
            <div key={k} className="tile">
              <div className="label">{k === 'train' ? 'Training days' : 'Rest days'}</div>
              <div className="v">{kcalOf(targets[k]).toLocaleString()}</div>
              <div className="small muted">{targets[k].p}P · {targets[k].c}C · {targets[k].f}F</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <Header kicker={`${getProgram().name} · ${fmtShort(programStart)} to ${fmtShort(addDays(programStart, nWeeks * 7 - 1))}`} title="Plan" right={<span className="chip">{nWeeks} weeks</span>} />

      <div className="grid2" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} role="group" aria-label="Weeks">
        {Array.from({ length: nWeeks }, (_, i) => i + 1).map((n) => {
          const wi = weekInfo(n)!;
          const kind = n === cur ? 'now' : wi.kind === 'build' ? '' : wi.kind;
          return (
            <button key={n} className={`wk ${kind}`} aria-pressed={sel === n} aria-label={`Week ${n}, ${fmtShort(weekStart(programStart, n))}, ${wi.label}`} onClick={() => setSel(n)}>
              <span className="sg" style={{ fontSize: 16, color: n === cur ? 'var(--green)' : 'var(--text)' }}>W{n}</span>
              <span>
                <span className="small muted" style={{ display: 'block' }}>{fmtShort(weekStart(programStart, n))}</span>
                <span style={{ fontSize: 11, color: 'var(--body)', lineHeight: 1.25, display: 'block' }}>{wi.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="row small body" style={{ gap: 14, flexWrap: 'wrap' }}>
        <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: 'rgba(57,255,20,.25)', border: '1px solid #39FF14' }} />Now</span>
        <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: '#121216', border: '1px solid #3a3a44' }} />Build</span>
        <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: 'rgba(176,38,255,.35)', border: '1px solid #B026FF' }} />Deload</span>
        <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: '#1b1b21', border: '1px solid #f2f2f5' }} />Retest</span>
      </div>

      <div className="card">
        <div className="row between">
          <div>
            <div className="label">Week {sel} · block {w.block}</div>
            <div className="sg" style={{ fontSize: 20 }}>{fmtShort(start)} to {fmtShort(end)}</div>
          </div>
          {w.left && <span className="chip">{w.left} left</span>}
        </div>
        <p className="small body" style={{ margin: '8px 0' }}>{w.blurb}</p>
        {w.main.length > 0 && <div className="small muted">Main lifts: {mainSummary(w.main)}</div>}
      </div>

      <div className="card tight">
        <div className="row between" style={{ paddingTop: 4 }}>
          <div className="label">Days this week</div>
          {sch && <span className="small muted">Tap a day to take it off</span>}
        </div>
        {sch?.slots.map((slot, i) => {
          const title = slot.key ? DAYS.find((d) => d.key === slot.key)!.title : null;
          const done = slot.key ? s.sessions.find((x) => x.dayKey === slot.key && x.date >= start && x.date <= end && x.finishedAt) : undefined;
          const isToday = slot.date === today;
          const tappable = slot.rest || canRest(s, slot.date);
          return (
            <button
              key={slot.date}
              className="listrow"
              disabled={!tappable}
              aria-label={`${DOW_SHORT[i]} ${fmtShort(slot.date)}: ${slot.rest ? 'rest day taken' : title ?? 'rest'}${slot.moved ? ', moved' : ''}`}
              onClick={() => setRestFor({ date: slot.date, on: !slot.rest })}
              style={{ width: '100%', background: isToday ? '#17171d' : 'none', border: 0, borderBottom: '1px solid var(--line)', borderRadius: isToday ? 10 : 0, padding: isToday ? '0 8px' : 0, textAlign: 'left', color: 'inherit' }}
            >
              <span className="sg" style={{ width: 40, fontSize: 13, color: done || !title ? 'var(--muted)' : 'var(--text)' }}>{DOW_SHORT[i].toUpperCase()}</span>
              <span className="grow" style={{ color: done || !title ? 'var(--muted)' : 'var(--text)', fontSize: 14 }}>
                {slot.rest ? 'Rest day (taken)' : title ?? (i < 5 ? 'Rest' : 'Rest')}
                {slot.moved && <span className="small purple"> · moved</span>}
              </span>
              {done && <span className="green small" aria-label="Completed">Done</span>}
              {isToday && !done && <span className="green small" style={{ fontWeight: 700, letterSpacing: '.08em' }}>TODAY</span>}
            </button>
          );
        })}
        {sch && sch.dropped.length > 0 && (
          <p className="small red" style={{ padding: '8px 0' }}>Skipped this week: {sch.dropped.map((k) => DAYS.find((d) => d.key === k)!.title).join(', ')}.</p>
        )}
      </div>

      <div className="grid2">
        {(['train', 'rest'] as const).map((k) => {
          const t = targetsFor(addDays(start, k === 'train' ? 0 : 5), targets, programStart);
          return (
            <div key={k} className="tile">
              <div className="label">{k === 'train' ? 'Training days' : 'Rest days'}</div>
              <div className="v">{kcalOf(t).toLocaleString()}</div>
              <div className="small muted">{t.p}P · {t.c}C · {t.f}F</div>
            </div>
          );
        })}
      </div>
      {w.dietBreak && <p className="small purple">Diet break: carbs are +75 g on every day this week.</p>}

      {restFor && <RestSheet date={restFor.date} on={restFor.on} onClose={() => setRestFor(null)} />}

      <p className="small muted">Sessions: {DAYS.map((d) => `${DOW_SHORT[d.dow]} ${d.title}`).join(', ')}. Weigh in every morning and send the Saturday check-in. {sel === cur ? `Today is ${fmtLong(today)}.` : ''}</p>
    </div>
  );
}
