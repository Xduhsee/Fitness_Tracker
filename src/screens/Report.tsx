import { useState } from 'react';
import { Header, Icon, Tile, toast } from '../components/ui';
import { buildReport, lastSaturday, reportText } from '../lib/calc';
import { fmtShort } from '../lib/dates';
import { useStore } from '../lib/store';

export function Report({ today, onBack }: { today: string; onBack: () => void }) {
  const s = useStore();
  const sat = lastSaturday(today);
  const [end, setEnd] = useState(sat);
  const r = buildReport(s, end);
  const text = reportText(r);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied. Paste it into your message.');
    } catch {
      toast("Couldn't copy. Select the text below instead.");
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Check-in', text });
        return;
      } catch {
        /* cancelled */
      }
    }
    copy();
  };

  return (
    <div className="stack">
      <Header kicker={`Seven days to ${fmtShort(end)}`} title="Check-in" right={<button className="btn ghost sm" onClick={onBack}><Icon name="back" size={16} /> Back</button>} />
      <div className="seg" role="group" aria-label="Period">
        <button aria-pressed={end === sat} onClick={() => setEnd(sat)}>To {fmtShort(sat)}</button>
        <button aria-pressed={end === today && today !== sat} onClick={() => setEnd(today)}>To today</button>
      </div>

      <div className="grid2">
        <Tile label="Avg weight" value={r.avgWeight !== undefined ? `${r.avgWeight.toFixed(1)} lb` : '–'} sub={r.weightDelta !== undefined ? `${r.weightDelta > 0 ? '+' : ''}${r.weightDelta} vs last week` : 'need 2 weeks'} />
        <Tile label="Waist" value={r.waist ? `${r.waist} in` : '–'} sub={r.waistChange !== undefined ? `${r.waistChange > 0 ? '+' : ''}${r.waistChange} vs last` : 'log it Saturday'} />
        <Tile label="Avg calories" value={r.avgKcal?.toLocaleString() ?? '–'} sub={`${r.loggedDays}/7 days logged`} />
        <Tile label="Protein on target" value={`${r.proteinDays} / ${r.loggedDays || 7}`} sub="days" />
        <Tile label="Sessions" value={`${r.sessions} / 5`} sub="completed" />
        <Tile label="Sleep" value={r.sleep ? `${r.sleep} h` : '–'} sub="average" />
      </div>

      <div className="card tight">
        <div className="label" style={{ paddingBottom: 4 }}>Top sets this week</div>
        {r.topSets.length === 0 && <p className="small muted" style={{ padding: '6px 0' }}>Finish a workout with a main lift to see it here.</p>}
        {r.topSets.map((t) => (
          <div key={t.name} className="listrow">
            <span style={{ fontSize: 14 }}>{t.name}</span>
            <span className="small body"><span className="sg" style={{ color: 'var(--text)' }}>{t.lb} × {t.reps}</span>{t.left !== undefined ? ` · ${t.left} left` : ''}</span>
          </div>
        ))}
      </div>

      <div className="card tight row between">
        <div>
          {s.settings.conditioning !== false && (
            <>
              <div className="label">Friday extras</div>
              <div style={{ fontSize: 14, marginTop: 4 }}>{r.pt ? `${r.pt.extraSets} sets · ${r.pt.extraMin} min` : 'None logged'}</div>
            </>
          )}
        </div>
        <div className="small muted" style={{ textAlign: 'right' }}>Pain or issues<br />{r.pain.length ? r.pain.join('; ') : 'None reported'}</div>
      </div>

      <details className="card tight">
        <summary className="label">Message preview</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, color: 'var(--body)', margin: '4px 0 8px' }}>{text}</pre>
      </details>

      <div className="row">
        <button className="btn primary grow" onClick={copy}><Icon name="copy" size={18} /> Copy report</button>
        <button className="btn purple grow" onClick={share}>Share</button>
      </div>
    </div>
  );
}
