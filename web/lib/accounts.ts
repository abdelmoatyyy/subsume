import { createKey, hashKey, type KeyRecord } from "./keys";
import { usage } from "./limits";
import { PLANS, type PlanName } from "./plans";
import type { Store } from "./store";

export interface Account {
  email: string;
  plan: PlanName;
  keyHash: string;
  created: string;
}

export const normEmail = (e: string) => e.trim().toLowerCase();
const accountKey = (email: string) => `account:${normEmail(email)}`;

export class AccountExists extends Error {}

/** Open a free account: one key per email. The raw key is returned once. */
export async function signUp(store: Store, email: string): Promise<{ key: string; account: Account }> {
  const e = normEmail(email);
  if (await store.get<Account>(accountKey(e))) throw new AccountExists(e);
  const key = await createKey(store, e, "free");
  const account: Account = { email: e, plan: "free", keyHash: hashKey(key), created: new Date().toISOString() };
  await store.set(accountKey(e), account);
  return { key, account };
}

/** Replace a key with a new one; the old key stops working at once. */
export async function rotateKey(store: Store, current: KeyRecord & { hash: string }): Promise<string> {
  const fresh = await createKey(store, current.owner, current.plan);
  await store.del(`apikey:${current.hash}`);
  const acc = await store.get<Account>(accountKey(current.owner));
  if (acc) await store.set(accountKey(current.owner), { ...acc, keyHash: hashKey(fresh) });
  return fresh;
}

export async function accountView(store: Store, key: KeyRecord & { hash: string }) {
  const plan = PLANS[key.plan];
  const used = await usage(store, key.owner); // per account, so it survives key replacement
  const now = new Date();
  const resets = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return {
    email: key.owner,
    plan: key.plan,
    pairsUsed: used,
    pairsIncluded: plan.monthlyPairs === Number.MAX_SAFE_INTEGER ? null : plan.monthlyPairs,
    requestsPerMinute: plan.rpm,
    resets,
  };
}
