import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authorise, parseBody } from "@/lib/http";
import { feedbackSchema } from "@/lib/schema";

export const runtime = "nodejs";

/** POST /api/v1/feedback  {a, b, expected, consent?} -> stores a correction. Used for retraining only with consent. */
export async function POST(req: Request) {
  const body = await parseBody(req, feedbackSchema);
  if ("response" in body) return body.response;
  const auth = await authorise(req, 0);
  if ("response" in auth) return auth.response;
  const id = randomUUID();
  await auth.caller.store.push(
    "feedback",
    { id, ...body.data, key: auth.caller.key.hash.slice(0, 12), at: new Date().toISOString(), source: "api" },
    100_000,
  );
  return NextResponse.json({ id, stored: true }, { status: 201, headers: auth.caller.rateHeaders });
}
