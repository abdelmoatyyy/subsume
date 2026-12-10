import { NextResponse } from "next/server";
import { authorise, charge, parseBody, upstreamError } from "@/lib/http";
import { relatePairs } from "@/lib/inference";
import { batchSchema } from "@/lib/schema";

export const runtime = "nodejs";

/** POST /api/v1/relate/batch  {pairs: [{a, b}, ...]} (up to 100) -> one result per pair, same order. */
export async function POST(req: Request) {
  const body = await parseBody(req, batchSchema);
  if ("response" in body) return body.response;
  const n = body.data.pairs.length;
  const auth = await authorise(req, n);
  if ("response" in auth) return auth.response;
  try {
    const { info, results, cached } = await relatePairs(auth.caller.store, body.data.pairs);
    await charge(auth.caller, n);
    return NextResponse.json(
      { model: info.model, mode: info.mode, cached, results: results.map((r, i) => ({ ...body.data.pairs[i], ...r })) },
      { headers: auth.caller.rateHeaders },
    );
  } catch (e) {
    return upstreamError(e);
  }
}
