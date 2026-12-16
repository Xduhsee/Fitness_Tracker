import { Sheet, SheetActions, toast } from './ui';
import { DOW_SHORT, fmtLong } from '../lib/dates';
import { DAYS } from '../lib/plan';
import { canRest, scheduleFor } from '../lib/schedule';
import { actions, useStore } from '../lib/store';

const titleOf = (key: string | null) => (key ? DAYS.find((d) => d.key === key)!.title : null);
const shortOf = (key: string | null) => (key ? titleOf(key)!.split(',')[0].split(' +')[0] : null);

/** Shows the week as it will look and asks before changing it. */
export function RestSheet({ date, on, onClose }: { date: string; on: boolean; onClose: () => void }) {
  const s = useStore();
  const now = scheduleFor(s, date);
  const after = scheduleFor({ ...s, restDays: on ? [...new Set([...s.restDays, date])] : s.restDays.filter((d) => d !== date) }, date);
  if (!now || !after) {
    return (
      <Sheet title="Rest day" onClose={onClose}>
        <p className="body">Rest days only shift sessions while your program is running.</p>
        <SheetActions><button className="btn ghost block" onClick={onClose}>OK</button></SheetActions>
      </Sheet>
    );
  }
  const newlyDropped = after.dropped.filter((k) => !now.dropped.includes(k));
  const ok = on ? canRest(s, date) : true;

  return (
    <Sheet title={on ? 'Take a rest day?' : 'Undo this rest day?'} onClose={onClose}>
      <p className="body">
        {on ? `${fmtLong(date)} becomes a rest day. The sessions after it slide forward.${DAYS.some((d) => d.dow === 4) ? ' Friday stays on Friday.' : ''}` : `${fmtLong(date)} goes back to the normal schedule.`}
      </p>
      <div className="card tight">
        <div className="label" style={{ paddingTop: 4 }}>New week</div>
        {after.slots.map((slot, i) => {
          const before = now.slots[i];
          const changed = before.key !== slot.key || before.rest !== slot.rest;
          return (
            <div key={slot.date} className="listrow" style={{ minHeight: 40 }}>
              <span className="sg" style={{ width: 40, fontSize: 13, color: slot.date === date ? 'var(--green)' : 'var(--text)' }}>{DOW_SHORT[i].toUpperCase()}</span>
              <span className="grow" style={{ fontSize: 14, color: slot.key ? 'var(--text)' : 'var(--muted)' }}>
                {slot.rest ? 'Rest day (taken)' : slot.key ? titleOf(slot.key) : 'Rest'}
              </span>
              {changed && <span className="small purple">{before.key ? `was ${shortOf(before.key)}` : before.rest ? 'was rest day' : 'was rest'}</span>}
            </div>
          );
        })}
      </div>
      {newlyDropped.length > 0 && (
        <p className="small red" role="alert">
          There aren't enough days left. Skipped this week: {newlyDropped.map((k) => titleOf(k)).join(', ')}. Weeks and macros stay on the calendar.
        </p>
      )}
      {on && !ok && <p className="small red" role="alert">You already logged sets on this day, so it can't be a rest day.</p>}
      <SheetActions><div className="row">
        <button className="btn ghost grow" onClick={onClose}>Cancel</button>
        <button
          className="btn primary grow"
          disabled={!ok}
          onClick={() => {
            actions.toggleRestDay(date, on);
            toast(on ? 'Rest day taken. Week shifted.' : 'Rest day removed.');
            onClose();
          }}
        >
          {on ? 'Take rest day' : 'Undo'}
        </button>
      </div></SheetActions>
    </Sheet>
  );
}

