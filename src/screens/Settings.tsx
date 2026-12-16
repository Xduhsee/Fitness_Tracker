import { useEffect, useRef, useState } from 'react';
import { VersionCard } from '../components/Version';
import { ProgramLoader } from '../components/ProgramLoader';
import { Confirm, Header, Icon, NumField, Sheet, SheetActions, toast } from '../components/ui';
import { download, exportAll, exportCsv, importAll } from '../lib/backup';
import { DOW_SHORT, fmtShort } from '../lib/dates';
import { BUILTIN, getProgram, hasProgram, type Program } from '../lib/plan';
import { NO_PROGRAM, programToFile } from '../lib/program';
import { clearPhotos } from '../lib/photos';
import { actions, requestPersistence, saveError, useStore } from '../lib/store';
import { kcalOf, type Macro } from '../lib/types';

export function Settings({ onBack }: { onBack: () => void }) {
  const s = useStore();
  const { settings: st } = s;
  const file = useRef<HTMLInputElement>(null);
  const [withPhotos, setWithPhotos] = useState(true);
  const [wipe, setWipe] = useState(false);
  const [newProgram, setNewProgram] = useState<Program | null | 'builtin' | 'none'>(null);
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
              <span style={{ fontWeight: 600 }}>{k === 'train' ? 'Training days' : 'Rest days'}</span>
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
        <div className="label">Training program</div>
        <div>
          <div className="sg" style={{ fontSize: 18 }}>{getProgram().name}</div>
          <p className="small muted">
            {hasProgram()
              ? `${getProgram().weeks.length} weeks · ${getProgram().days.map((d) => `${DOW_SHORT[d.dow]} ${d.title}`).join(', ')}${getProgram().author ? ` · by ${getProgram().author}` : ''}`
              : 'No program loaded. Log free workouts or import one below.'}
          </p>
        </div>
        <ProgramLoader onLoad={(p) => setNewProgram(p)} />
        {hasProgram() && (
          <button className="btn ghost block" onClick={() => download(`program-${getProgram().name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, JSON.stringify(programToFile(getProgram()), null, 2))}>
            <Icon name="download" size={18} /> Export this program
          </button>
        )}
        {s.program && <button className="btn ghost block" onClick={() => setNewProgram('builtin')}>Switch back to the built-in {BUILTIN.name}</button>}
        {hasProgram() && <button className="btn ghost block" onClick={() => setNewProgram('none')}>Remove the program</button>}
        <label className="row small body" style={{ minHeight: 44 }}>
          <input type="checkbox" checked={st.conditioning !== false} onChange={(e) => actions.setSettings({ conditioning: e.target.checked })} style={{ width: 22, height: 22, accentColor: '#39FF14' }} /> Show the incline walk and Friday PT cards
        </label>
        <p className="small muted">Changing the program never touches your logged workouts, weights or food.</p>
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
        <div className="label">Start fresh</div>
        <p className="small body">Clears every weight, meal, workout and photo on this phone and runs setup again. Use it before handing this app to someone else. Nothing is erased until you confirm.</p>
        <button className="btn danger block" onClick={() => setWipe(true)}>Start fresh…</button>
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
      {newProgram !== null && (
        <Confirm
          title="Change the program?"
          body={`${newProgram === 'builtin' ? `Switch to the built-in ${BUILTIN.name}` : newProgram === 'none' ? 'Remove the program' : `Use "${newProgram.name}" (${newProgram.weeks.length} weeks, ${newProgram.days.length} days a week)`}. Your logged workouts stay. The plan, weeks and today's session follow the new program from now on.`}
          action="Change"
          onNo={() => setNewProgram(null)}
          onYes={() => {
            actions.setProgramData(newProgram === 'builtin' ? undefined : newProgram === 'none' ? NO_PROGRAM : newProgram);
            setNewProgram(null);
            toast('Program changed');
          }}
        />
      )}
      {wipe && <StartFresh onClose={() => setWipe(false)} />}
    </div>
  );
}

function StartFresh({ onClose }: { onClose: () => void }) {
  const [backedUp, setBackedUp] = useState(false);
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = backedUp || skip;
  return (
    <Sheet title="Start fresh?" onClose={onClose}>
      <p className="body">Every weight, meal, workout, measurement, saved food and photo is removed from this phone, and setup starts over. This can't be undone, so keep a backup if the data is yours.</p>
      <button className="btn primary block" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await exportAll(true); setBackedUp(true); toast('Backup saved to your downloads'); } catch { toast('The backup failed. Try again.'); } finally { setBusy(false); }
      }}>
        <Icon name="download" size={18} /> {backedUp ? 'Backup saved. Download again' : 'Download a backup first'}
      </button>
      {!backedUp && (
        <label className="row small body" style={{ minHeight: 44 }}>
          <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#39FF14' }} /> Skip the backup. I don't need this data.
        </label>
      )}
      <SheetActions>
        <div className="row">
          <button className="btn ghost grow" onClick={onClose}>Cancel</button>
          <button className="btn danger grow" disabled={!ready || busy} onClick={async () => {
            await clearPhotos().catch(() => undefined);
            ['ft.off.s', 'ft.off.b'].forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
            actions.wipe();
            toast('Cleared. Setup is next.');
          }}>Erase everything</button>
        </div>
      </SheetActions>
    </Sheet>
  );
}
