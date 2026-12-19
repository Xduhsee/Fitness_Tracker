import type { Macro } from './types';

// Open Food Facts: free, no key, CORS enabled.
const FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity';

export type Product = {
  code: string;
  name: string;
  brand?: string;
  per100: Macro;
  kcal100?: number;
  servingG?: number;
  complete: boolean; // false when the database has no macro data
};

type Raw = {
  code?: string;
  product_name?: string;
  brands?: string;
  nutriments?: Record<string, number | string | undefined>;
  serving_quantity?: number | string;
};

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : undefined;
};

function toProduct(raw: Raw): Product | undefined {
  const name = raw.product_name?.trim();
  if (!name) return undefined;
  const n = raw.nutriments ?? {};
  const p = num(n['proteins_100g']);
  const c = num(n['carbohydrates_100g']);
  const f = num(n['fat_100g']);
  return {
    code: raw.code ?? '',
    name,
    brand: raw.brands?.split(',')[0]?.trim() || undefined,
    per100: { p: p ?? 0, c: c ?? 0, f: f ?? 0 },
    kcal100: num(n['energy-kcal_100g']),
    servingG: num(raw.serving_quantity),
    complete: p !== undefined && c !== undefined && f !== undefined,
  };
}

// ---- network: timeouts, a second server, and honest error reasons

export type OffFailure = 'offline' | 'busy' | 'slow' | 'blocked' | 'limit';
export class OffError extends Error {
  constructor(public kind: OffFailure, public status?: number, public retryIn?: number, public host?: string) {
    super(kind);
  }
}

// Open Food Facts asks apps to stay under roughly 10 searches a minute (and 100 product lookups).
// Going over gets the whole phone refused for a while, which looked like "lookup randomly stops working".
const SEARCHES_PER_MIN = 8;
const searchTimes: number[] = [];
let cooldownUntil = 0;

function cooldownLeft() {
  return Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
}
function takeSearchSlot() {
  const now = Date.now();
  while (searchTimes.length && now - searchTimes[0] > 60000) searchTimes.shift();
  if (searchTimes.length >= SEARCHES_PER_MIN) throw new OffError('limit', undefined, Math.max(1, Math.ceil((60000 - (now - searchTimes[0])) / 1000)));
  searchTimes.push(now);
}

// ---- small on-phone cache: repeat searches and scans cost nothing and work offline
const KS = 'ft.off.s';
const KB = 'ft.off.b';
function readCache<T>(key: string): Record<string, T> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, T>;
  } catch {
    return {};
  }
}
function writeCache<T>(key: string, k: string, v: T, max: number) {
  try {
    const c = readCache<T>(key);
    delete c[k];
    c[k] = v; // insertion order doubles as recency
    const keys = Object.keys(c);
    for (const old of keys.slice(0, Math.max(0, keys.length - max))) delete c[old];
    localStorage.setItem(key, JSON.stringify(c));
  } catch {
    /* storage full or blocked: the cache is optional */
  }
}

const HOSTS = ['https://world.openfoodfacts.org', 'https://us.openfoodfacts.org'];
const SEARCH_HOST = 'https://search.openfoodfacts.org';
export const TIMEOUT_MS = 10000;

async function fetchJson<T>(url: string, outer?: AbortSignal, missing404?: T, ms = TIMEOUT_MS): Promise<T> {
  const host = url.replace(/^https?:\/\//, '').split('/')[0];
  const ac = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => {
    timedOut = true;
    ac.abort();
  }, ms);
  const onOuter = () => ac.abort();
  outer?.addEventListener('abort', onOuter);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (res.status === 429) {
      const wait = Math.min(120, Math.max(15, parseInt(res.headers.get('retry-after') ?? '', 10) || 30));
      cooldownUntil = Date.now() + wait * 1000;
      throw new OffError('limit', 429, wait, host);
    }
    // For a single product the database answers 404 when it simply has no entry for that barcode. That is an answer, not an outage.
    if (res.status === 404 && missing404 !== undefined) return missing404;
    if (res.status >= 500) throw new OffError('busy', res.status, undefined, host);
    if (res.status === 401 || res.status === 403) throw new OffError('blocked', res.status, undefined, host);
    if (!res.ok) throw new OffError('busy', res.status, undefined, host);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof OffError) throw e;
    if (outer?.aborted) throw e; // the caller cancelled (typed another letter); not a failure
    if (timedOut) throw new OffError('slow', undefined, undefined, host);
    throw new OffError(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'busy', undefined, undefined, host);
  } finally {
    clearTimeout(t);
    outer?.removeEventListener('abort', onOuter);
  }
}

/** Tries each server in turn, then the same server once more. Cancels are passed straight through. */
async function getFrom<T>(path: string, signal?: AbortSignal, missing404?: T): Promise<T> {
  if (cooldownLeft() > 0) throw new OffError('limit', 429, cooldownLeft());
  let last: unknown;
  for (const base of [...HOSTS, HOSTS[0]]) {
    try {
      return await fetchJson<T>(base + path, signal, missing404);
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
      if (e instanceof OffError && (e.kind === 'offline' || e.kind === 'limit')) break; // another server won't help
    }
  }
  throw last;
}

/** Short technical tag so a failure can be reported precisely, e.g. "HTTP 403 · world.openfoodfacts.org". */
function detail(e: unknown): string {
  if (!(e instanceof OffError)) return '';
  const bits = [e.status ? `HTTP ${e.status}` : e.kind === 'busy' ? 'no response' : e.kind === 'slow' ? 'timed out' : '', e.host ?? ''].filter(Boolean);
  return bits.length ? ` [${bits.join(' · ')}]` : '';
}

