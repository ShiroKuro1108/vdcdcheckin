"use client";

interface CacheEntry<T> {
  data: T;
  storedAt: number;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();
let activeCacheUserId: string | null = null;

export function syncCacheUser(userId: string | null): void {
  if (activeCacheUserId !== userId) {
    cacheStore.clear();
    activeCacheUserId = userId;
  }
}

export function getCachedValue<T>(key: string, maxAgeMs = 120_000): T | undefined {
  const entry = cacheStore.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.storedAt > maxAgeMs) {
    cacheStore.delete(key);
    return undefined;
  }
  return entry.data as T;
}

export function setCachedValue<T>(key: string, data: T): T {
  cacheStore.set(key, { data, storedAt: Date.now() });
  return data;
}

export function invalidateCachePrefix(prefix: string): void {
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
}

export function clearClientCache(): void {
  cacheStore.clear();
  activeCacheUserId = null;
}

export async function fetchCachedJson<T>(
  key: string,
  url: string,
  maxAgeMs = 60_000,
): Promise<T | null> {
  const cached = getCachedValue<T>(key, maxAgeMs);
  if (cached !== undefined) {
    return cached;
  }
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as T;
  return setCachedValue(key, data);
}
