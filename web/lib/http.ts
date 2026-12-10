import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { isDemo, NotInDemo } from "./demo";
import { lookupKey, type KeyRecord } from "./keys";
import { addUsage, perMinute, usage } from "./limits";
import { PLANS } from "./plans";
import { getStore, type Store } from "./store";

export const error = (status: number, message: string, headers?: Record<string, string>) =>
  NextResponse.json({ error: message }, { status, headers });

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<{ data: T } | { response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { response: error(400, "body must be JSON") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { response: error(422, `${issue.path.join(".") || "body"}: ${issue.message}`) };
  }
  return { data: parsed.data };
}

export interface Caller {
  store: Store;
  key: KeyRecord & { hash: string };
  rateHeaders: Record<string, string>;
}

/**
 * Check the API key, the per-minute limit and the monthly allowance for `pairs` pairs.
 * Usage is added only after the request succeeds (see `charge`).
 */
export async function authorise(req: Request, pairs: number): Promise<{ caller: Caller } | { response: NextResponse }> {
  const store = getStore();
  if (isDemo()) {
    // Demo mode: no keys; a per-IP limit keeps the open endpoints from being hammered.
    const w = await perMinute(store, `demo:${clientIp(req)}`, 30);
    const rateHeaders = { "x-ratelimit-limit": "30", "x-ratelimit-remaining": String(w.remaining), "x-ratelimit-reset": String(w.resetSeconds) };
    if (!w.ok) return { response: error(429, "rate limit exceeded", { ...rateHeaders, "retry-after": String(w.resetSeconds) }) };
    return { caller: { store, key: { owner: "demo", plan: "free", created: "", hash: `demo-${clientIp(req)}` }, rateHeaders } };
  }
  const header = req.headers.get("authorization") ?? "";
  const raw = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!raw) return { response: error(401, "missing API key: send Authorization: Bearer <key>") };
  const key = await lookupKey(store, raw);
  if (!key) return { response: error(401, "invalid API key") };

  const plan = PLANS[key.plan];
  const w = await perMinute(store, key.hash, plan.rpm);
  const rateHeaders = {
    "x-ratelimit-limit": String(w.limit),
    "x-ratelimit-remaining": String(w.remaining),
    "x-ratelimit-reset": String(w.resetSeconds),
  };
  if (!w.ok) return { response: error(429, "rate limit exceeded", { ...rateHeaders, "retry-after": String(w.resetSeconds) }) };
  if (!plan.overage && (await usage(store, key.owner)) + pairs > plan.monthlyPairs) {
    return { response: error(402, `monthly allowance of ${plan.monthlyPairs} pairs used up on the ${key.plan} plan`, rateHeaders) };
  }
  return { caller: { store, key, rateHeaders } };
}

export async function charge(caller: Caller, pairs: number) {
  await addUsage(caller.store, caller.key.owner, pairs);
}

/** The client's IP as Vercel reports it, for limits on the public playground. */
export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
}

export function upstreamError(e: unknown) {
  if (e instanceof NotInDemo) {
    return error(422, `${e.message}. This demo answers only its ten example pairs; see /docs for the list.`);
  }
  console.error("model service error:", e instanceof Error ? e.message : e);
  return error(502, "the model service is unavailable, please retry shortly");
}
