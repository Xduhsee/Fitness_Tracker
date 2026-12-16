import { useCallback, useEffect, useRef, useState } from 'react';
import { Confirm, Header, Icon, toast } from '../components/ui';
import { fmtLong } from '../lib/dates';
import { addPhoto, deletePhoto, getPhotoBlob, listPhotos } from '../lib/photos';
import type { PhotoMeta } from '../lib/types';

function useUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    let dead = false;
    setUrl(undefined);
    if (id)
      getPhotoBlob(id).then((b) => {
        if (b && !dead) {
          u = URL.createObjectURL(b);
          setUrl(u);
        }
      });
    return () => {
      dead = true;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url;
}

function Thumb({ p, selected, onClick }: { p: PhotoMeta; selected: boolean; onClick: () => void }) {
  const url = useUrl(p.id);
  return (
    <button onClick={onClick} aria-pressed={selected} aria-label={`${p.label} photo from ${fmtLong(p.date)}`} style={{ padding: 0, border: selected ? '2px solid var(--green)' : '2px solid transparent', borderRadius: 14, background: 'none', position: 'relative' }}>
      {url ? <img className="photo" src={url} alt="" /> : <div className="photo" />}
      <span className="small" style={{ position: 'absolute', left: 8, bottom: 8, background: 'rgba(0,0,0,.65)', padding: '2px 8px', borderRadius: 8 }}>{p.label}</span>
    </button>
  );
}

function Big({ p }: { p: PhotoMeta }) {
  const url = useUrl(p.id);
  return (
    <div>
      {url ? <img className="photo" src={url} alt={`${p.label} photo from ${fmtLong(p.date)}`} /> : <div className="photo" />}
      <div className="small center muted" style={{ marginTop: 4 }}>{fmtLong(p.date)} · {p.label}</div>
    </div>
  );
}

export function Photos({ today, onBack }: { today: string; onBack: () => void }) {
  const [list, setList] = useState<PhotoMeta[]>([]);
  const [label, setLabel] = useState<PhotoMeta['label']>('Front');
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => listPhotos().then(setList).catch(() => setErr("Photo storage isn't available in this browser mode.")), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      await addPhoto(f, today, label);
      toast('Photo saved');
      await refresh();
    } catch {
      setErr("Couldn't save that photo.");
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };

  const pickTwo = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x.slice(-1), id]));
  const chosen = sel.map((id) => list.find((p) => p.id === id)).filter((p): p is PhotoMeta => !!p).sort((a, b) => a.date.localeCompare(b.date));
  const dates = [...new Set(list.map((p) => p.date))];

  return (
    <div className="stack">
      <Header kicker="Every 4 weeks" title="Photos" right={<button className="btn ghost sm" onClick={onBack}><Icon name="back" size={16} /> Back</button>} />

      <div className="card stack">
        <div className="pills" role="group" aria-label="Which shot">
          {(['Front', 'Side', 'Back'] as const).map((l) => (
            <button key={l} className="pill" aria-pressed={label === l} onClick={() => setLabel(l)}>{l}</button>
          ))}
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        <button className="btn primary block" disabled={busy} onClick={() => file.current?.click()}>
          <Icon name="camera" size={20} /> {busy ? 'Saving…' : `Add ${label.toLowerCase()} photo`}
        </button>
        <p className="small muted">Same spot, same light, same time of day, relaxed. Photos stay on this phone and are included if you back up with photos.</p>
        {err && <p className="small red" role="alert">{err}</p>}
      </div>

      {chosen.length === 2 && (
        <div className="card stack">
          <div className="label">Compare</div>
          <div className="grid2"><Big p={chosen[0]} /><Big p={chosen[1]} /></div>
        </div>
      )}
      {sel.length > 0 && (
        <div className="row">
          <span className="small muted grow">{sel.length === 1 ? 'Pick a second photo to compare.' : ''}</span>
          <button className="link" onClick={() => setSel([])}>Clear</button>
          <button className="link" style={{ color: 'var(--red)' }} onClick={() => setDel(true)}>Delete selected</button>
        </div>
      )}

      {!list.length && !err && <div className="card"><p className="small muted">No photos yet. Take your baseline now so your last week has something to beat.</p></div>}
      {dates.map((d) => (
        <div key={d}>
          <div className="label" style={{ marginBottom: 8 }}>{fmtLong(d)}</div>
          <div className="grid3">
            {list.filter((p) => p.date === d).map((p) => <Thumb key={p.id} p={p} selected={sel.includes(p.id)} onClick={() => pickTwo(p.id)} />)}
          </div>
        </div>
      ))}

      {del && (
        <Confirm
          title={`Delete ${sel.length} photo${sel.length > 1 ? 's' : ''}?`}
          body="They're removed from this phone for good unless you have a backup."
          action="Delete"
          onNo={() => setDel(false)}
          onYes={async () => {
            await Promise.all(sel.map(deletePhoto));
            setSel([]);
            setDel(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}
