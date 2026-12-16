import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// ---------------------------------------------------------------- icons

const PATHS: Record<string, ReactNode> = {
  today: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  train: <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />,
  food: <path d="M7 3v7a2 2 0 0 0 2 2v9M11 3v7M7 7h4M17 3c-2 2-3 5-3 8h3v10" />,
  weight: <><path d="M3 17l5-6 4 3 8-9" /><path d="M15 5h5v5" /></>,
  plan: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  check: <path d="M5 12l5 5 9-10" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  chev: <path d="M9 6l6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  scan: <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
  download: <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />,
  upload: <path d="M12 16V5m0 0L8 9m4-4l4 4M5 20h14" />,
  star: <path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />,
  bolt: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  swap: <path d="M7 7h12l-3-3M17 17H5l3 3" />,
};

export function Icon({ name, size = 24, className }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {PATHS[name]}
    </svg>
  );
}

// ---------------------------------------------------------------- toast

let toastMsg = '';
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const toastSubs = new Set<() => void>();
export function toast(msg: string) {
  toastMsg = msg;
  toastSubs.forEach((s) => s());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg = '';
    toastSubs.forEach((s) => s());
  }, 2600);
}
export function Toast() {
  const msg = useSyncExternalStore(
    (l) => {
      toastSubs.add(l);
      return () => toastSubs.delete(l);
    },
    () => toastMsg,
  );
  return msg ? (
    <div className="toast" role="status">
      {msg}
    </div>
  ) : null;
}

// ---------------------------------------------------------------- sheet

export function Sheet({ title, onClose, action, children }: { title: string; onClose: () => void; action?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  // Parents pass a new onClose on every render. Keep the latest in a ref so the effect below
  // runs once; re-running it stole focus from the field being typed in and closed the iPhone keyboard.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const all = document.querySelectorAll('.sheet-back');
      if (all[all.length - 1] === back.current) closeRef.current();
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      prev?.focus?.({ preventScroll: true });
    };
  }, []);

  // On iPhone the keyboard shrinks the visual viewport but not the layout viewport.
  // Follow the visual viewport so the sheet and its buttons stay above the keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    const b = back.current;
    if (!vv || !b) return;
    const fit = () => {
      b.style.top = `${vv.offsetTop}px`;
      b.style.bottom = 'auto';
      b.style.height = `${vv.height}px`;
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, []);

  // Rendered at the top of <body>. Inside the scrolling page area, iOS Safari traps the sheet
  // under the tab bar no matter how high its z-index is.
  return createPortal(
    <div ref={back} className="sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="sheet-grab" />
        <div className="sheet-head">
          <h2 className="sg" style={{ fontSize: 20 }}>{title}</h2>
          {action}
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" size={20} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** Buttons that must always be reachable. Sticks to the bottom of the sheet while its content scrolls. */
export function SheetActions({ children }: { children: ReactNode }) {
  return <div className="sheet-actions">{children}</div>;
}

// ---------------------------------------------------------------- inputs

export function NumField({
  label,
  value,
  onChange,
  unit,
  placeholder,
  decimals = true,
  autoFocus,
  id,
}: {
  label?: string;
  value: number | undefined;
  onChange: (n: number | undefined) => void;
  unit?: string;
  placeholder?: string;
  decimals?: boolean;
  autoFocus?: boolean;
  id?: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => {
    const parsed = text === '' ? undefined : parseFloat(text);
    if (parsed !== value) setText(value === undefined ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const input = (
    <input
      id={id}
      className="input"
      inputMode={decimals ? 'decimal' : 'numeric'}
      autoFocus={autoFocus}
      placeholder={placeholder ?? '0'}
      value={text}
      aria-label={label}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.');
        if (!/^\d*\.?\d*$/.test(t)) return;
        setText(t);
        const n = t === '' || t === '.' ? undefined : parseFloat(t);
        onChange(n);
      }}
      onFocus={(e) => e.target.select()}
    />
  );
  if (!label) return input;
  return (
    <label className="field">
      <span>
        {label}
        {unit ? ` (${unit})` : ''}
      </span>
      {input}
    </label>
  );
}

/** Compact numeric cell used in the set grid. */
export function SetInput({ value, onChange, label, placeholder, step = 1 }: { value: number | undefined; onChange: (n: number | undefined) => void; label: string; placeholder?: string; step?: number }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => {
    const parsed = text === '' ? undefined : parseFloat(text);
    if (parsed !== value) setText(value === undefined ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="setcell"
      inputMode={step < 1 ? 'decimal' : 'numeric'}
      aria-label={label}
      placeholder={placeholder ?? '-'}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.');
        if (!/^\d*\.?\d*$/.test(t)) return;
        setText(t);
        onChange(t === '' || t === '.' ? undefined : parseFloat(t));
      }}
    />
  );
}

// ---------------------------------------------------------------- charts

export function Ring({ value, goal, label, sub }: { value: number; goal: number; label: string; sub: string }) {
  const R = 50;
  const C = 2 * Math.PI * R;
  const frac = Math.max(0, Math.min(1, goal > 0 ? value / goal : 0));
  const over = value > goal;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={`${label} ${sub}`} style={{ flex: 'none' }}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="#24242C" strokeWidth="10" />
      <circle cx="60" cy="60" r={R} fill="none" stroke={over ? '#ff5d73' : '#39FF14'} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 60 60)" />
      <text x="60" y="62" textAnchor="middle" fill="#F2F2F5" fontSize="26" fontWeight="700" style={{ fontFamily: 'var(--sg)' }}>
        {label}
      </text>
      <text x="60" y="80" textAnchor="middle" fill="#8A8A98" fontSize="12">
        {sub}
      </text>
    </svg>
  );
}

