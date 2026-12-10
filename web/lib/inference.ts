import { DEMO_MODEL, demoAnswer, isDemo, NotInDemo } from "./demo";
import { fromScores, mirror, normalise, type RelateResult, type Scores } from "./relations";
import type { Pair } from "./schema";
import type { Store } from "./store";

const CACHE_TTL = 60 * 60 * 24 * 30; // 30 days
const CHUNK = 512;

export interface ModelInfo {
  model: string;
  mode: string;
}

/** Base URL of the private model service: the Vercel service binding, or a URL set by hand elsewhere. */
function inferenceUrl(): string {
  const url = process.env.INFERENCE_URL;
  if (!url) throw new Error("INFERENCE_URL is not set");
  return url.endsWith("/") ? url : `${url}/`;
}

async function callModel(pairs: Pair[]): Promise<{ info: ModelInfo; results: RelateResult[] }> {
  const res = await fetch(new URL("v1/relate", inferenceUrl()), {
    method: "POST",
    headers: { "content-type": "application/json", "x-service-token": process.env.SERVICE_TOKEN ?? "" },
    body: JSON.stringify({ pairs }),
    signal: AbortSignal.timeout(Number(process.env.INFERENCE_TIMEOUT_MS ?? 60_000)),
  });
  if (!res.ok) throw new Error(`model service answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { model: string; mode: string; results: RelateResult[] };
  return { info: { model: body.model, mode: body.mode }, results: body.results };
}

/** One cache entry per unordered pair: stored in alphabetical order, mirrored when asked the other way. */
function cacheKey(p: Pair): { key: string; swapped: boolean } {
  const a = normalise(p.a), b = normalise(p.b);
  const swapped = a > b;
  const version = process.env.MODEL_VERSION ?? "v1";
  return { key: `cache:${version}:${swapped ? `${b}|${a}` : `${a}|${b}`}`, swapped };
}

interface CacheEntry {
  scores: Scores;
  model: string;
  mode: string;
}

/**
 * Score pairs: answer from the cache where possible, send the rest to the model service in chunks.
 * Results come back in the order of `pairs`.
 */
export async function relatePairs(store: Store, pairs: Pair[]): Promise<{ info: ModelInfo; results: RelateResult[]; cached: number }> {
  if (isDemo()) {
    const results = pairs.map((p) => {
      const r = demoAnswer(p);
      if (!r) throw new NotInDemo(p);
      return r;
    });
    return { info: DEMO_MODEL, results, cached: 0 };
  }
  const keys = pairs.map(cacheKey);
  const hits = await Promise.all(keys.map((k) => store.get<CacheEntry>(k.key)));
  const results: (RelateResult | null)[] = hits.map((h, i) => {
    if (!h) return null;
    const r = fromScores(h.scores);
    return keys[i].swapped ? mirror(r) : r;
  });
  const firstHit = hits.find((h): h is CacheEntry => h !== null);
  let info: ModelInfo | null = firstHit ? { model: firstHit.model, mode: firstHit.mode } : null;

  const missing = results.flatMap((r, i) => (r ? [] : [i]));
  for (let s = 0; s < missing.length; s += CHUNK) {
    const idx = missing.slice(s, s + CHUNK);
    const out = await callModel(idx.map((i) => pairs[i]));
    info = out.info;
    await Promise.all(
      idx.map(async (i, j) => {
        const r = out.results[j];
        results[i] = r;
        const canonical = keys[i].swapped ? mirror(r) : r;
        await store.set(keys[i].key, { scores: canonical.scores, model: info!.model, mode: info!.mode } satisfies CacheEntry, CACHE_TTL);
      }),
    );
  }
  return { info: info ?? { model: "unknown", mode: "unknown" }, results: results as RelateResult[], cached: pairs.length - missing.length };
}

export async function modelHealth(): Promise<{ ok: boolean; detail: unknown }> {
  if (isDemo()) return { ok: true, detail: "demo mode: answers come from ten labelled examples, no model service" };
  try {
    const res = await fetch(new URL("health", inferenceUrl()), { signal: AbortSignal.timeout(5_000) });
    return { ok: res.ok, detail: await res.json() };
  } catch (e) {
    return { ok: false, detail: String(e) };
  }
}
