import { NextResponse } from "next/server";
import { modelHealth } from "@/lib/inference";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health: gateway, store and model service status. */
export async function GET() {
  let store: { ok: boolean; kind?: string; error?: string };
  try {
    const s = getStore();
    store = { ok: await s.ping(), kind: s.kind };
  } catch (e) {
    store = { ok: false, error: String(e) };
  }
  const model = await modelHealth();
  const ok = store.ok && model.ok;
  return NextResponse.json({ ok, store, model }, { status: ok ? 200 : 503 });
}
