import { NextResponse } from "next/server";
import { authorise, charge, parseBody, upstreamError } from "@/lib/http";
import { relatePairs } from "@/lib/inference";
import { pairSchema } from "@/lib/schema";

export const runtime = "nodejs";

/** POST /api/v1/relate  {a, b} -> how A relates to B. */
export async function POST(req: Request) {
  const body = await parseBody(req, pairSchema);
  if ("response" in body) return body.response;
  const auth = await authorise(req, 1);
  if ("response" in auth) return auth.response;
  try {
    const { info, results } = await relatePairs(auth.caller.store, [body.data]);
    await charge(auth.caller, 1);
    return NextResponse.json({ a: body.data.a, b: body.data.b, ...results[0], model: info.model, mode: info.mode }, {
      headers: auth.caller.rateHeaders,
    });
  } catch (e) {
    return upstreamError(e);
  }
}
