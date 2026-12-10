import { NextResponse } from "next/server";
import { authorise, charge, parseBody, upstreamError } from "@/lib/http";
import { relatePairs } from "@/lib/inference";
import { rankMapping } from "@/lib/map";
import { mapSchema } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 120;

/** POST /api/v1/map  {terms, taxonomy, top?} -> for each term, the taxonomy nodes it most likely falls under. */
export async function POST(req: Request) {
  const body = await parseBody(req, mapSchema);
  if ("response" in body) return body.response;
  const { terms, taxonomy, top } = body.data;
  const pairs = terms.flatMap((a) => taxonomy.map((b) => ({ a, b })));
  const auth = await authorise(req, pairs.length);
  if ("response" in auth) return auth.response;
  try {
    const { info, results } = await relatePairs(auth.caller.store, pairs);
    await charge(auth.caller, pairs.length);
    return NextResponse.json(
      { model: info.model, mode: info.mode, pairs: pairs.length, mapping: rankMapping(terms, taxonomy, results, top) },
      { headers: auth.caller.rateHeaders },
    );
  } catch (e) {
    return upstreamError(e);
  }
}
