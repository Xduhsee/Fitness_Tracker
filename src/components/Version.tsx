import { BUILD, BUILT_AT, VERSION, applyUpdate, fmtBuilt, useUpdate } from '../lib/version';

/** One small line: running version and build, with a flag when a newer build is live. */
export function VersionTag({ onClick }: { onClick?: () => void }) {
  const { state } = useUpdate();
  const body = (
    <>
      v{VERSION} · build {BUILD}
      {state === 'available' && <span className="purple"> · update ready</span>}
    </>
  );
  return onClick ? (
    <button className="link vtag" onClick={onClick} aria-label={`Version ${VERSION}, build ${BUILD}${state === 'available' ? ', update ready' : ''}`}>{body}</button>
  ) : (
    <span className="small muted">{body}</span>
  );
}

/** Slim bar that appears at the top when a newer build has been published. */
export function UpdateBar() {
  const { state, latest } = useUpdate();
  if (state !== 'available') return null;
  return (
    <div className="updatebar" role="status">
      <span>New version {latest ? `(${latest.build}) ` : ''}is ready</span>
      <button className="link" onClick={applyUpdate}>Update now</button>
    </div>
  );
}

/** Settings card: what's running, what's live, and a manual check. */
export function VersionCard() {
  const { state, latest, checkedAt, check } = useUpdate();
  const ago = checkedAt ? new Date(checkedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : null;
  return (
    <div className="card stack">
      <div className="label">Version</div>
      <div className="row between small"><span className="body">This phone is running</span><span className="sg">v{VERSION} · {BUILD}</span></div>
      <div className="row between small"><span className="body">Built</span><span>{fmtBuilt(BUILT_AT)}</span></div>
      <div className="row between small">
        <span className="body">Latest published</span>
        <span className="sg">{latest ? `v${latest.version} · ${latest.build}` : state === 'checking' ? 'Checking…' : '–'}</span>
      </div>
      {latest && <div className="row between small"><span className="body">Published</span><span>{fmtBuilt(latest.builtAt)}</span></div>}
      <p className="small" role="status" style={{ color: state === 'available' ? 'var(--purple-t)' : state === 'offline' ? 'var(--red)' : 'var(--green)' }}>
        {state === 'available' && 'A newer version is ready. Tap Update now.'}
        {state === 'current' && `Up to date${ago ? ` (checked ${ago})` : ''}.`}
        {state === 'offline' && "Couldn't reach the server. Check your connection."}
      </p>
      {state === 'available' ? (
        <button className="btn primary block" onClick={applyUpdate}>Update now</button>
      ) : (
        <button className="btn ghost block" disabled={state === 'checking'} onClick={check}>{state === 'checking' ? 'Checking…' : 'Check for updates'}</button>
      )}
    </div>
  );
}
