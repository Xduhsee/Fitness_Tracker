import { useEffect, useMemo, useRef, useState } from 'react';
import { Confirm, Header, Icon, NumField, Sheet, toast, SheetActions } from '../components/ui';
import { foodOn, r0, r1, scale, totals } from '../lib/calc';
import { addDays, fmtLong, fmtShort, nowTime, ymd } from '../lib/dates';
import * as off from '../lib/off';
import { isTrainingOn, targetsOn } from '../lib/schedule';
import { actions, getState, useStore } from '../lib/store';
import { kcalOf, type FoodEntry, type Macro, type SavedFood } from '../lib/types';

const MEALS = [1, 2, 3, 4, 5, 6];

type Draft = Omit<FoodEntry, 'id'>;

/** Alcohol and other extra calories are charged to carbs (4 kcal per gram) so the carbs left stay honest. */
function foldExtra<T extends { c: number; other?: number }>(e: T): T {
  return e.other ? { ...e, c: e.c + e.other / 4, other: undefined } : e;
}

export function Food({ today }: { today: string }) {
  const s = useStore();
  const [date, setDate] = useState(today);
  const [sheet, setSheet] = useState<null | { tab: Tab; meal?: number }>(null);
  const [edit, setEdit] = useState<FoodEntry | null>(null);
  const [mealMenu, setMealMenu] = useState<number | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  useEffect(() => setDate(today), [today]);

  const entries = foodOn(s, date);
  const tot = totals(entries);
  const target = targetsOn(s, date);
  const tKcal = kcalOf(target);
  const left = tKcal - tot.kcal;
  const meals = useMemo(() => {
    const m = new Map<number, FoodEntry[]>();
    for (const e of entries) m.set(e.meal, [...(m.get(e.meal) ?? []), e]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [entries]);
  const lastMeal = entries.length ? entries[entries.length - 1].meal : 1;
  const nextMeal = Math.min(6, (meals.length ? Math.max(...meals.map((m) => m[0])) : 0) + 1);
  const yesterday = foodOn(s, addDays(date, -1));
  const pctOf = (g: number, goal: number) => `${Math.min(100, (g / goal) * 100)}%`;

  return (
    <div className="stack">
      <Header
        kicker={`${fmtLong(date)} · ${target.dietBreak ? 'diet break' : isTrainingOn(s, date) ? 'training day' : 'rest day'}`}
        title="Food"
        right={<span className="chip green">{tKcal.toLocaleString()} kcal</span>}
      />

      <div className="row between">
        <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="back" size={20} /></button>
        <div className="small muted">{date === today ? 'Today' : fmtLong(date)}</div>
        <button className="icon-btn" aria-label="Next day" disabled={date >= today} style={{ opacity: date >= today ? 0.3 : 1 }} onClick={() => setDate(addDays(date, 1))}><Icon name="chev" size={20} /></button>
      </div>

      <div className="card">
        <div className="row between" style={{ alignItems: 'baseline' }}>
          <div>
            <span className="sg" style={{ fontSize: 32 }}>{tot.kcal.toLocaleString()}</span> <span className="muted small">of {tKcal.toLocaleString()} kcal</span>
          </div>
          <div className={`small ${left < 0 ? 'red' : 'muted'}`}>{left >= 0 ? `${left.toLocaleString()} left` : `${(-left).toLocaleString()} over`}</div>
        </div>
        <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: '#24242C', margin: '10px 0 12px' }} aria-hidden="true">
          <div style={{ width: pctOf(tot.p * 4, tKcal), background: '#39FF14' }} />
          <div style={{ width: pctOf(tot.c * 4, tKcal), background: '#B026FF' }} />
          <div style={{ width: pctOf(tot.f * 9, tKcal), background: '#D9D9E0' }} />
        </div>
        <div className="grid3 small muted">
          <MacroCell name="Protein" cur={tot.p} goal={target.p} dot="#39FF14" />
          <MacroCell name="Carbs" cur={tot.c} goal={target.c} dot="#B026FF" />
          <MacroCell name="Fat" cur={tot.f} goal={target.f} dot="#D9D9E0" />
        </div>
      </div>

      <div className="grid2" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        <button className="btn primary sm" onClick={() => setSheet({ tab: 'manual', meal: lastMeal })}>Grams</button>
        <button className="btn ghost sm" onClick={() => setSheet({ tab: 'scan', meal: lastMeal })}>Scan</button>
        <button className="btn ghost sm" onClick={() => setSheet({ tab: 'search', meal: lastMeal })}>Search</button>
        <button className="btn ghost sm" onClick={() => setSheet({ tab: 'saved', meal: lastMeal })}>Saved</button>
      </div>

      <button className="btn ghost block" onClick={() => setCopyOpen(true)}>
        <Icon name="copy" size={18} /> Copy meals from another day
      </button>

      {!entries.length && yesterday.length > 0 && (
        <button
          className="btn purple block"
          onClick={() => {
            actions.addFoods(yesterday.map(({ id: _id, ...e }) => ({ ...e, date, src: 'copy' as const })));
            toast('Copied yesterday');
          }}
        >
          <Icon name="copy" size={18} /> Repeat yesterday ({totals(yesterday).kcal} kcal)
        </button>
      )}

      {meals.map(([n, list]) => {
        const t = totals(list);
        return (
          <div key={n} className="card tight">
            <div className="row between" style={{ minHeight: 40 }}>
              <div className="sg" style={{ fontSize: 16 }}>
                Meal {n} <span className="muted small" style={{ fontWeight: 500 }}>· {list[0].t}</span>
              </div>
              <button className="icon-btn" style={{ width: 44, height: 44 }} aria-label={`Meal ${n} options`} onClick={() => setMealMenu(n)}>
                <Icon name="plus" size={18} />
              </button>
            </div>
            <div className="purple small" style={{ fontWeight: 600, margin: '-4px 0 6px' }}>
              {t.kcal} kcal · {r0(t.p)}P · {r0(t.c)}C · {r0(t.f)}F
            </div>
            {list.map((e) => (
              <button key={e.id} className="listrow" style={{ width: '100%', background: 'none', border: 0, borderBottom: '1px solid var(--line)', textAlign: 'left', padding: 0 }} onClick={() => setEdit(e)}>
                <span className="grow" style={{ padding: '8px 0' }}>
                  <span style={{ fontWeight: 500, fontSize: 14 }}>{e.name}</span>
                  <span className="muted small"> · {e.grams ? `${r0(e.grams)} g · ` : ''}{r0(e.p)}P {r0(e.c)}C {r0(e.f)}F</span>
                </span>
                <span className="body small">{r0(e.kcal)} kcal</span>
              </button>
            ))}
          </div>
        );
      })}

      <button className="card dash row between" style={{ minHeight: 52, color: 'inherit', textAlign: 'left' }} onClick={() => setSheet({ tab: 'manual', meal: nextMeal })}>
        <span className="sg muted" style={{ fontSize: 16 }}>{entries.length ? `Meal ${nextMeal}` : 'Meal 1'} · new</span>
        <span className="green small" style={{ fontWeight: 600 }}>+ Add food</span>
      </button>

      {copyOpen && <CopyDay target={date} onClose={() => setCopyOpen(false)} />}
      {sheet && <AddFood date={date} meal={sheet.meal ?? 1} tab={sheet.tab} onClose={() => setSheet(null)} />}
      {edit && <EditEntry entry={edit} onClose={() => setEdit(null)} />}
      {mealMenu !== null && (
        <MealMenu
          meal={mealMenu}
          date={date}
          entries={meals.find((m) => m[0] === mealMenu)?.[1] ?? []}
          onClose={() => setMealMenu(null)}
          onAdd={() => {
            setSheet({ tab: 'manual', meal: mealMenu });
            setMealMenu(null);
          }}
        />
      )}
    </div>
  );
}

