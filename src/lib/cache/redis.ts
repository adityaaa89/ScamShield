import { Redis } from "@upstash/redis";
import type { VerdictResponse } from "../../types/verdict";

const CACHE_TTL_SECONDS = 86_400; // 24h
const IP_LIMIT_PER_MINUTE = 30;
const IP_WINDOW_SECONDS = 60;

interface MemoryEntry<T> {
  value: T;
  expiresAt: number;
}

interface MemoryStore {
  cache: Map<string, MemoryEntry<VerdictResponse>>;
  counters: Map<string, MemoryEntry<number>>;
}

const globalForStore = globalThis as unknown as {
  __scamShieldMemoryStore?: MemoryStore;
  __scamShieldRedisClient?: Redis | null;
};

function getMemoryStore(): MemoryStore {
  if (!globalForStore.__scamShieldMemoryStore) {
    globalForStore.__scamShieldMemoryStore = {
      cache: new Map(),
      counters: new Map(),
    };
  }
  return globalForStore.__scamShieldMemoryStore;
}

function isValidUpstashUrl(url: string | undefined): url is string {
  if (!url) return false;
  if (/^your_/i.test(url) || url.includes("example")) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function getRedisClient(): Redis | null {
  if (globalForStore.__scamShieldRedisClient !== undefined) {
    return globalForStore.__scamShieldRedisClient;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!isValidUpstashUrl(url) || !token || /^your_/i.test(token)) {
    globalForStore.__scamShieldRedisClient = null;
    return null;
  }

  try {
    globalForStore.__scamShieldRedisClient = new Redis({ url, token });
  } catch {
    globalForStore.__scamShieldRedisClient = null;
  }
  return globalForStore.__scamShieldRedisClient;
}

function getDailyCap(): number {
  const parsed = Number(process.env.DAILY_CAP ?? "500");
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 500;
}

function incrementMemoryCounter(key: string, ttlSeconds: number): number {
  const store = getMemoryStore();
  const now = Date.now();
  const existing = store.counters.get(key);

  if (!existing || existing.expiresAt <= now) {
    store.counters.set(key, {
      value: 1,
      expiresAt: now + ttlSeconds * 1000,
    });
    return 1;
  }

  existing.value += 1;
  return existing.value;
}

export async function getCachedVerdict(
  hash: string,
): Promise<VerdictResponse | null> {
  const key = `verdict:v3:${hash}`;
  const redis = getRedisClient();

  if (redis) {
    try {
      const hit = await redis.get<VerdictResponse>(key);
      if (hit) return hit;
    } catch {
      // Fall back to in-memory cache if Redis is unreachable
    }
  }

  const store = getMemoryStore();
  const memHit = store.cache.get(key);
  if (!memHit) return null;
  if (memHit.expiresAt <= Date.now()) {
    store.cache.delete(key);
    return null;
  }
  return memHit.value;
}

export async function setCachedVerdict(
  hash: string,
  verdict: VerdictResponse,
  ttlSeconds: number = CACHE_TTL_SECONDS,
): Promise<void> {
  const key = `verdict:v3:${hash}`;
  const store = getMemoryStore();
  store.cache.set(key, {
    value: verdict,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(key, verdict, { ex: ttlSeconds });
    } catch {
      // Ignore Redis write error; in-memory cache already updated
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter: number;
  reason?: "ip_limit" | "daily_cap";
}

async function incrementCounter(
  key: string,
  ttlSeconds: number,
): Promise<number> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, ttlSeconds);
      }
      return count;
    } catch {
      // Fall back to in-memory counter if Redis fails
    }
  }
  return incrementMemoryCounter(key, ttlSeconds);
}

/**
 * Enforces per-IP limit (30 req/min) and optional global DAILY_CAP.
 * Set countDaily = false when serving precomputed/cached responses if desired.
 */
export async function checkRateLimit(
  ip: string,
  options: { countIp?: boolean; countDaily?: boolean } = {},
): Promise<RateLimitResult> {
  const countIp = options.countIp !== false;
  const countDaily = options.countDaily !== false;
  const cleanIp = ip.trim() || "unknown";

  if (countIp) {
    const minuteBucket = Math.floor(Date.now() / 60_000);
    const ipKey = `rl:ip:${cleanIp}:${minuteBucket}`;
    const ipCount = await incrementCounter(ipKey, IP_WINDOW_SECONDS);
    if (ipCount > IP_LIMIT_PER_MINUTE) {
      return { allowed: false, retryAfter: 60, reason: "ip_limit" };
    }
  }

  if (countDaily) {
    const dayKey = new Date().toISOString().slice(0, 10);
    const dailyKey = `rl:daily:${dayKey}`;
    const dailyCount = await incrementCounter(dailyKey, CACHE_TTL_SECONDS);
    if (dailyCount > getDailyCap()) {
      return { allowed: false, retryAfter: 60, reason: "daily_cap" };
    }
  }

  return { allowed: true, retryAfter: 0 };
}
