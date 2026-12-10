import type { Store } from "./store";

export interface WindowResult {
  ok: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

/** Fixed one-minute window: at most `limit` requests per id per minute. */
export async function perMinute(store: Store, id: string, limit: number, now = Date.now()): Promise<WindowResult> {
  const minute = Math.floor(now / 60_000);
  const n = await store.incr(`rl:${id}:${minute}`, 1, 120);
  return {
    ok: n <= limit,
    limit,
    remaining: Math.max(0, limit - n),
    resetSeconds: 60 - Math.floor((now % 60_000) / 1000),
  };
}

export const monthKey = (hash: string, d = new Date()) =>
  `usage:${hash}:${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** Pairs scored this month for a key. */
export async function usage(store: Store, hash: string): Promise<number> {
  return (await store.get<number>(monthKey(hash))) ?? 0;
}

export async function addUsage(store: Store, hash: string, pairs: number): Promise<number> {
  return store.incr(monthKey(hash), pairs, 60 * 60 * 24 * 400);
}
