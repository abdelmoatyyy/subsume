import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

/** The few storage operations the gateway needs. Upstash Redis in production, memory for local development. */
export interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  /** Increment a counter by `by`; set its expiry when it is created. Returns the new value. */
  incr(key: string, by: number, ttlSeconds?: number): Promise<number>;
  push(key: string, value: unknown, maxLength: number): Promise<void>;
  del(key: string): Promise<void>;
  ping(): Promise<boolean>;
  readonly kind: "upstash" | "memory";
}

class UpstashStore implements Store {
  readonly kind = "upstash" as const;
  constructor(private r: Redis) {}
  async get<T>(key: string) {
    return (await this.r.get<T>(key)) ?? null;
  }
  async set(key: string, value: unknown, ttl?: number) {
    if (ttl) await this.r.set(key, value, { ex: ttl });
    else await this.r.set(key, value);
  }
  async incr(key: string, by: number, ttl?: number) {
    const p = this.r.pipeline();
    p.incrby(key, by);
    if (ttl) p.expire(key, ttl, "NX");
    const [n] = (await p.exec()) as [number, ...unknown[]];
    return n;
  }
  async push(key: string, value: unknown, max: number) {
    const p = this.r.pipeline();
    p.lpush(key, JSON.stringify(value));
    p.ltrim(key, 0, max - 1);
    await p.exec();
  }
  async del(key: string) {
    await this.r.del(key);
  }
  async ping() {
    try {
      return (await this.r.ping()) === "PONG";
    } catch {
      return false;
    }
  }
}

export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private m = new Map<string, { v: unknown; exp: number }>();
  private live(key: string) {
    const e = this.m.get(key);
    if (e && e.exp && e.exp < Date.now()) {
      this.m.delete(key);
      return undefined;
    }
    return e;
  }
  async get<T>(key: string) {
    return (this.live(key)?.v as T) ?? null;
  }
  async set(key: string, v: unknown, ttl?: number) {
    this.m.set(key, { v, exp: ttl ? Date.now() + ttl * 1000 : 0 });
  }
  async incr(key: string, by: number, ttl?: number) {
    const e = this.live(key);
    const n = ((e?.v as number) ?? 0) + by;
    this.m.set(key, { v: n, exp: e?.exp ?? (ttl ? Date.now() + ttl * 1000 : 0) });
    return n;
  }
  async push(key: string, value: unknown, max: number) {
    const list = ((this.live(key)?.v as unknown[]) ?? []).slice(0, max - 1);
    this.m.set(key, { v: [value, ...list], exp: 0 });
  }
  async del(key: string) {
    this.m.delete(key);
  }
  async ping() {
    return true;
  }
}

let store: Store | undefined;

/** Upstash when its variables are set (the Vercel Marketplace integration sets KV_REST_API_*), else memory. */
export function getStore(): Store {
  if (store) return store;
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) {
    store = new UpstashStore(new Redis({ url, token }));
  } else {
    const demo = process.env.DEMO_MODE === "1" || !process.env.INFERENCE_URL;
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_MEMORY_STORE !== "1" && !demo) {
      throw new Error("Redis is not configured: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN");
    }
    const mem = new MemoryStore();
    // Local development: a fixed key from DEV_API_KEY works without Redis.
    if (process.env.DEV_API_KEY) {
      void mem.set(`apikey:${createHash("sha256").update(process.env.DEV_API_KEY).digest("hex")}`, {
        owner: "local developer",
        plan: "startup",
        created: new Date(0).toISOString(),
      });
    }
    store = mem;
  }
  return store;
}

export function setStoreForTests(s: Store | undefined) {
  store = s;
}
