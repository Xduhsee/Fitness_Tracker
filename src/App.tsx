import { useCallback, useEffect, useState } from 'react';
import { Icon, Toast } from './components/ui';
import { UpdateBar } from './components/Version';
import { useTick, useToday } from './lib/hooks';
import { requestPersistence, useStore } from './lib/store';
import { addRest, stopRest, useRest } from './lib/timer';
import { mmss } from './lib/session';
import { Food } from './screens/Food';
import { Photos } from './screens/Photos';
import { Plan } from './screens/Plan';
import { Report } from './screens/Report';
import { Settings } from './screens/Settings';
import { Setup } from './screens/Setup';
import { Today } from './screens/Today';
import { Train } from './screens/Train';
import { Weight } from './screens/Weight';

type Tab = 'today' | 'train' | 'food' | 'weight' | 'plan';
type Overlay = null | 'settings' | 'photos' | 'report';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'train', label: 'Train', icon: 'train' },
  { id: 'food', label: 'Food', icon: 'food' },
  { id: 'weight', label: 'Weight', icon: 'weight' },
  { id: 'plan', label: 'Plan', icon: 'plan' },
];

export default function App() {
  const today = useToday();
  const [tab, setTab] = useState<Tab>('today');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const timer = useRest();
  const setupDone = useStore().settings.setupDone !== false;

  useEffect(() => {
    requestPersistence();
  }, []);

  // After Start fresh, land on Today once setup finishes instead of the old Settings view.
  useEffect(() => {
    if (!setupDone) {
      setOverlay(null);
      setTab('today');
    }
  }, [setupDone]);

  // Let the phone's back gesture close a full-screen view instead of leaving the app.
  useEffect(() => {
    const pop = () => setOverlay(null);
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const openOverlay = useCallback((o: Exclude<Overlay, null>) => {
    history.pushState({ overlay: o }, '');
    setOverlay(o);
  }, []);
  const closeOverlay = useCallback(() => {
    if (history.state?.overlay) history.back();
    else setOverlay(null);
  }, []);

  const goTab = (t: Tab) => {
    setOverlay(null);
    setTab(t);
    document.querySelector('.scroll')?.scrollTo({ top: 0 });
  };

  if (!setupDone) return <><Setup today={today} /><Toast /></>;

  return (
    <div className="app">
      <UpdateBar />
      <main className="scroll" id="main" style={timer ? { paddingBottom: "calc(168px + var(--safe-b))" } : undefined}>
        {overlay === 'settings' ? (
          <Settings onBack={closeOverlay} />
        ) : overlay === 'photos' ? (
          <Photos today={today} onBack={closeOverlay} />
        ) : overlay === 'report' ? (
          <Report today={today} onBack={closeOverlay} />
        ) : tab === 'today' ? (
          <Today today={today} go={goTab} open={openOverlay} />
        ) : tab === 'train' ? (
          <Train today={today} />
        ) : tab === 'food' ? (
          <Food today={today} />
        ) : tab === 'weight' ? (
          <Weight today={today} go={openOverlay} />
        ) : (
          <Plan today={today} />
        )}
      </main>
      <RestBar />
      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-in">
          {TABS.map((t) => (
            <button key={t.id} className="tab" aria-current={!overlay && tab === t.id ? 'page' : undefined} onClick={() => goTab(t.id)}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      <Toast />
    </div>
  );
}

function RestBar() {
  const t = useRest();
  useTick(!!t);
  const expired = !!t && t.endsAt - Date.now() <= -4000;
  useEffect(() => {
    if (expired) stopRest();
  }, [expired]);
  if (!t || expired) return null;
  const left = t.endsAt - Date.now();
  const done = left <= 0;
  return (
    <div className="resttimer" role="timer" aria-label={`Rest timer, ${done ? 'finished' : mmss(left) + ' left'}`}>
      <div className="label purple">{done ? 'Go' : 'Rest'}</div>
      <div className="sg grow" style={{ fontSize: 26, color: done ? 'var(--green)' : 'var(--text)' }}>{done ? 'Next set' : mmss(left)}</div>
      <button className="btn ghost sm" style={{ minWidth: 56, padding: '0 10px' }} onClick={() => addRest(30)} aria-label="Add 30 seconds">+30s</button>
      <button className="btn primary sm" style={{ minWidth: 56, padding: '0 10px' }} onClick={stopRest}>{done ? 'OK' : 'Skip'}</button>
    </div>
  );
}