/** What to tell the person. */
export function explain(e: unknown): string {
  return explainBase(e) + detail(e);
}

function explainBase(e: unknown): string {
  const k = e instanceof OffError ? e.kind : 'busy';
  if (k === 'offline') return "You're offline. Use Grams or Saved, or try again with a connection.";
  if (k === 'limit') {
    const n = e instanceof OffError && e.retryIn ? e.retryIn : 30;
    return `Too many lookups in a short time. The food database only allows about 10 searches a minute. Wait ${n} seconds and try again, or use Saved or Grams.`;
  }
  if (k === 'slow') return 'The food database is slow right now. Try again in a minute, or use Grams.';
  if (k === 'blocked') return 'The food database refused the request. A VPN, Private Relay or content blocker can cause this. Try turning it off, or use Grams.';
  return 'The food database is busy or down right now. Try again in a minute, or use Grams.';
}

export async function byBarcode(code: string, signal?: AbortSignal): Promise<Product | undefined> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 6) return undefined;
  const hit = readCache<Product>(KB)[clean];
  if (hit) return hit;
  const j = await getFrom<{ status?: number; product?: Raw }>(`/api/v2/product/${clean}.json?fields=${FIELDS}`, signal, { status: 0 });
  if (j.status !== 1 || !j.product) return undefined;
  const p = toProduct({ ...j.product, code: clean });
  if (p?.complete) writeCache(KB, clean, p, 150);
  return p;
}

type SalHit = Omit<Raw, 'brands'> & { brands?: string | string[] };

async function searchNew(term: string, signal?: AbortSignal, ms?: number): Promise<Product[]> {
  const url = `${SEARCH_HOST}/search?q=${encodeURIComponent(term)}&page_size=40&fields=${FIELDS}`;
  const j = await fetchJson<{ hits?: SalHit[] }>(url, signal, undefined, ms);
  return (j.hits ?? [])
    .map((h) => toProduct({ ...h, brands: Array.isArray(h.brands) ? h.brands.join(',') : h.brands }))
    .filter((x): x is Product => !!x && x.complete);
}

export async function search(q: string, signal?: AbortSignal): Promise<Product[]> {
  const term = q.trim().toLowerCase().replace(/\s+/g, ' ');
  if (term.length < 3) return [];
  const hit = readCache<Product[]>(KS)[term];
  if (hit) return hit;
  if (cooldownLeft() > 0) throw new OffError('limit', 429, cooldownLeft());
  takeSearchSlot();
  const out = await searchNet(term, signal);
  if (out.length) writeCache(KS, term, out, 40);
  return out;
}

// ---- relevance: the legacy search matches words anywhere (ingredients, categories), so "whole egg" returns mayonnaise and foie gras.
const fold = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

/** Keeps products whose name or brand holds every word typed, best match first. Falls back to partial matches rather than nothing. */
export function refine(term: string, list: Product[]): { list: Product[]; good: number } {
  const q = fold(term).trim();
  const tokens = q.split(/\s+/).filter(Boolean);
  if (!tokens.length) return { list, good: list.length };
  const scored = list.map((p) => {
    const name = fold(p.name);
    const hay = name + ' ' + fold(p.brand ?? '');
    const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const hit = tokens.filter((t) => hay.includes(t)).length;
    const wholeWord = tokens.filter((t) => words.includes(t) || words.includes(t.replace(/s$/, '')) || words.includes(t + 's')).length;
    let score = hit * 10 + wholeWord * 6 - name.length / 12;
    if (name === q) score += 100;
    else if (name.startsWith(q)) score += 50;
    else if (name.includes(q)) score += 30;
    return { p, all: hit === tokens.length, hit, score };
  });
  const all = scored.filter((x) => x.all).sort((a, b) => b.score - a.score);
  if (all.length) return { list: all.map((x) => x.p), good: all.length };
  const some = scored.filter((x) => x.hit > 0 && fold(x.p.name).includes(tokens[0]!)).sort((a, b) => b.score - a.score);
  return { list: some.map((x) => x.p), good: 0 };
}

const merge = (a: Product[], b: Product[]) => {
  const seen = new Set(a.map((x) => x.code || x.name));
  return [...a, ...b.filter((x) => !seen.has(x.code || x.name))];
};

async function searchNet(term: string, signal?: AbortSignal): Promise<Product[]> {
  const path = `/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=40&fields=${FIELDS}`;
  let legacy: Product[] = [];
  let legacyErr: unknown;
  try {
    const j = await getFrom<{ products?: Raw[] }>(path, signal);
    legacy = (j.products ?? []).map(toProduct).filter((x): x is Product => !!x && x.complete);
  } catch (e) {
    if (signal?.aborted) throw e;
    if (e instanceof OffError && e.kind === 'limit') throw e;
    legacyErr = e;
  }
  let r = refine(term, legacy);
  // The older search is the one that falls over most, and its ranking is loose. Ask the newer search service when it failed or found few close matches.
  if (legacyErr || r.good < 8) {
    try {
      const extra = await searchNew(term, signal, legacyErr ? undefined : 4000);
      r = refine(term, merge(legacy, extra));
    } catch (e2) {
      if (signal?.aborted) throw e2;
      if (legacyErr) throw legacyErr;
    }
  }
  return r.list.slice(0, 30);
}