function MacroCell({ name, cur, goal, dot }: { name: string; cur: number; goal: number; dot: string }) {
  const left = goal - cur;
  return (
    <div>
      <div className="row" style={{ gap: 6 }}>
        <span className="swatch" style={{ background: dot }} /> {name}
      </div>
      <div style={{ color: 'var(--text)', fontWeight: 600, fontSize: 14 }}>{r0(cur)} g</div>
      <div>{left >= 0 ? `${r0(left)} left` : `${r0(-left)} over`}</div>
    </div>
  );
}

// ------------------------------------------------------------------ copy meals from another day

/** Pick a past day and copy single meals (or the whole day) onto the day being viewed. */
function CopyDay({ target, onClose }: { target: string; onClose: () => void }) {
  const s = useStore();
  const [src, setSrc] = useState(() => addDays(target, -1));
  // meal number on the source day -> the entries it created here, so each copy can be undone
  const [copied, setCopied] = useState<Record<string, { ids: string[]; meal: number }>>({});
  const [all, setAll] = useState<string[] | null>(null);

  const have = foodOn(s, src);
  const meals = useMemo(() => {
    const m = new Map<number, FoodEntry[]>();
    for (const e of have) m.set(e.meal, [...(m.get(e.meal) ?? []), e]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [have]);
  const recent = useMemo(() => {
    const days = new Map<string, number>();
    for (const e of s.food) if (e.date < target) days.set(e.date, (days.get(e.date) ?? 0) + e.kcal);
    return [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 7);
  }, [s.food, target]);
  const nCopied = Object.keys(copied).length + (all ? 1 : 0);

  // Copies land in new meal slots after whatever is already logged, so nothing merges by accident.
  const lastMealHere = () => foodOn(getState(), target).reduce((m, e) => Math.max(m, e.meal), 0);
  const clone = (list: FoodEntry[], meal: number): Omit<FoodEntry, 'id'>[] =>
    list.map(({ id: _id, ...e }) => ({ ...e, date: target, meal, t: nowTime(), src: 'copy' as const }));

  const copyMeal = (n: number, list: FoodEntry[]) => {
    const meal = Math.min(6, lastMealHere() + 1);
    const ids = actions.addFoods(clone(list, meal));
    setCopied((c) => ({ ...c, [n]: { ids, meal } }));
    toast(`Copied to Meal ${meal}`);
  };
  const copyAll = () => {
    const base = lastMealHere();
    const ids: string[] = [];
    meals.forEach(([, list], i) => ids.push(...actions.addFoods(clone(list, Math.min(6, base + i + 1)))));
    setAll(ids);
    toast(`Copied ${meals.length} meal${meals.length === 1 ? '' : 's'}`);
  };
  const undoMeal = (n: number) => {
    copied[n]?.ids.forEach((id) => actions.deleteFood(id));
    setCopied((c) => {
      const { [n]: _gone, ...rest } = c;
      return rest;
    });
  };
  const undoAll = () => {
    all?.forEach((id) => actions.deleteFood(id));
    setAll(null);
  };
  const label = target === ymd() ? 'today' : fmtShort(target);

  return (
    <Sheet title="Copy meals" onClose={onClose} action={nCopied ? <button className="btn primary sm" onClick={onClose}>Done · {nCopied}</button> : undefined}>
      <p className="small muted">Pick a day, then copy a meal to {label}. Each copy becomes a new meal, and you can undo it.</p>

      {recent.length > 0 && (
        <div role="group" aria-label="Recent days" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {recent.map(([d, kcal]) => (
            <button key={d} className={`chip ${d === src ? 'green' : ''}`} aria-pressed={d === src} style={{ minHeight: 44, flex: '0 0 auto' }} onClick={() => { setSrc(d); setAll(null); setCopied({}); }}>
              {fmtShort(d)} · {Math.round(kcal).toLocaleString()}
            </button>
          ))}
        </div>
      )}

      <div className="row between">
        <button className="icon-btn" aria-label="Day before" onClick={() => { setSrc(addDays(src, -1)); setAll(null); setCopied({}); }}><Icon name="back" size={20} /></button>
        <div className="sg" style={{ fontSize: 16 }}>{fmtLong(src)}</div>
        <button className="icon-btn" aria-label="Day after" disabled={src >= addDays(target, -1)} style={{ opacity: src >= addDays(target, -1) ? 0.3 : 1 }} onClick={() => { setSrc(addDays(src, 1)); setAll(null); setCopied({}); }}><Icon name="chev" size={20} /></button>
      </div>

      {meals.length === 0 && <p className="body muted" role="status">Nothing was logged on this day.</p>}

      {meals.map(([n, list]) => {
        const t = totals(list);
        const done = copied[n];
        return (
          <div key={n} className="card tight stack" style={{ gap: 6 }}>
            <div className="row between">
              <div className="sg" style={{ fontSize: 16 }}>Meal {n} <span className="muted small" style={{ fontWeight: 500 }}>· {list[0].t}</span></div>
            </div>
            <div className="purple small" style={{ fontWeight: 600 }}>{t.kcal} kcal · {r0(t.p)}P · {r0(t.c)}C · {r0(t.f)}F</div>
            <div className="small muted">{list.map((e) => e.name).join(', ')}</div>
            {done ? (
              <div className="row" style={{ gap: 8 }}>
                <span className="green small grow" style={{ fontWeight: 600 }}>Added to Meal {done.meal}</span>
                <button className="btn ghost sm" onClick={() => undoMeal(n)}>Undo</button>
              </div>
            ) : (
              <button className="btn primary block" aria-label={`Copy Meal ${n} to ${label}`} onClick={() => copyMeal(n, list)}>
                <Icon name="copy" size={18} /> Copy to {label}
              </button>
            )}
          </div>
        );
      })}

      {meals.length > 1 && (
        all ? (
          <div className="row" style={{ gap: 8 }}>
            <span className="green small grow" style={{ fontWeight: 600 }}>Whole day copied</span>
            <button className="btn ghost sm" onClick={undoAll}>Undo</button>
          </div>
        ) : (
          <button className="btn purple block" onClick={copyAll}>Copy the whole day ({totals(have).kcal} kcal)</button>
        )
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------------ meal menu

function MealMenu({ meal, date, entries, onClose, onAdd }: { meal: number; date: string; entries: FoodEntry[]; onClose: () => void; onAdd: () => void }) {
  const s = useStore();
  const [name, setName] = useState(`Meal ${meal}`);
  // target meal -> the entries this copy created, so each copy can be undone
  const [copied, setCopied] = useState<Record<number, string[]>>({});
  const today = foodOn(s, date);
  const countIn = (n: number) => today.filter((e) => e.meal === n).length;
  const copyTo = (n: number) => {
    const ids = actions.addFoods(entries.map(({ id: _id, ...e }) => ({ ...e, date, meal: n, t: nowTime(), src: 'copy' as const })));
    setCopied((c) => ({ ...c, [n]: [...(c[n] ?? []), ...ids] }));
    toast(`Copied Meal ${meal} to Meal ${n}`);
  };
  const undoCopy = (n: number) => {
    copied[n]?.forEach((id) => actions.deleteFood(id));
    setCopied((c) => {
      const { [n]: _gone, ...rest } = c;
      return rest;
    });
  };
  return (
    <Sheet title={`Meal ${meal}`} onClose={onClose}>
      <button className="btn primary block" onClick={onAdd}>Add food to this meal</button>
      {entries.length > 0 && (
        <div className="stack" style={{ gap: 8 }} role="group" aria-label="Copy this meal to">
          <div className="label">Copy this meal to</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {[1, 2, 3, 4, 5, 6].filter((n) => n !== meal).map((n) => {
              const done = copied[n];
              const have = countIn(n) - (done?.length ?? 0);
              return (
                <button
                  key={n}
                  className={`btn sm ${done ? 'primary' : 'ghost'}`}
                  style={{ flexDirection: 'column', minHeight: 56, lineHeight: 1.2 }}
                  aria-label={done ? `Meal ${n}, copied. Tap to undo` : `Copy to Meal ${n}${have ? `, adds to ${have} items` : ', empty'}`}
                  onClick={() => (done ? undoCopy(n) : copyTo(n))}
                >
                  <span>{done ? `✓ Meal ${n}` : `Meal ${n}`}</span>
                  <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.8 }}>{done ? 'tap to undo' : have ? `${have} item${have === 1 ? '' : 's'}` : 'empty'}</span>
                </button>
              );
            })}
          </div>
          <p className="small muted">Copies every item in this meal. If the target already has food, the copy is added to it.</p>
        </div>
      )}
      <label className="field">
        <span>Save this meal as</span>
        <input className="input text" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <SheetActions>
        <button
          className="btn primary block"
          disabled={!name.trim() || entries.length === 0}
          onClick={() => {
            actions.saveMeal({ name: name.trim(), items: entries.map((e) => ({ name: e.name, grams: e.grams, p: e.p, c: e.c, f: e.f, other: e.other })) });
            toast('Meal saved');
            onClose();
          }}
        >
          {entries.length === 0 ? 'Add foods first to save a meal' : 'Save as a meal'}
        </button>
      </SheetActions>
    </Sheet>
  );
}

// ------------------------------------------------------------------ add food

type Tab = 'manual' | 'search' | 'scan' | 'saved';

function AddFood({ date, meal: initialMeal, tab: initialTab, onClose }: { date: string; meal: number; tab: Tab; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [meal, setMeal] = useState(initialMeal);
  const [amount, setAmount] = useState<AmountTarget | null>(null);
  // Everything added during this visit. The sheet stays open so several foods can go into a meal in one go.
  const [added, setAdded] = useState<{ id: string; name: string; kcal: number; meal: number }[]>([]);
  const addedKcal = added.reduce((a, x) => a + x.kcal, 0);

  const add = (e: Omit<Draft, 'date' | 'meal' | 't'>) => {
    const id = actions.addFood(foldExtra({ ...e, date, meal, t: nowTime() }));
    setAdded((a) => [...a, { id, name: e.name, kcal: e.kcal, meal }]);
    toast(`Added ${e.name} to meal ${meal}`);
  };
  const addMany = (list: Omit<Draft, 'date' | 'meal' | 't'>[], label: string) => {
    const ids = actions.addFoods(list.map((e) => foldExtra({ ...e, date, meal, t: nowTime() })));
    setAdded((a) => [...a, ...ids.map((id, i) => ({ id, name: list[i].name, kcal: list[i].kcal, meal }))]);
    toast(`Added ${label} to meal ${meal}`);
  };
  const undo = (id: string) => {
    actions.deleteFood(id);
    setAdded((a) => a.filter((x) => x.id !== id));
  };

  return (
    <Sheet
      title="Add food"
      onClose={onClose}
      action={added.length > 0 ? <button className="btn primary" style={{ minHeight: 44, padding: '0 16px' }} onClick={onClose}>Done · {added.length}</button> : undefined}
    >
      <div>
        <div className="label" style={{ marginBottom: 6 }}>Meal</div>
        <div className="pills" role="group" aria-label="Meal">
          {MEALS.map((m) => (
            <button key={m} className="pill" aria-pressed={meal === m} onClick={() => setMeal(m)}>{m}</button>
          ))}
        </div>
      </div>
      {added.length > 0 && (
        <div className="card tight" aria-label="Added this visit">
          <div className="row between" style={{ paddingTop: 4 }}>
            <span className="label">Added this visit</span>
            <span className="small muted">{added.length} {added.length === 1 ? 'item' : 'items'} · {r0(addedKcal)} kcal</span>
          </div>
          <div style={{ maxHeight: 148, overflowY: 'auto' }}>
            {added.map((a) => (
              <div key={a.id} className="listrow" style={{ minHeight: 44 }}>
                <span className="grow" style={{ fontSize: 14, fontWeight: 500 }}>{a.name}</span>
                <span className="small muted">M{a.meal} · {r0(a.kcal)}</span>
                <button className="icon-btn" aria-label={`Undo ${a.name}`} onClick={() => undo(a.id)}><Icon name="x" size={16} /></button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="seg" role="tablist">
        {(['manual', 'search', 'scan', 'saved'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === 'manual' ? 'Grams' : t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === 'manual' && <Manual onAdd={add} />}
      {tab === 'search' && <Search onPick={(p) => setAmount({ kind: 'product', product: p })} />}
      {tab === 'scan' && <Scan onPick={(p) => setAmount({ kind: 'product', product: p })} />}
      {tab === 'saved' && <Saved onAmount={setAmount} onAdd={add} onAddMany={addMany} />}

      {amount && (
        <AmountSheet
          target={amount}
          onClose={() => setAmount(null)}
          onAdd={(e) => {
            setAmount(null);
            add(e);
          }}
        />
      )}
    </Sheet>
  );
}

// ---- spirits: one tap logs a pour

// 80-proof (40% ABV) spirits are about 65 kcal per fl oz. The calories are charged to the carb budget
// (4 kcal per gram), so a shot lowers the carbs left and the day's calories stay right.
const SPIRITS = ['Tequila', 'Vodka', 'Whisky', 'Bourbon', 'Rum'];
const KCAL_PER_OZ = 64.5;
const POURS = [1, 1.5, 2];

function Spirits({ onAdd }: { onAdd: (e: Omit<Draft, 'date' | 'meal' | 't'>) => void }) {
  const [oz, setOz] = useState(1.5);
  const [n, setN] = useState(1);
  const kcal = Math.round(KCAL_PER_OZ * oz * n);
  return (
    <div className="stack" style={{ gap: 8 }} role="group" aria-label="Quick spirits">
      <div className="label">Quick spirits · 80 proof</div>
      <div className="row between" style={{ gap: 10 }}>
        <div className="pills" aria-label="Pour size">
          {POURS.map((x) => (
            <button key={x} className="pill" aria-pressed={oz === x} onClick={() => setOz(x)}>{x} oz</button>
          ))}
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" aria-label="Fewer shots" disabled={n <= 1} style={{ opacity: n <= 1 ? 0.3 : 1 }} onClick={() => setN(n - 1)}>−</button>
          <span className="sg" style={{ minWidth: 28, textAlign: 'center' }} aria-live="polite">{n}</span>
          <button className="icon-btn" aria-label="More shots" disabled={n >= 8} style={{ opacity: n >= 8 ? 0.3 : 1 }} onClick={() => setN(n + 1)}>+</button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {SPIRITS.map((name) => (
          <button
            key={name}
            className="btn ghost sm"
            style={{ flexDirection: 'column', minHeight: 56, lineHeight: 1.2 }}
            aria-label={`Add ${n} ${name} ${n === 1 ? 'shot' : 'shots'}, ${kcal} kcal, ${r0(kcal / 4)} g carbs`}
            onClick={() => {
              onAdd({ name: `${name} ${n === 1 ? 'shot' : `shots ×${n}`} (${oz} oz)`, p: 0, c: kcal / 4, f: 0, kcal, src: 'manual' });
              setN(1);
            }}
          >
            <span>{name}</span>
            <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.8 }}>{kcal} kcal · {r0(kcal / 4)}C</span>
          </button>
        ))}
      </div>
      <p className="small muted">One tap adds it to the meal. The calories come out of your carbs at 4 kcal per gram. Strong or heavy pours run higher, so adjust those by hand.</p>
    </div>
  );
}

// ---- manual entry by gram

function Manual({ onAdd }: { onAdd: (e: Omit<Draft, 'date' | 'meal' | 't'>) => void }) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'total' | 'per100'>('total');
  const [p, setP] = useState<number | undefined>();
  const [c, setC] = useState<number | undefined>();
  const [f, setF] = useState<number | undefined>();
  const [grams, setGrams] = useState<number | undefined>();
  const [other, setOther] = useState<number | undefined>();
  const [save, setSave] = useState(false);
  const firstRef = useRef(0);

  const raw: Macro = { p: p ?? 0, c: c ?? 0, f: f ?? 0 };
  const eaten: Macro = mode === 'per100' ? scale(raw, grams ?? 0) : { p: r1(raw.p), c: r1(raw.c), f: r1(raw.f) };
  const kcal = kcalOf(eaten, other ?? 0);
  const valid = (mode === 'per100' ? (grams ?? 0) > 0 : true) && (eaten.p > 0 || eaten.c > 0 || eaten.f > 0 || (other ?? 0) > 0);

  const reset = () => {
    setName('');
    setP(undefined);
    setC(undefined);
    setF(undefined);
    setGrams(undefined);
    setOther(undefined);
    firstRef.current++;
  };

  const build = (): Omit<Draft, 'date' | 'meal' | 't'> => {
    const label = name.trim() || 'Quick entry';
    if (save && name.trim()) {
      actions.saveFood(mode === 'per100' ? { name: label, per100: raw } : { name: label, serving: raw, servingLabel: 'serving' });
    }
    return { name: label, grams: mode === 'per100' ? grams : undefined, ...eaten, other, kcal, src: 'manual' };
  };

  return (
    <div className="stack" key={firstRef.current}>
      <label className="field">
        <span>Food (optional)</span>
        <input className="input text" placeholder="Chicken breast, cooked" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>

      <div className="seg" role="group" aria-label="Macro entry mode">
        <button aria-pressed={mode === 'total'} onClick={() => setMode('total')}>Total macros</button>
        <button aria-pressed={mode === 'per100'} onClick={() => setMode('per100')}>Per 100 g × weight</button>
      </div>
      <p className="small muted" style={{ marginTop: -4 }}>
        {mode === 'total' ? 'Type the grams of protein, carbs and fat you ate. Calories are worked out for you.' : 'Type the macros from the label (per 100 g), then the weight you ate.'}
      </p>

      <div className="grid3">
        <NumField label={mode === 'per100' ? 'Protein /100g' : 'Protein'} unit="g" value={p} onChange={setP} autoFocus />
        <NumField label={mode === 'per100' ? 'Carbs /100g' : 'Carbs'} unit="g" value={c} onChange={setC} />
        <NumField label={mode === 'per100' ? 'Fat /100g' : 'Fat'} unit="g" value={f} onChange={setF} />
      </div>
      {mode === 'per100' && (
        <>
          <NumField label="Weight eaten" unit="g" value={grams} onChange={setGrams} />
          <div className="pills" aria-label="Quick weights">
            {[50, 100, 150, 200, 250, 300].map((g) => (
              <button key={g} className="pill" aria-pressed={grams === g} onClick={() => setGrams(g)}>{g} g</button>
            ))}
          </div>
        </>
      )}

      <details>
        <summary className="small purple" style={{ fontWeight: 600 }}>Alcohol or other calories</summary>
        <div className="stack" style={{ paddingTop: 8 }}>
          <Spirits onAdd={onAdd} />
          <NumField label="Extra kcal (beer, wine, anything else)" unit="kcal" value={other} onChange={setOther} decimals={false} />
          <p className="small muted">Counted against your carbs at 4 kcal per gram.</p>
        </div>
      </details>

      <div className="card tight row between" aria-live="polite">
        <div>
          <div className="label">This entry</div>
          <div className="sg" style={{ fontSize: 24 }}>{kcal} <span className="muted small" style={{ fontWeight: 500 }}>kcal</span></div>
        </div>
        <div className="small muted" style={{ textAlign: 'right' }}>
          {r1(eaten.p)} P · {r1(eaten.c + (other ?? 0) / 4)} C · {r1(eaten.f)} F
          <div>{other ? 'Extra kcal counted as carbs' : '4 / 4 / 9 kcal per gram'}</div>
        </div>
      </div>

      <label className="row small body" style={{ minHeight: 44 }}>
        <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#39FF14' }} disabled={!name.trim()} />
        Save to my foods{!name.trim() ? ' (give it a name first)' : ''}
      </label>

      <SheetActions>
        <div className="row">
          <button className="btn primary grow" disabled={!valid} onClick={() => { onAdd(build()); reset(); }}>Add to meal</button>
        </div>
      </SheetActions>
    </div>
  );
}

// ---- amount picker for database / saved foods

type AmountTarget =
  | { kind: 'product'; product: off.Product }
  | { kind: 'saved'; food: SavedFood };

function AmountSheet({ target, onAdd, onClose }: { target: AmountTarget; onAdd: (e: Omit<Draft, 'date' | 'meal' | 't'>) => void; onClose: () => void }) {
  const per100 = target.kind === 'product' ? target.product.per100 : target.food.per100;
  const serving = target.kind === 'saved' ? target.food.serving : undefined;
  const name = target.kind === 'product' ? target.product.name : target.food.name;
  const defaultG = target.kind === 'product' ? (target.product.servingG ?? 100) : 100;
  const [qty, setQty] = useState<number | undefined>(per100 ? defaultG : 1);
  const unitLabel = per100 ? 'g' : (target.kind === 'saved' ? target.food.servingLabel ?? 'serving' : '');
  const m: Macro = per100 ? scale(per100, qty ?? 0) : { p: r1((serving?.p ?? 0) * (qty ?? 0)), c: r1((serving?.c ?? 0) * (qty ?? 0)), f: r1((serving?.f ?? 0) * (qty ?? 0)) };
  const kcal = kcalOf(m);
  const [save, setSave] = useState(target.kind === 'product');
  // Servings stepper: a database product with a serving size counts in grams, a saved per-serving food counts in servings.
  const unitG = target.kind === 'product' ? (target.product.servingG ?? 0) : per100 ? 0 : 1;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const nServ = unitG ? (qty ?? 0) / unitG : 0;
  const stepServ = (n: number) => setQty(Math.round(Math.max(0.5, n) * unitG * 10) / 10);

  return (
    <Sheet title={name.length > 28 ? name.slice(0, 27) + '…' : name} onClose={onClose}>
      {target.kind === 'product' && target.product.brand && <p className="small muted">{target.product.brand}</p>}
      {unitG ? (
        <div className="row between" style={{ minHeight: 52 }}>
          <div>
            <div className="small muted" style={{ letterSpacing: '.08em', textTransform: 'uppercase' }}>Servings</div>
            {target.kind === 'product' && <div className="small muted">{r0(unitG)} g each</div>}
          </div>
          <div className="row" style={{ gap: 4 }}>
            <button className="icon-btn" aria-label="Fewer servings" disabled={!qty || nServ <= 0.5} style={{ opacity: !qty || nServ <= 0.5 ? 0.3 : 1 }} onClick={() => stepServ(nServ > 1 ? nServ - 1 : nServ - 0.5)}>−</button>
            <span className="sg" style={{ minWidth: 40, textAlign: 'center' }} aria-live="polite">{nServ ? r2(nServ) : '–'}</span>
            <button className="icon-btn" aria-label="More servings" disabled={nServ >= 20} style={{ opacity: nServ >= 20 ? 0.3 : 1 }} onClick={() => stepServ(nServ < 1 ? 1 : nServ + 1)}>+</button>
          </div>
        </div>
      ) : null}
      <NumField label={per100 ? 'Weight' : 'Servings'} unit={unitLabel} value={qty} onChange={setQty} autoFocus={!unitG} />
      {per100 && (
        <div className="pills">
          {[50, 100, 150, 200, 250, 300].map((g) => (
            <button key={g} className="pill" aria-pressed={qty === g} onClick={() => setQty(g)}>{g} g</button>
          ))}
          {target.kind === 'product' && target.product.servingG ? (
            <button className="pill" aria-pressed={qty === target.product.servingG} onClick={() => setQty(target.product.servingG)}>1 serving ({r0(target.product.servingG)} g)</button>
          ) : null}
        </div>
      )}
      <div className="card tight row between" aria-live="polite">
        <div className="sg" style={{ fontSize: 24 }}>{kcal} <span className="muted small" style={{ fontWeight: 500 }}>kcal</span></div>
        <div className="small muted">{m.p} P · {m.c} C · {m.f} F</div>
      </div>
      {per100 && <p className="small muted">Per 100 g: {r1(per100.p)} P · {r1(per100.c)} C · {r1(per100.f)} F</p>}
      {target.kind === 'product' && (
        <label className="row small body" style={{ minHeight: 44 }}>
          <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#39FF14' }} />
          Save to my foods
        </label>
      )}
      <SheetActions>
        <button
          className="btn primary block"
          disabled={!qty || qty <= 0}
          onClick={() => {
            if (target.kind === 'product' && save) {
              actions.saveFood({ name: target.product.name, per100: target.product.per100, barcode: target.product.code || undefined });
            }
            onAdd({ name, grams: per100 ? qty : undefined, ...m, kcal, src: target.kind === 'product' ? (target.product.code ? 'scan' : 'search') : 'saved' });
          }}
        >
          Add to meal
        </button>
      </SheetActions>
    </Sheet>
  );
}

// ---- search

function Search({ onPick }: { onPick: (p: off.Product) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<off.Product[]>([]);
  const [state, setState] = useState<'idle' | 'busy' | 'err' | 'done'>('idle');
  const [errMsg, setErrMsg] = useState('');
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(900); // debounce in ms; Enter sets it to 0

  useEffect(() => {
    if (q.trim().length < 3) {
      setRes([]);
      setState('idle');
      return;
    }
    const ac = new AbortController();
    setState('busy');
    // Wait for a real pause in typing, and let Enter search immediately. The database limits searches per minute.
    const id = setTimeout(() => {
      off.search(q, ac.signal)
        .then((r) => {
          setRes(r);
          setState('done');
        })
        .catch((e) => {
          if (ac.signal.aborted) return;
          setErrMsg(off.explain(e));
          setState('err');
        });
    }, now);
    return () => {
      clearTimeout(id);
      ac.abort();
    };
  }, [q, retry]);

  return (
    <div className="stack">
      <label className="field">
        <span>Search Open Food Facts</span>
        <input className="input text" placeholder="Greek yogurt, oats, rice…" value={q} onChange={(e) => { setNow(900); setQ(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setNow(0); setRetry((n) => n + 1); (e.target as HTMLInputElement).blur(); } }} enterKeyHint="search" autoComplete="off" />
      </label>
      {state === 'busy' && <p className="small muted">Searching…</p>}
      {state === 'err' && (
        <div className="stack" role="alert">
          <p className="small red">{errMsg}</p>
          <button className="btn ghost block" onClick={() => setRetry((n) => n + 1)}>Try again</button>
        </div>
      )}
      {state === 'idle' && q.trim().length > 0 && q.trim().length < 3 && <p className="small muted">Keep typing. Searches start after 3 letters, or press Search on the keyboard.</p>}
      {state === 'done' && !res.length && <p className="small muted">No matches with full macros. Try fewer words, or enter the label values under Grams.</p>}
      <div>
        {res.map((p) => (
          <div key={p.code + p.name} className="listrow">
            <button className="main" onClick={() => onPick(p)}>
              <span style={{ fontWeight: 500, fontSize: 14 }}>{p.name}</span>
              <span className="small muted">{p.brand ? `${p.brand} · ` : ''}per 100 g: {r0(p.per100.p)}P {r0(p.per100.c)}C {r0(p.per100.f)}F</span>
            </button>
          </div>
        ))}
      </div>
      {state === 'idle' && <p className="small muted">Coverage is patchy for restaurant and some regional items. When something is missing, Grams is faster.</p>}
    </div>
  );
}

// ---- scan

type Controls = { stop: () => void };

function Scan({ onPick }: { onPick: (p: off.Product) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<Controls | null>(null);
  const run = useRef(0);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [starting, setStarting] = useState(false);
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const lookup = async (c: string) => {
    setCode(c); // keep the number visible so a failed lookup can be retried
    setBusy(true);
    setMsg('');
    try {
      const p = await off.byBarcode(c);
      if (!p) setMsg(`No product found for ${c}. It isn't in the food database yet. Enter the label values under Grams.`);
      else if (!p.complete) setMsg(`${p.name} has no macro data in the database. Enter the label values under Grams.`);
      else onPick(p);
    } catch (e) {
      setMsg(off.explain(e));
    } finally {
      setBusy(false);
    }
  };

  const stop = () => {
    run.current++;
    controls.current?.stop();
    controls.current = null;
    const v = video.current;
    (v?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    setLive(false);
    setStarting(false);
  };
  useEffect(() => stop, []);

  // ZXing decodes frames in JavaScript, so it works in Safari on iPhone as well as Chrome.
  const start = async () => {
    const id = ++run.current;
    setMsg('');
    setStarting(true);
    setLive(true);
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
      if (id !== run.current) return;
      const hints = new Map<number, unknown>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
      await new Promise((r) => setTimeout(r, 30)); // let the <video> mount
      const c = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        video.current!,
        (result, _err, ctl) => {
          if (!result || id !== run.current) return;
          ctl.stop();
          const text = result.getText();
          stop();
          lookup(text);
        },
      );
      if (id !== run.current) c.stop();
      else {
        controls.current = c;
        setStarting(false);
      }
    } catch (e) {
      if (id !== run.current) return;
      stop();
      const name = (e as { name?: string })?.name;
      setMsg(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Camera blocked. Allow camera access for this site in your browser settings, or type the number under the barcode.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'No camera found. Type the number under the barcode instead.'
            : "Couldn't start the camera. Type the number under the barcode instead.",
      );
    }
  };

  return (
    <div className="stack">
      {supported ? (
        live ? (
          <>
            <div style={{ position: 'relative' }}>
              <video ref={video} playsInline muted autoPlay data-testid="scan-video" style={{ width: '100%', borderRadius: 14, background: '#000', aspectRatio: '4/3', objectFit: 'cover', display: 'block' }} />
              <div aria-hidden style={{ position: 'absolute', left: '12%', right: '12%', top: '38%', bottom: '38%', border: '2px solid var(--green)', borderRadius: 10, boxShadow: '0 0 0 9999px rgba(0,0,0,.35)', pointerEvents: 'none' }} />
            </div>
            <p className="small muted" role="status">{starting ? 'Starting camera…' : 'Hold the barcode inside the box. Good light helps.'}</p>
            <button className="btn ghost block" onClick={stop}>Stop camera</button>
          </>
        ) : (
          <button className="btn primary block" onClick={start}><Icon name="scan" size={20} /> Scan a barcode</button>
        )
      ) : (
        <p className="small muted">Camera scanning needs a secure (https) page and camera access. Type the number printed under the barcode instead.</p>
      )}
      <label className="field">
        <span>Or type the barcode number</span>
        <input className="input" inputMode="numeric" placeholder="4901234567894" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      </label>
      <button className="btn ghost block" disabled={code.length < 6 || busy} onClick={() => lookup(code)}>{busy ? 'Looking up…' : 'Look up'}</button>
      {msg && <p className="small red" role="alert">{msg}</p>}
    </div>
  );
}

// ---- saved / recent / meals

function Saved({
  onAmount,
  onAdd,
  onAddMany,
}: {
  onAmount: (t: AmountTarget) => void;
  onAdd: (e: Omit<Draft, 'date' | 'meal' | 't'>) => void;
  onAddMany: (list: Omit<Draft, 'date' | 'meal' | 't'>[], label: string) => void;
}) {
  const s = useStore();
  const [confirm, setConfirm] = useState<null | { kind: 'food' | 'meal'; id: string; name: string }>(null);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const out: FoodEntry[] = [];
    for (const e of s.food.slice().reverse()) {
      const k = e.name.toLowerCase();
      if (seen.has(k) || e.name === 'Quick entry') continue;
      seen.add(k);
      out.push(e);
      if (out.length >= 12) break;
    }
    return out;
  }, [s.food]);

  return (
    <div className="stack">
      {s.savedMeals.length > 0 && (
        <div>
          <div className="label">My meals</div>
          {s.savedMeals.map((m) => {
            const t = m.items.reduce((a, i) => ({ p: a.p + i.p, c: a.c + i.c, f: a.f + i.f, k: a.k + kcalOf(i, i.other ?? 0) }), { p: 0, c: 0, f: 0, k: 0 });
            return (
              <div key={m.id} className="listrow">
                <button
                  className="main"
                  onClick={() => onAddMany(m.items.map((i) => ({ name: i.name, grams: i.grams, p: i.p, c: i.c, f: i.f, other: i.other, kcal: kcalOf(i, i.other ?? 0), src: 'saved' as const })), m.name)}
                >
                  <span style={{ fontWeight: 500, fontSize: 14 }}>{m.name}</span>
                  <span className="small muted">{m.items.length} items · {r0(t.k)} kcal · {r0(t.p)}P</span>
                </button>
                <button className="icon-btn" aria-label={`Delete ${m.name}`} onClick={() => setConfirm({ kind: 'meal', id: m.id, name: m.name })}><Icon name="trash" size={18} /></button>
              </div>
            );
          })}
        </div>
      )}
      {s.savedFoods.length > 0 && (
        <div>
          <div className="label">My foods</div>
          {s.savedFoods.map((f) => (
            <div key={f.id} className="listrow">
              <button className="main" onClick={() => onAmount({ kind: 'saved', food: f })}>
                <span style={{ fontWeight: 500, fontSize: 14 }}>{f.name}</span>
                <span className="small muted">
                  {f.per100 ? `per 100 g: ${r0(f.per100.p)}P ${r0(f.per100.c)}C ${r0(f.per100.f)}F` : `per ${f.servingLabel ?? 'serving'}: ${r0(f.serving!.p)}P ${r0(f.serving!.c)}C ${r0(f.serving!.f)}F`}
                </span>
              </button>
              <button className="icon-btn" aria-label={`Delete ${f.name}`} onClick={() => setConfirm({ kind: 'food', id: f.id, name: f.name })}><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
      )}
      {recent.length > 0 && (
        <div>
          <div className="label">Recent</div>
          {recent.map((e) => (
            <div key={e.id} className="listrow">
              <button className="main" onClick={() => onAdd({ name: e.name, grams: e.grams, p: e.p, c: e.c, f: e.f, other: e.other, kcal: e.kcal, src: 'saved' })}>
                <span style={{ fontWeight: 500, fontSize: 14 }}>{e.name}</span>
                <span className="small muted">{e.grams ? `${r0(e.grams)} g · ` : ''}{r0(e.kcal)} kcal · {r0(e.p)}P {r0(e.c)}C {r0(e.f)}F</span>
              </button>
            </div>
          ))}
        </div>
      )}
      {!s.savedMeals.length && !s.savedFoods.length && !recent.length && (
        <p className="small muted">Nothing here yet. Foods you save, meals you save and your recent entries show up here for one-tap re-adding.</p>
      )}
      {confirm && (
        <Confirm
          title={`Delete ${confirm.name}?`}
          body="This removes it from your saved list. Entries already logged stay."
          action="Delete"
          onNo={() => setConfirm(null)}
          onYes={() => {
            if (confirm.kind === 'food') actions.deleteSavedFood(confirm.id);
            else actions.deleteSavedMeal(confirm.id);
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ edit entry

function EditEntry({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const [name, setName] = useState(entry.name);
  const [grams, setGrams] = useState<number | undefined>(entry.grams);
  const [p, setP] = useState<number | undefined>(entry.p);
  const [c, setC] = useState<number | undefined>(entry.c);
  const [f, setF] = useState<number | undefined>(entry.f);
  const [other, setOther] = useState<number | undefined>(entry.other);
  const [meal, setMeal] = useState(entry.meal);
  const [del, setDel] = useState(false);

  // Changing the weight rescales the macros in proportion.
  const changeGrams = (g: number | undefined) => {
    if (entry.grams && g && grams) {
      const k = g / grams;
      setP(r1((p ?? 0) * k));
      setC(r1((c ?? 0) * k));
      setF(r1((f ?? 0) * k));
    }
    setGrams(g);
  };
  const m: Macro = { p: p ?? 0, c: c ?? 0, f: f ?? 0 };
  const kcal = kcalOf(m, other ?? 0);

  return (
    <Sheet title="Edit entry" onClose={onClose}>
      <label className="field">
        <span>Name</span>
        <input className="input text" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {entry.grams !== undefined && <NumField label="Weight" unit="g" value={grams} onChange={changeGrams} />}
      <div className="grid3">
        <NumField label="Protein" unit="g" value={p} onChange={setP} />
        <NumField label="Carbs" unit="g" value={c} onChange={setC} />
        <NumField label="Fat" unit="g" value={f} onChange={setF} />
      </div>
      <NumField label="Extra kcal" unit="kcal" value={other} onChange={setOther} decimals={false} />
      {!!other && <p className="small muted">Saving moves these calories into carbs ({r1((other ?? 0) / 4)} g).</p>}
      <div className="pills" role="group" aria-label="Meal">
        {MEALS.map((n) => (
          <button key={n} className="pill" aria-pressed={meal === n} onClick={() => setMeal(n)}>Meal {n}</button>
        ))}
      </div>
      <div className="card tight row between">
        <span className="label">Total</span>
        <span className="sg" style={{ fontSize: 22 }}>{kcal} kcal</span>
      </div>
      <SheetActions>
        <div className="row">
          <button className="btn danger grow" onClick={() => setDel(true)}>Delete</button>
          <button
            className="btn primary grow"
            onClick={() => {
              actions.updateFood(entry.id, { name: name.trim() || entry.name, grams, p: m.p, c: m.c + (other ?? 0) / 4, f: m.f, other: undefined, kcal, meal });
              onClose();
            }}
          >
            Save
          </button>
        </div>
      </SheetActions>
      {del && (
        <Confirm
          title="Delete this entry?"
          body={`${entry.name} (${r0(entry.kcal)} kcal) will be removed from this day.`}
          action="Delete"
          onNo={() => setDel(false)}
          onYes={() => {
            actions.deleteFood(entry.id);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}
