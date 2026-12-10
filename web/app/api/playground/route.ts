import { NextResponse } from "next/server";
import { clientIp, error, parseBody, upstreamError } from "@/lib/http";
import { relatePairs } from "@/lib/inference";
import { perMinute } from "@/lib/limits";
import { pairSchema } from "@/lib/schema";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

const PER_MINUTE = Number(process.env.PLAYGROUND_PER_MINUTE ?? 10);

/** POST /api/playground  {a, b}: the public demo. No key; a few calls per minute per IP. */
export async function POST(req: Request) {
  const body = await parseBody(req, pairSchema);
  if ("response" in body) return body.response;
  const store = getStore();
  const w = await perMinute(store, `ip:${clientIp(req)}`, PER_MINUTE);
  if (!w.ok) return error(429, `the playground allows ${PER_MINUTE} questions a minute; get an API key for more`, { "retry-after": String(w.resetSeconds) });
  try {
    const { info, results } = await relatePairs(store, [body.data]);
    return NextResponse.json({ a: body.data.a, b: body.data.b, ...results[0], model: info.model, mode: info.mode });
  } catch (e) {
    return upstreamError(e);
  }
}
