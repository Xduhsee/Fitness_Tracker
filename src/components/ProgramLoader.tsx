import { useRef, useState } from 'react';
import { download } from '../lib/backup';
import type { Program } from '../lib/plan';
import { parseProgramText, templateFile } from '../lib/program';
import { Icon } from './ui';

/** Load a program from a file or pasted text. Reports problems in plain words. */
export function ProgramLoader({ onLoad }: { onLoad: (p: Program) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const take = (src: string) => {
    const r = parseProgramText(src);
    if (r.program) {
      setErrors([]);
      setPaste(false);
      setText('');
      onLoad(r.program);
    } else setErrors(r.errors);
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <input
        ref={file}
        type="file"
        accept="application/json,.json,text/plain"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) take(await f.text());
        }}
      />
      <button className="btn ghost block" onClick={() => file.current?.click()}><Icon name="upload" size={18} /> Import a program file</button>
      <button className="btn ghost block" aria-expanded={paste} onClick={() => setPaste((p) => !p)}>Paste program text</button>
      {paste && (
        <>
          <textarea className="input" style={{ minHeight: 140, padding: 12, fontFamily: 'monospace', fontSize: 13 }} aria-label="Program text" placeholder='{"format": "ft-program/1", ...}' value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn primary block" disabled={!text.trim()} onClick={() => take(text)}>Load program</button>
        </>
      )}
      {errors.length > 0 && (
        <div role="alert" className="small red" style={{ display: 'grid', gap: 4 }}>
          <b>This program can't be loaded:</b>
          {errors.slice(0, 6).map((e, i) => <span key={i}>{e}</span>)}
          {errors.length > 6 && <span>…and {errors.length - 6} more.</span>}
        </div>
      )}
      <button className="link" style={{ justifySelf: 'start' }} onClick={() => download('program-template.json', JSON.stringify(templateFile(), null, 2))}>
        Download a blank template for a coach to fill in
      </button>
    </div>
  );
}
