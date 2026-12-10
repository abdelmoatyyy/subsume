import { NextResponse } from "next/server";
import { AccountExists, signUp } from "@/lib/accounts";
import { isDemo } from "@/lib/demo";
import { clientIp, error, parseBody } from "@/lib/http";
import { perMinute } from "@/lib/limits";
import { signupSchema } from "@/lib/schema";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

/** POST /api/signup  {email, terms: true} -> a free API key, shown once. */
export async function POST(req: Request) {
  const body = await parseBody(req, signupSchema);
  if ("response" in body) return body.response;
  const store = getStore();
  const w = await perMinute(store, `signup:${clientIp(req)}`, 3);
  if (!w.ok) return error(429, "too many sign-ups from this address; try again in a minute", { "retry-after": String(w.resetSeconds) });
  try {
    const { key, account } = await signUp(store, body.data.email);
    return NextResponse.json(
      { key, plan: account.plan, email: account.email, demo: isDemo(), note: "Store this key now: it is shown only once." },
      { status: 201, headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof AccountExists) {
      return error(409, "this email already has a key. Use your account page to replace it, or write to us if you lost it.");
    }
    throw e;
  }
}
