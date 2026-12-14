import { useEffect, useRef, useState } from 'react';
import { VersionCard } from '../components/Version';
import { Confirm, Header, Icon, NumField, toast } from '../components/ui';
import { exportAll, exportCsv, importAll } from '../lib/backup';
import { fmtShort } from '../lib/dates';
import { clearPhotos } from '../lib/photos';
import { actions, requestPersistence, saveError, useStore } from '../lib/store';
import { kcalOf, type Macro } from '../lib/types';

export function Settings({ onBack }: { onBack: () => void }) {
  const s = useStore();
  const { settings: st } = s;
  const file = useRef<HTMLInputElement>(null);
  const [withPhotos, setWithPhotos] = useState(true);
  const [wipe, setWipe] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  const setMacro = (k: 'train' | 'rest', f: keyof Macro, n: number | undefined) =>
    actions.setSettings({ targets: { ...st.targets, [k]: { ...st.targets[k], [f]: n ?? 0 } } });

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast(ok);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <Header kicker="Fitness Tracker" title="Settings" right={<button className="btn ghost sm" onClick={onBack}><Icon name="back" size={16} /> Back</button>} />

      <div className="card stack">
        <div className="label">Daily macro targets</div>
        {(['train', 'rest'] as const).map((k) => (
          <div key={k} className="stack" style={{ gap: 8 }}>
            <div className="row between small">
              <span style={{ fontWeight: 600 }}>{k === 'train' ? 'Training days (Mon to Fri)' : 'Rest days (Sat, Sun)'}</span>
              <span className="purple sg">{kcalOf(st.targets[k]).toLocaleString()} kcal</span>
            </div>
            <div className="grid3">
              <NumField label="Protein" unit="g" value={st.targets[k].p} onChange={(n) => setMacro(k, 'p', n)} decimals={false} />
              <NumField label="Carbs" unit="g" value={st.targets[k].c} onChange={(n) => setMacro(k, 'c', n)} decimals={false} />
              <NumField label="Fat" unit="g" value={st.targets[k].f} onChange={(n) => setMacro(k, 'f', n)} decimals={false} />
            </div>
          </div>
        ))}
        <p className="small muted">Calories come from 4 / 4 / 9 per gram. Use the Calories reset on the Weight tab after calibration instead of guessing.</p>
      </div>

      <div className="card stack">
        <div className="label">Program</div>
        <div className="grid2">
          <label className="field"><span>Week 1 (Monday)</span><input className="input text" type="date" value={st.programStart} onChange={(e) => e.target.value && actions.setSettings({ programStart: e.target.value })} /></label>
          <label className="field"><span>Goal date</span><input className="input text" type="date" value={st.goalDate} onChange={(e) => e.target.value && actions.setSettings({ goalDate: e.target.value })} /></label>
          <label className="field"><span>Calibration starts</span><input className="input text" type="date" value={st.calStart} onChange={(e) => e.target.value && actions.setSettings({ calStart: e.target.value })} /></label>
          <label className="field"><span>Calorie reset on</span><input className="input text" type="date" value={st.resetDate} onChange={(e) => e.target.value && actions.setSettings({ resetDate: e.target.value })} /></label>
        </div>
        <NumField label="Goal weight" unit="lb" value={st.goalLb} onChange={(n) => n && actions.setSettings({ goalLb: n })} />
      </div>

      <div className="card stack">
        <div className="label">Backup</div>
        <p className="small body">Your data lives only on this phone. Clearing the browser, deleting the app or losing the phone loses it. Back up weekly.</p>
        <p className="small muted">{st.lastBackup ? `Last backup ${fmtShort(st.lastBackup)}.` : 'No backup yet.'}</p>
        <label className="row small body" style={{ minHeight: 44 }}>
          <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#39FF14' }} /> Include progress photos (bigger file)
        </label>
        <button className="btn primary block" disabled={busy} onClick={() => run(() => exportAll(withPhotos), 'Backup saved to your downloads')}><Icon name="download" size={18} /> Export backup</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { setPending(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        <button className="btn ghost block" disabled={busy} onClick={() => file.current?.click()}><Icon name="upload" size={18} /> Restore from backup</button>
        <button className="btn ghost block" onClick={() => { exportCsv(); toast('CSV files saved'); }}>Export CSV (weight, food, workouts)</button>
      </div>

      <div className="card stack">
        <div className="label">Install on your phone</div>
        <p className="small body"><b>iPhone:</b> open this page in Safari, tap Share, then Add to Home Screen.</p>
        <p className="small body"><b>Android:</b> open it in Chrome, tap the menu, then Install app.</p>
        <p className="small muted">Once installed it runs full screen and works with no signal. Only food search and barcode lookup need a connection.</p>
        <div className="row between small">
          <span className="body">Protected from automatic cleanup</span>
          {persisted === true ? <span className="green">Yes</span> : (
            <button className="link" onClick={async () => { const ok = await requestPersistence(); setPersisted(ok); toast(ok ? 'Storage protected' : 'The browser declined. Back up regularly.'); }}>
              {persisted === false ? 'Ask for it' : 'Unknown'}
            </button>
          )}
        </div>
        {saveError && <p className="small red" role="alert">The last save failed. Storage may be full. Export a backup now.</p>}
      </div>

      <div className="card stack">
        <div className="label">Danger zone</div>
        <button className="btn danger block" onClick={() => setWipe(true)}>Erase all data</button>
      </div>
      <VersionCard />
      <p className="small muted center">Food data from Open Food Facts</p>

      {pending && (
        <Confirm
          title="Restore this backup?"
          body={`${pending.name} will replace everything currently in the app. Export a backup first if you aren't sure.`}
          action="Replace"
          onNo={() => setPending(null)}
          onYes={() => {
            const f = pending;
            setPending(null);
            run(async () => { const r = await importAll(f); if (r.photos) toast(`Restored with ${r.photos} photos`); }, 'Backup restored');
          }}
        />
      )}
      {wipe && (
        <Confirm
          title="Erase everything?"
          body="Weights, food, workouts, measurements, saved foods and photos are removed from this phone. This can't be undone."
          action="Erase all"
          onNo={() => setWipe(false)}
          onYes={async () => {
            actions.wipe();
            await clearPhotos().catch(() => undefined);
            setWipe(false);
            toast('Everything erased');
          }}
        />
      )}
    </div>
  );
}
