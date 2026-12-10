import { NextResponse } from "next/server";
import { accountView } from "@/lib/accounts";
import { error } from "@/lib/http";
import { lookupKey } from "@/lib/keys";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/account  (Bearer key) -> plan and usage this month. */
export async function GET(req: Request) {
  const store = getStore();
  const h = req.headers.get("authorization") ?? "";
  const key = await lookupKey(store, h.startsWith("Bearer ") ? h.slice(7).trim() : "");
  if (!key) return error(401, "invalid API key");
  return NextResponse.json(await accountView(store, key), { headers: { "cache-control": "no-store" } });
}
