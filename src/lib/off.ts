import type { Macro } from './types';

// Open Food Facts: free, no key, CORS enabled.
const BASE = 'https://world.openfoodfacts.org';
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

async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function byBarcode(code: string, signal?: AbortSignal): Promise<Product | undefined> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 6) return undefined;
  const j = await get<{ status?: number; product?: Raw }>(`${BASE}/api/v2/product/${clean}.json?fields=${FIELDS}`, signal);
  if (j.status !== 1 || !j.product) return undefined;
  return toProduct({ ...j.product, code: clean });
}

export async function search(q: string, signal?: AbortSignal): Promise<Product[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  const url = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`;
  const j = await get<{ products?: Raw[] }>(url, signal);
  return (j.products ?? []).map(toProduct).filter((x): x is Product => !!x && x.complete);
}
