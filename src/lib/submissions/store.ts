/**
 * Submission status store and idempotency (server only).
 *
 * Default: in-memory, per server instance (best effort; resets on cold start).
 * Durable: Upstash Redis over its REST API when SUBMISSION_STORE_REST_URL and
 * SUBMISSION_STORE_REST_TOKEN are set (Vercel's Upstash integration names
 * KV_REST_API_URL / KV_REST_API_TOKEN also work). Only SubmissionStatus records
 * and reference pointers are stored: never names, contact details or messages.
 * Store errors are logged and never block a submission.
 */
import type { SubmissionStatus } from "./types";

export type Fetch = typeof fetch;

export interface SubmissionStore {
  readonly kind: "memory" | "redis";
  /** The reference already accepted for this key, if any. */
  getReference(key: string): Promise<string | null>;
  /** Point a key (idempotency key or fingerprint) at an accepted reference. */
  rememberReference(key: string, reference: string, ttlSeconds: number): Promise<void>;
  saveStatus(status: SubmissionStatus, ttlSeconds: number): Promise<void>;
  getStatus(reference: string): Promise<SubmissionStatus | null>;
}

export function createMemoryStore(now: () => number = Date.now): SubmissionStore {
  const refs = new Map<string, { ref: string; until: number }>();
  const statuses = new Map<string, { s: SubmissionStatus; until: number }>();
  const prune = () => {
    const t = now();
    if (refs.size > 5000) for (const [k, v] of refs) if (v.until <= t) refs.delete(k);
    if (statuses.size > 5000) for (const [k, v] of statuses) if (v.until <= t) statuses.delete(k);
  };
  return {
    kind: "memory",
    async getReference(key) {
      const hit = refs.get(key);
      return hit && hit.until > now() ? hit.ref : null;
    },
    async rememberReference(key, ref, ttl) {
      refs.set(key, { ref, until: now() + ttl * 1000 });
      prune();
    },
    async saveStatus(s, ttl) {
      statuses.set(s.reference, { s, until: now() + ttl * 1000 });
      prune();
    },
    async getStatus(reference) {
      const hit = statuses.get(reference);
      return hit && hit.until > now() ? hit.s : null;
    },
  };
}

export type RedisRestConfig = { url: string; token: string };

export function readStoreConfig(env: NodeJS.ProcessEnv = process.env): RedisRestConfig | null {
  const url = (env.SUBMISSION_STORE_REST_URL ?? env.KV_REST_API_URL)?.trim();
  const token = (env.SUBMISSION_STORE_REST_TOKEN ?? env.KV_REST_API_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    if (new URL(url).protocol !== "https:") return null;
  } catch {
    return null;
  }
  return { url: url.replace(/\/$/, ""), token };
}

/** Upstash Redis REST: POST a command array, read { result }. */
export function createRedisStore(c: RedisRestConfig, f: Fetch = fetch): SubmissionStore {
  async function command(args: (string | number)[]): Promise<unknown> {
    const res = await f(c.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`store responded ${res.status}`);
    const data = (await res.json()) as { result?: unknown; error?: string };
    if (data.error) throw new Error("store command error");
    return data.result ?? null;
  }
  return {
    kind: "redis",
    async getReference(key) {
      const r = await command(["GET", `gvl:ref:${key}`]);
      return typeof r === "string" ? r : null;
    },
    async rememberReference(key, ref, ttl) {
      await command(["SET", `gvl:ref:${key}`, ref, "EX", ttl]);
    },
    async saveStatus(s, ttl) {
      await command(["SET", `gvl:submission:${s.reference}`, JSON.stringify(s), "EX", ttl]);
    },
    async getStatus(reference) {
      const r = await command(["GET", `gvl:submission:${reference}`]);
      return typeof r === "string" ? (JSON.parse(r) as SubmissionStatus) : null;
    },
  };
}

let shared: SubmissionStore | null = null;

/** The store for this deployment: Redis when configured, else in-memory. */
export function getSubmissionStore(): SubmissionStore {
  if (shared) return shared;
  const c = readStoreConfig();
  shared = c ? createRedisStore(c) : createMemoryStore();
  return shared;
}

/** Test hook. */
export function setSubmissionStore(store: SubmissionStore | null) {
  shared = store;
}
