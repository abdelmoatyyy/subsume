import { createHash, randomBytes } from "node:crypto";
import type { PlanName } from "./plans";
import type { Store } from "./store";

export interface KeyRecord {
  owner: string;
  plan: PlanName;
  created: string;
}

export const hashKey = (raw: string) => createHash("sha256").update(raw).digest("hex");

/** Create an API key. The raw key is returned once; only its hash is stored. */
export async function createKey(store: Store, owner: string, plan: PlanName): Promise<string> {
  const raw = `sk_${randomBytes(24).toString("base64url")}`;
  const rec: KeyRecord = { owner, plan, created: new Date().toISOString() };
  await store.set(`apikey:${hashKey(raw)}`, rec);
  return raw;
}

export async function lookupKey(store: Store, raw: string): Promise<(KeyRecord & { hash: string }) | null> {
  if (!/^sk_[A-Za-z0-9_-]{20,}$/.test(raw)) return null;
  const hash = hashKey(raw);
  const rec = await store.get<KeyRecord>(`apikey:${hash}`);
  return rec ? { ...rec, hash } : null;
}
