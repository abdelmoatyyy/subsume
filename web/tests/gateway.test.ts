import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createKey, lookupKey } from "@/lib/keys";
import { perMinute, usage, addUsage } from "@/lib/limits";
import { rankMapping } from "@/lib/map";
import { fromScores, mirror } from "@/lib/relations";
import { batchSchema, mapSchema, pairSchema } from "@/lib/schema";
import { MemoryStore, setStoreForTests } from "@/lib/store";
import { relatePairs } from "@/lib/inference";

describe("relations", () => {
  it("mirrors narrower and broader", () => {
    const r = fromScores({ same: 0.1, narrower: 0.7, broader: 0.1, unrelated: 0.1 });
    expect(r.relation).toBe("narrower");
    expect(r.reverse).toBe("broader");
    const m = mirror(r);
    expect(m.relation).toBe("broader");
    expect(m.scores.narrower).toBe(0.1);
    expect(mirror(m)).toEqual(r);
  });
});

describe("schemas", () => {
  it("normalises spaces and rejects empty or long phrases", () => {
    expect(pairSchema.parse({ a: "  running   shoes ", b: "shoes" }).a).toBe("running shoes");
    expect(pairSchema.safeParse({ a: "   ", b: "x" }).success).toBe(false);
    expect(pairSchema.safeParse({ a: "x".repeat(201), b: "x" }).success).toBe(false);
  });
  it("caps batch size and map size", () => {
    const pairs = Array.from({ length: 101 }, () => ({ a: "a", b: "b" }));
    expect(batchSchema.safeParse({ pairs }).success).toBe(false);
    expect(mapSchema.safeParse({ terms: Array(50).fill("t"), taxonomy: Array(41).fill("n") }).success).toBe(false);
    expect(mapSchema.parse({ terms: ["t"], taxonomy: ["n"] }).top).toBe(3);
  });
});

describe("keys and limits", () => {
  it("stores only the hash and finds the key again", async () => {
    const s = new MemoryStore();
    const raw = await createKey(s, "a@b.com", "startup");
    expect(raw.startsWith("sk_")).toBe(true);
    expect(await s.get(`apikey:${raw}`)).toBeNull();
    expect((await lookupKey(s, raw))?.plan).toBe("startup");
    expect(await lookupKey(s, "sk_wrongwrongwrongwrongwrong")).toBeNull();
  });
  it("limits requests per minute", async () => {
    const s = new MemoryStore();
    const t = Date.UTC(2026, 0, 1, 12, 0, 5);
    for (let i = 0; i < 3; i++) expect((await perMinute(s, "k", 3, t)).ok).toBe(true);
    expect((await perMinute(s, "k", 3, t)).ok).toBe(false);
    expect((await perMinute(s, "k", 3, t + 60_000)).ok).toBe(true);
  });
  it("counts monthly usage", async () => {
    const s = new MemoryStore();
    await addUsage(s, "h", 5);
    await addUsage(s, "h", 7);
    expect(await usage(s, "h")).toBe(12);
  });
});

describe("map ranking", () => {
  it("picks the node the term most likely falls under", () => {
    const r = (same: number, narrower: number) => fromScores({ same, narrower, broader: 0, unrelated: 1 - same - narrower });
    const rows = rankMapping(["trail shoes"], ["kitchen", "running shoes"], [r(0, 0.1), r(0.1, 0.8)]);
    expect(rows[0].best?.node).toBe("running shoes");
    expect(rows[0].candidates.map((c) => c.node)).toEqual(["running shoes", "kitchen"]);
    const none = rankMapping(["x"], ["kitchen"], [r(0.1, 0.1)]);
    expect(none[0].best).toBeNull();
  });
});

describe("relatePairs with cache", () => {
  const calls: unknown[] = [];
  beforeEach(() => {
    calls.length = 0;
    process.env.INFERENCE_URL = "http://inference.test";
    process.env.SERVICE_TOKEN = "t";
    vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
      const { pairs } = JSON.parse(String(init.body));
      calls.push(pairs);
      return new Response(
        JSON.stringify({
          model: "stub", mode: "stub",
          results: pairs.map(() => fromScores({ same: 0.05, narrower: 0.85, broader: 0.05, unrelated: 0.05 })),
        }),
        { status: 200 },
      );
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setStoreForTests(undefined);
  });

  it("calls the model once and answers the reverse pair from the cache", async () => {
    const s = new MemoryStore();
    const first = await relatePairs(s, [{ a: "Trail running shoes", b: "running shoes" }]);
    expect(first.results[0].relation).toBe("narrower");
    expect(first.cached).toBe(0);
    const again = await relatePairs(s, [{ a: "running shoes", b: "trail running shoes" }]);
    expect(again.cached).toBe(1);
    expect(again.results[0].relation).toBe("broader");
    expect(calls).toHaveLength(1);
  });
});

describe("demo mode", () => {
  it("answers the ten pairs in either order and refuses others", async () => {
    const { demoAnswer, DEMO_EXAMPLES } = await import("@/lib/demo");
    expect(DEMO_EXAMPLES).toHaveLength(10);
    expect(new Set(DEMO_EXAMPLES.map((e) => e.relation)).size).toBe(4);
    expect(demoAnswer({ a: "From deep  Mediterranean sea", b: "in Mediterranean" })?.relation).toBe("narrower");
    expect(demoAnswer({ a: "in Mediterranean", b: "from deep Mediterranean Sea" })?.relation).toBe("broader");
    expect(demoAnswer({ a: "cats", b: "dogs" })).toBeNull();
  });
  it("relatePairs uses the table when no model service is configured", async () => {
    delete process.env.INFERENCE_URL;
    const out = await relatePairs(new MemoryStore(), [{ a: "on the grass", b: "by a tree" }]);
    expect(out.info.mode).toBe("demo");
    expect(out.results[0].relation).toBe("unrelated");
    await expect(relatePairs(new MemoryStore(), [{ a: "cats", b: "dogs" }])).rejects.toThrow("not one of the demo pairs");
  });
});

describe("accounts", () => {
  it("signs up once per email, shows usage and rotates the key", async () => {
    const { signUp, rotateKey, accountView, AccountExists } = await import("@/lib/accounts");
    const s = new MemoryStore();
    const { key, account } = await signUp(s, "  Ana@Shop.ES ");
    expect(account.email).toBe("ana@shop.es");
    await expect(signUp(s, "ana@shop.es")).rejects.toBeInstanceOf(AccountExists);
    const rec = (await lookupKey(s, key))!;
    await addUsage(s, rec.owner, 40);
    const view = await accountView(s, rec);
    expect(view).toMatchObject({ plan: "free", pairsUsed: 40, pairsIncluded: 1000 });
    const fresh = await rotateKey(s, rec);
    expect(await lookupKey(s, key)).toBeNull();
    expect((await lookupKey(s, fresh))?.owner).toBe("ana@shop.es");
    expect((await accountView(s, (await lookupKey(s, fresh))!)).pairsUsed).toBe(40); // usage follows the account
  });
  it("validates sign-up input", async () => {
    const { signupSchema } = await import("@/lib/schema");
    expect(signupSchema.safeParse({ email: "not-an-email", terms: true }).success).toBe(false);
    expect(signupSchema.safeParse({ email: "a@b.co", terms: false }).success).toBe(false);
    expect(signupSchema.safeParse({ email: "a@b.co", terms: true }).success).toBe(true);
  });
});
