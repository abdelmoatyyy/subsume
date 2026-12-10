import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { clientIp, error, parseBody } from "@/lib/http";
import { perMinute } from "@/lib/limits";
import { feedbackSchema } from "@/lib/schema";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

/** POST /api/playground/feedback  {a, b, expected, consent}: "this answer is wrong" from the playground. */
export async function POST(req: Request) {
  const body = await parseBody(req, feedbackSchema);
  if ("response" in body) return body.response;
  const store = getStore();
  const w = await perMinute(store, `fb:${clientIp(req)}`, 10);
  if (!w.ok) return error(429, "too many corrections, please wait a minute");
  const id = randomUUID();
  await store.push("feedback", { id, ...body.data, at: new Date().toISOString(), source: "playground" }, 100_000);
  return NextResponse.json({ id, stored: true }, { status: 201 });
}
