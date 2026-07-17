import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

interface MetadataValue {
  imdbId: string | null;
  imdbRating: number;
  imdbUrl: string | null;
}

interface MetadataCacheEntry {
  value: MetadataValue | null;
  expiresAt: number;
  updatedAt?: number;
}

interface OmdbData {
  Response?: string;
  imdbRating?: string;
  imdbID?: string;
  Search?: Array<{ Title?: string; imdbID?: string }>;
}

const metadataCache = new Map<string, MetadataCacheEntry>();
const cacheTtlMs = 12 * 60 * 60 * 1000;
const cacheDirectory = path.join(process.cwd(), ".cache");
const cacheFilePath = path.join(cacheDirectory, "imdb-metadata.json");
let cacheLoadPromise = null;
let cacheSavePromise = Promise.resolve();

async function loadCache() {
  if (!cacheLoadPromise) {
    cacheLoadPromise = readFile(cacheFilePath, "utf8")
      .then((contents) => JSON.parse(contents))
      .then((entries) => {
        Object.entries(entries as Record<string, MetadataCacheEntry>).forEach(([key, entry]) => {
          if (entry && Number.isFinite(entry.expiresAt)) {
            metadataCache.set(key, entry);
          }
        });
      })
      .catch((error) => {
        if (error.code !== "ENOENT") {
          console.warn(`IMDb cache load failed: ${error.message}`);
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

      const entries = Object.fromEntries(metadataCache);
      const temporaryPath = `${cacheFilePath}.tmp`;

      await writeFile(temporaryPath, `${JSON.stringify(entries, null, 2)}\n`);
      await rename(temporaryPath, cacheFilePath);
    })
    .catch((error) => {
      console.warn(`IMDb cache save failed: ${error.message}`);
    });

  return cacheSavePromise;
}

function cleanTitle(value) {
  return (value ?? "")
    .replace(/\s*\(\d{4}\)\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function metadataTitle(showing) {
  return cleanTitle(showing.originalTitle) || cleanTitle(showing.title);
}

function cacheKey(title) {
  return title.toLocaleLowerCase("et-EE");
}

function imdbUrl(imdbId) {
  return imdbId ? `https://www.imdb.com/title/${imdbId}/` : null;
}

function numericMetadata(data: OmdbData) {
  const rating = Number.parseFloat(data.imdbRating);

  if (data.Response !== "True" || !Number.isFinite(rating)) {
    return null;
  }

  return {
    imdbId: data.imdbID ?? null,
    imdbRating: rating,
    imdbUrl: imdbUrl(data.imdbID),
  };
}

function normalizedMatchTitle(value) {
  return cleanTitle(value)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLocaleLowerCase("en-US");
}

async function fetchOmdb(params: Record<string, string>) {
  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("apikey", process.env.OMDB_API_KEY);
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value);
    }
  });

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`OMDb returned ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<OmdbData>;
}

function bestSearchMatch(title: string, results: OmdbData["Search"] = []) {
  const expectedTitle = normalizedMatchTitle(title);

  return (
    results.find((result) => normalizedMatchTitle(result.Title) === expectedTitle) ??
    results.find((result) => normalizedMatchTitle(result.Title).includes(expectedTitle)) ??
    null
  );
}

async function fetchOmdbMetadata(title) {
  const apiKey = process.env.OMDB_API_KEY;

  if (!apiKey || !title) {
    return null;
  }

  await loadCache();

  const key = cacheKey(title);
  const cached = metadataCache.get(key);
  const now = Date.now();

  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const exactData = await fetchOmdb({ t: title, type: "movie" });
    let value = numericMetadata(exactData);

    if (!value) {
      const searchData = await fetchOmdb({ s: title, type: "movie" });
      const searchMatch = bestSearchMatch(title, searchData.Search);

      if (searchMatch?.imdbID) {
        value = numericMetadata(await fetchOmdb({ i: searchMatch.imdbID, type: "movie" }));
      }
    }

    metadataCache.set(key, {
      value,
      expiresAt: now + cacheTtlMs,
      updatedAt: now,
    });
    await saveCache();

    return value;
  } catch (error) {
    console.warn(`IMDb metadata lookup failed for "${title}": ${error.message}`);
    metadataCache.set(key, {
      value: null,
      expiresAt: now + cacheTtlMs,
      updatedAt: now,
    });
    await saveCache();
    return null;
  }
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const currentIndex = index;
      index += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );

  return results;
}

export async function enrichShowingsWithMovieMetadata(showings) {
  if (!process.env.OMDB_API_KEY) {
    return showings;
  }

  const titles = [...new Set(showings.map(metadataTitle).filter(Boolean))];
  const entries = await mapWithConcurrency(titles, 4, async (title) => [
    cacheKey(title),
    await fetchOmdbMetadata(title),
  ]);
  const metadataByTitle = new Map(entries);

  const metadataByShowingTitle = new Map();

  showings.forEach((showing) => {
    const metadata = metadataByTitle.get(cacheKey(metadataTitle(showing)));

    if (metadata && showing.title) {
      const titleKey = cacheKey(cleanTitle(showing.title));
      const existing = metadataByShowingTitle.get(titleKey);

      if (!existing || showing.provider === "apollo") {
        metadataByShowingTitle.set(titleKey, metadata);
      }
    }
  });

  return showings.map((showing) => {
    const metadata =
      metadataByShowingTitle.get(cacheKey(cleanTitle(showing.title))) ??
      metadataByTitle.get(cacheKey(metadataTitle(showing)));

    if (!metadata) {
      return showing;
    }

    return {
      ...showing,
      ...metadata,
    };
  });
}
