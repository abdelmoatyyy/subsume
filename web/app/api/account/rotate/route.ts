import { NextResponse } from "next/server";
import { rotateKey } from "@/lib/accounts";
import { clientIp, error } from "@/lib/http";
import { lookupKey } from "@/lib/keys";
import { perMinute } from "@/lib/limits";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

/** POST /api/account/rotate  (Bearer key) -> a new key; the old one stops working. */
export async function POST(req: Request) {
  const store = getStore();
  const h = req.headers.get("authorization") ?? "";
  const key = await lookupKey(store, h.startsWith("Bearer ") ? h.slice(7).trim() : "");
  if (!key) return error(401, "invalid API key");
  const w = await perMinute(store, `rotate:${clientIp(req)}`, 5);
  if (!w.ok) return error(429, "too many key changes; wait a minute");
  const fresh = await rotateKey(store, key);
  return NextResponse.json({ key: fresh, note: "Your old key no longer works. Store this one now." }, { headers: { "cache-control": "no-store" } });
}