export function MacroBar({ name, cur, goal, color }: { name: string; cur: number; goal: number; color: string }) {
  const pct = goal > 0 ? Math.min(100, (cur / goal) * 100) : 0;
  return (
    <div>
      <div className="row between small" style={{ marginBottom: 5 }}>
        <span style={{ fontWeight: 500 }}>{name}</span>
        <span className="muted">
          {Math.round(cur)} / {Math.round(goal)} g
        </span>
      </div>
      <div className="bar" role="progressbar" aria-label={name} aria-valuenow={Math.round(cur)} aria-valuemax={Math.round(goal)}>
        <i style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export type Series = { x: number; y: number }[];

export function LineChart({
  daily,
  avg,
  target,
  xLabels,
  height = 172,
  ariaLabel,
  unit = '',
}: {
  daily?: Series;
  avg?: Series;
  target?: Series;
  xLabels?: [string, string];
  height?: number;
  ariaLabel: string;
  unit?: string;
}) {
  const W = 326;
  const padL = 34;
  const padB = 22;
  const padT = 8;
  const all = [...(daily ?? []), ...(avg ?? []), ...(target ?? [])];
  if (all.length < 2) {
    return (
      <div className="center muted small" style={{ padding: '36px 0' }}>
        Log two or more weigh-ins to see the chart.
      </div>
    );
  }
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.floor(Math.min(...ys) - 0.5), y1 = Math.ceil(Math.max(...ys) + 0.5);
  if (y1 - y0 < 3) y1 = y0 + 3;
  const sx = (x: number) => padL + ((x - x0) / Math.max(1, x1 - x0)) * (W - padL - 6);
  const sy = (y: number) => padT + (1 - (y - y0) / (y1 - y0)) * (height - padT - padB);
  const pts = (s: Series) => s.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil((y1 - y0) / 4));
  const ticks: number[] = [];
  for (let t = y0; t <= y1; t += step) ticks.push(t);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={ariaLabel}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL - 6} y1={sy(t)} x2={W} y2={sy(t)} stroke="#24242C" />
          <text x="0" y={sy(t) + 4} fill="#8A8A98" fontSize="11">
            {t}
            {unit}
          </text>
        </g>
      ))}
      {target && target.length > 1 && <polyline points={pts(target)} fill="none" stroke="#B026FF" strokeWidth="2" strokeDasharray="5 4" />}
      {daily?.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="2.8" fill="#8A8A98" />)}
      {avg && avg.length > 1 && <polyline points={pts(avg)} fill="none" stroke="#39FF14" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
      {xLabels && (
        <>
          <text x={padL} y={height - 4} fill="#8A8A98" fontSize="11">{xLabels[0]}</text>
          <text x={W - 2} y={height - 4} fill="#8A8A98" fontSize="11" textAnchor="end">{xLabels[1]}</text>
        </>
      )}
    </svg>
  );
}

export function Legend({ items }: { items: { color: string; label: string; kind?: 'dot' | 'line' | 'dash' }[] }) {
  return (
    <div className="row small body" style={{ gap: 14, flexWrap: 'wrap', margin: '0 4px 6px' }}>
      {items.map((i) => (
        <span key={i.label} className="row" style={{ gap: 6 }}>
          {i.kind === 'dot' ? (
            <span style={{ width: 8, height: 8, borderRadius: 4, background: i.color }} />
          ) : i.kind === 'dash' ? (
            <span style={{ width: 14, borderTop: `2px dashed ${i.color}` }} />
          ) : (
            <span style={{ width: 14, height: 3, borderRadius: 2, background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function Tile({ label, value, sub, onClick }: { label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <div className="label">{label}</div>
      <div className="v">{value}</div>
      {sub !== undefined && <div className="small muted">{sub}</div>}
    </>
  );
  return onClick ? (
    <button className="tile" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className="tile">{inner}</div>
  );
}

export function Header({ kicker, title, right }: { kicker: string; title: string; right?: ReactNode }) {
  return (
    <div className="head">
      <div style={{ minWidth: 0 }}>
        <div className="kicker">{kicker}</div>
        <h1 className="title">{title}</h1>
      </div>
      {right}
    </div>
  );
}

export function Confirm({ title, body, action, onYes, onNo }: { title: string; body: string; action: string; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet title={title} onClose={onNo}>
      <p className="body">{body}</p>
      <SheetActions>
        <div className="row">
          <button className="btn ghost grow" onClick={onNo}>Cancel</button>
          <button className="btn danger grow" onClick={onYes}>{action}</button>
        </div>
      </SheetActions>
    </Sheet>
  );
}
