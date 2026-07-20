import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

interface CacheEntry<T = unknown> {
  value: T;
  expiresAt: number;
  updatedAt?: number;
}

interface CacheOptions {
  refresh?: boolean;
  staleWhileRevalidate?: boolean;
  staleOnError?: boolean;
  shouldUseLoadedValue?: (loaded: unknown, cached: unknown | null) => boolean;
}

const cache = new Map<string, CacheEntry>();
const cacheDirectory = path.join(process.cwd(), ".cache");
const cacheFilePath = path.join(cacheDirectory, "schedule-cache.json");
let cacheLoadPromise = null;
let cacheSavePromise = Promise.resolve();
const refreshPromises = new Map<string, Promise<void>>();

async function loadCache() {
  if (!cacheLoadPromise) {
    cacheLoadPromise = readFile(cacheFilePath, "utf8")
      .then((contents) => JSON.parse(contents))
      .then((entries) => {
        Object.entries(entries as Record<string, CacheEntry>).forEach(([key, entry]) => {
          if (entry && Number.isFinite(entry.expiresAt)) {
            cache.set(key, entry);
          }
        });
      })
      .catch((error) => {
        if (error.code !== "ENOENT") {
          console.warn(`Schedule cache load failed: ${error.message}`);
        }
      });
  }

  return cacheLoadPromise;
}

async function saveCache() {
  cacheSavePromise = cacheSavePromise
    .catch(() => {})
    .then(async () => {
      await mkdir(cacheDirectory, { recursive: true });

      const temporaryPath = `${cacheFilePath}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(Object.fromEntries(cache), null, 2)}\n`);
      await rename(temporaryPath, cacheFilePath);
    })
    .catch((error) => {
      console.warn(`Schedule cache save failed: ${error.message}`);
    });

  return cacheSavePromise;
}

export async function getCached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  options: CacheOptions = {},
): Promise<{ value: T; cache: "hit" | "miss" | "refresh" | "stale"; updatedAt: number | null; refreshing: boolean }> {
  await loadCache();

  const now = Date.now();
  const cached = cache.get(key);

  if (!options.refresh && cached && cached.expiresAt > now) {
    return { value: cached.value as T, cache: "hit", updatedAt: cached.updatedAt ?? null, refreshing: false };
  }

  if (options.staleWhileRevalidate && cached) {
    if (!refreshPromises.has(key)) {
      const refreshPromise = refreshCache(key, ttlMs, load, options, cached)
        .then(() => {})
        .catch((error) => {
          console.warn(`Background cache refresh failed for ${key}: ${error.message}`);
        })
        .finally(() => {
          refreshPromises.delete(key);
        });

      refreshPromises.set(key, refreshPromise);
    }

    return {
      value: cached.value as T,
      cache: "stale",
      updatedAt: cached.updatedAt ?? null,
      refreshing: true,
    };
  }

  const { value, updatedAt } = await refreshCache(key, ttlMs, load, options, cached);

  return { value, cache: options.refresh ? "refresh" : "miss", updatedAt, refreshing: false };
}

async function refreshCache<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  options: CacheOptions,
  cached: CacheEntry | undefined,
) {
  let value: T;

  try {
    value = await load();
  } catch (error) {
    if (options.staleOnError && cached) {
      return { value: cached.value as T, updatedAt: cached.updatedAt ?? null };
    }

    throw error;
  }

  if (cached && options.shouldUseLoadedValue && !options.shouldUseLoadedValue(value, cached.value)) {
    return { value: cached.value as T, updatedAt: cached.updatedAt ?? null };
  }

  const now = Date.now();

  cache.set(key, {
    value,
    expiresAt: now + ttlMs,
    updatedAt: now,
  });
  await saveCache();

  return { value, updatedAt: now };
}

export async function getCacheEntries() {
  await loadCache();

  return [...cache.entries()];
}
