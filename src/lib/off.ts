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

export type OffFailure = 'offline' | 'busy' | 'slow' | 'blocked';
export class OffError extends Error {
  constructor(public kind: OffFailure, public status?: number) {
    super(kind);
  }
}

const HOSTS = ['https://world.openfoodfacts.org', 'https://us.openfoodfacts.org'];
const SEARCH_HOST = 'https://search.openfoodfacts.org';
export const TIMEOUT_MS = 10000;

async function fetchJson<T>(url: string, outer?: AbortSignal): Promise<T> {
  const ac = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => {
    timedOut = true;
    ac.abort();
  }, TIMEOUT_MS);
  const onOuter = () => ac.abort();
  outer?.addEventListener('abort', onOuter);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (res.status === 429 || res.status >= 500) throw new OffError('busy', res.status);
    if (res.status === 401 || res.status === 403) throw new OffError('blocked', res.status);
    if (!res.ok) throw new OffError('busy', res.status);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof OffError) throw e;
    if (outer?.aborted) throw e; // the caller cancelled (typed another letter); not a failure
    if (timedOut) throw new OffError('slow');
    throw new OffError(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'busy');
  } finally {
    clearTimeout(t);
    outer?.removeEventListener('abort', onOuter);
  }
}

/** Tries each server in turn, then the same server once more. Cancels are passed straight through. */
async function getFrom<T>(path: string, signal?: AbortSignal): Promise<T> {
  let last: unknown;
  for (const base of [...HOSTS, HOSTS[0]]) {
    try {
      return await fetchJson<T>(base + path, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
      if (e instanceof OffError && e.kind === 'offline') break;
    }
  }
  throw last;
}

/** What to tell the person. */
export function explain(e: unknown): string {
  const k = e instanceof OffError ? e.kind : 'busy';
  if (k === 'offline') return "You're offline. Use Grams or Saved, or try again with a connection.";
  if (k === 'slow') return 'The food database is slow right now. Try again in a minute, or use Grams.';
  if (k === 'blocked') return 'The food database refused the request. A VPN, Private Relay or content blocker can cause this. Try turning it off, or use Grams.';
  return 'The food database is busy or down right now. Try again in a minute, or use Grams.';
}

export async function byBarcode(code: string, signal?: AbortSignal): Promise<Product | undefined> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 6) return undefined;
  const j = await getFrom<{ status?: number; product?: Raw }>(`/api/v2/product/${clean}.json?fields=${FIELDS}`, signal);
  if (j.status !== 1 || !j.product) return undefined;
  return toProduct({ ...j.product, code: clean });
}

type SalHit = Omit<Raw, 'brands'> & { brands?: string | string[] };

async function searchNew(term: string, signal?: AbortSignal): Promise<Product[]> {
  const url = `${SEARCH_HOST}/search?q=${encodeURIComponent(term)}&page_size=20&fields=${FIELDS}`;
  const j = await fetchJson<{ hits?: SalHit[] }>(url, signal);
  return (j.hits ?? [])
    .map((h) => toProduct({ ...h, brands: Array.isArray(h.brands) ? h.brands.join(',') : h.brands }))
    .filter((x): x is Product => !!x && x.complete);
}

export async function search(q: string, signal?: AbortSignal): Promise<Product[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  const path = `/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`;
  try {
    const j = await getFrom<{ products?: Raw[] }>(path, signal);
    return (j.products ?? []).map(toProduct).filter((x): x is Product => !!x && x.complete);
  } catch (e) {
    if (signal?.aborted) throw e;
    // The older search endpoint is the one that falls over most. Try the newer search service before giving up.
    try {
      return await searchNew(term, signal);
    } catch (e2) {
      if (signal?.aborted) throw e2;
      throw e;
    }
  }
}
