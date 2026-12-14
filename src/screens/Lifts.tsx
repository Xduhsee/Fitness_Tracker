import { useMemo, useState } from 'react';
import { Confirm, Header, Icon, LineChart } from '../components/ui';
import { liftHistory, sessionVolume } from '../lib/calc';
import { diffDays, fmtLong, fmtShort } from '../lib/dates';
import { fmtSets, mmss } from '../lib/session';
import { actions, useStore } from '../lib/store';

export function Lifts({ onBack }: { onBack: () => void }) {
  const s = useStore();
  const [tab, setTab] = useState<'lifts' | 'sessions'>('lifts');
  const [sel, setSel] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const hist = useMemo(() => liftHistory(s.sessions.filter((x) => x.finishedAt)), [s.sessions]);
  const lifts = [...hist.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  const sessions = s.sessions.filter((x) => x.finishedAt).sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);

  const cur = sel ? hist.get(sel) : undefined;

  return (
    <div className="stack">
      <Header
        kicker="Lift history"
        title="History"
        right={
          <button className="btn ghost sm" onClick={onBack}>
            <Icon name="back" size={16} /> Back
          </button>
        }
      />
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'lifts'} onClick={() => setTab('lifts')}>Lifts &amp; PRs</button>
        <button role="tab" aria-selected={tab === 'sessions'} onClick={() => setTab('sessions')}>Sessions</button>
      </div>

      {tab === 'lifts' && !cur && (
        <div className="card tight">
          {lifts.length === 0 && <p className="small muted" style={{ padding: '8px 0' }}>Finish a workout and your lifts show up here with a progress chart.</p>}
          {lifts.map(([k, l]) => {
            const best = l.points.reduce((a, b) => (b.e1rm > a.e1rm ? b : a));
            return (
              <button key={k} className="listrow" style={{ width: '100%', background: 'none', border: 0, borderBottom: '1px solid var(--line)', textAlign: 'left', padding: 0 }} onClick={() => setSel(k)}>
                <span className="grow" style={{ padding: '8px 0' }}>
                  <span style={{ fontWeight: 500 }}>{l.name}</span>
                  <span className="small muted" style={{ display: 'block' }}>{l.points.length} sessions · best {best.lb}×{best.reps}</span>
                </span>
                <span className="sg purple">{best.e1rm} <span className="small muted" style={{ fontWeight: 500 }}>e1RM</span></span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'lifts' && cur && (() => {
        const t0 = cur.points[0].date;
        const series = cur.points.map((p) => ({ x: diffDays(p.date, t0), y: p.e1rm }));
        const best = cur.points.reduce((a, b) => (b.e1rm > a.e1rm ? b : a));
        return (
          <>
            <div className="row between">
              <h2 className="sg" style={{ fontSize: 22 }}>{cur.name}</h2>
              <button className="link" onClick={() => setSel(null)}>All lifts</button>
            </div>
            <div className="card">
              <div className="small muted" style={{ marginBottom: 6 }}>Estimated one-rep max from your best set each session</div>
              <LineChart avg={series.length > 1 ? series : undefined} daily={series} ariaLabel={`${cur.name} estimated one-rep max over time`} xLabels={[fmtShort(t0), fmtShort(cur.points[cur.points.length - 1].date)]} unit="" />
              <p className="small body">PR: <span className="green sg">{best.lb} × {best.reps}</span> on {fmtShort(best.date)} (e1RM {best.e1rm})</p>
            </div>
            <div className="card tight">
              {cur.points.slice().reverse().map((p) => (
                <div key={p.sessionId} className="listrow">
                  <span>{fmtShort(p.date)}</span>
                  <span className="sg">{p.lb} × {p.reps}</span>
                  <span className="small muted">e1RM {p.e1rm}</span>
                </div>
              ))}
            </div>
          </>
        );
      })()}

      {tab === 'sessions' && (
        <div className="stack">
          {sessions.length === 0 && <div className="card"><p className="small muted">No finished workouts yet.</p></div>}
          {sessions.map((x) => (
            <details key={x.id} className="card tight">
              <summary>
                <span className="grow">
                  <span style={{ fontWeight: 600 }}>{x.title}</span>
                  <span className="small muted" style={{ display: 'block' }}>{fmtLong(x.date)} · {sessionVolume(x).toLocaleString()} lb · {mmss((x.finishedAt ?? x.startedAt) - x.startedAt)}</span>
                </span>
              </summary>
              <div className="stack" style={{ gap: 6, paddingBottom: 8 }}>
                {x.exercises.filter((e) => e.sets.some((t) => t.done)).map((e, i) => (
                  <div key={i} className="small">
                    <span style={{ fontWeight: 600 }}>{e.version ?? e.name}</span> <span className="muted">{fmtSets(e.sets.filter((t) => t.done))}</span>
                  </div>
                ))}
                {x.note && <div className="small body">Note: {x.note}</div>}
                <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setDel(x.id)}>Delete session</button>
              </div>
            </details>
          ))}
        </div>
      )}
      {del && (
        <Confirm
          title="Delete this session?"
          body="Its sets are removed from your history and PRs. This can't be undone."
          action="Delete"
          onNo={() => setDel(null)}
          onYes={() => {
            actions.deleteSession(del);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
