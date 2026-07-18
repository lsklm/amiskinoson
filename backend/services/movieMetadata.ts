import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

interface MetadataValue {
  imdbId: string | null;
  imdbRating: number | null;
  imdbUrl: string | null;
}

interface ApolloMovieValue {
  originalTitle: string | null;
  posterUrl: string | null;
  largePosterUrl: string | null;
  trailerUrl: string | null;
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
const ratingsDatasetTtlMs = 24 * 60 * 60 * 1000;
const cacheDirectory = path.join(process.cwd(), ".cache");
const cacheFilePath = path.join(cacheDirectory, "imdb-metadata.json");
const ratingsDatasetPath = path.join(cacheDirectory, "title.ratings.tsv.gz");
const ratingsDatasetUrl = "https://datasets.imdbws.com/title.ratings.tsv.gz";
let cacheLoadPromise = null;
let cacheSavePromise = Promise.resolve();
let ratingsDatasetPromise = null;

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

const imdbIdAliases = new Map([
  [cacheKey("Moana (live-action)"), "tt27419466"],
  [cacheKey("Moana"), "tt27419466"],
  [cacheKey("The Get Out"), "tt32321803"],
  [cacheKey("Vaiana"), "tt27419466"],
]);

const imdbTitleAliases = new Map([
  [cacheKey("Vaiana 2"), "Moana 2"],
]);

function imdbLookupTitle(title) {
  const cleanedTitle = cleanTitle(title);

  return imdbTitleAliases.get(cacheKey(cleanedTitle)) ?? cleanedTitle;
}

function imdbLookupId(title) {
  return imdbIdAliases.get(cacheKey(cleanTitle(title))) ?? null;
}

function hasMissingRating(value: MetadataValue | null) {
  return Boolean(value?.imdbId && value.imdbRating === null);
}

function showingTitleKeys(showing) {
  return [
    cleanTitle(showing.title),
    cleanTitle(showing.originalTitle),
    metadataTitle(showing),
  ]
    .filter(Boolean)
    .map(cacheKey);
}

function apolloMovieValue(showing): ApolloMovieValue | null {
  if (!showing.originalTitle && !showing.posterUrl && !showing.largePosterUrl && !showing.trailerUrl) {
    return null;
  }

  return {
    originalTitle: cleanTitle(showing.originalTitle) || null,
    posterUrl: showing.posterUrl ?? null,
    largePosterUrl: showing.largePosterUrl ?? null,
    trailerUrl: showing.trailerUrl ?? null,
  };
}

function applyApolloMovieFallback(showings) {
  const apolloValuesByTitle = new Map<string, ApolloMovieValue>();

  showings.forEach((showing) => {
    if (showing.provider !== "apollo") {
      return;
    }

    const apolloValue = apolloMovieValue(showing);

    if (!apolloValue) {
      return;
    }

    showingTitleKeys(showing).forEach((key) => {
      apolloValuesByTitle.set(key, apolloValue);
    });
  });

  if (apolloValuesByTitle.size === 0) {
    return showings;
  }

  return showings.map((showing) => {
    if (showing.provider === "apollo") {
      return showing;
    }

    const apolloValue = showingTitleKeys(showing)
      .map((key) => apolloValuesByTitle.get(key))
      .find(Boolean);

    if (!apolloValue) {
      return showing;
    }

    return {
      ...showing,
      originalTitle: apolloValue.originalTitle || showing.originalTitle,
      posterUrl: apolloValue.posterUrl || showing.posterUrl,
      largePosterUrl: apolloValue.largePosterUrl || showing.largePosterUrl,
      trailerUrl: apolloValue.trailerUrl || showing.trailerUrl,
    };
  });
}

function imdbUrl(imdbId) {
  return imdbId ? `https://www.imdb.com/title/${imdbId}/` : null;
}

function hasNoRating(value) {
  return value === null || value === undefined || value === "";
}

async function readRatingsDatasetFile() {
  const file = await stat(ratingsDatasetPath).catch(() => null);

  if (file && Date.now() - file.mtimeMs < ratingsDatasetTtlMs) {
    return readFile(ratingsDatasetPath);
  }

  try {
    const response = await fetch(ratingsDatasetUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
        Accept: "application/gzip,application/octet-stream,*/*",
      },
    });

    if (!response.ok) {
      throw new Error(`IMDb ratings dataset returned ${response.status} ${response.statusText}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    await mkdir(cacheDirectory, { recursive: true });
    await writeFile(ratingsDatasetPath, buffer);

    return buffer;
  } catch (error) {
    if (file) {
      console.warn(`IMDb ratings dataset refresh failed, using cached file: ${error.message}`);
      return readFile(ratingsDatasetPath);
    }

    throw error;
  }
}

async function loadRatingsDataset() {
  if (!ratingsDatasetPromise) {
    ratingsDatasetPromise = readRatingsDatasetFile()
      .then((buffer) => {
        const ratings = new Map<string, number>();
        const rows = gunzipSync(buffer).toString("utf8").split("\n");

        rows.slice(1).forEach((row) => {
          const [imdbId, averageRating] = row.split("\t");
          const rating = Number.parseFloat(averageRating);

          if (imdbId && Number.isFinite(rating)) {
            ratings.set(imdbId, rating);
          }
        });

        return ratings;
      })
      .catch((error) => {
        console.warn(`IMDb ratings dataset load failed: ${error.message}`);
        return new Map<string, number>();
      });
  }

  return ratingsDatasetPromise;
}

async function fetchImdbDatasetRating(imdbId) {
  const ratings = await loadRatingsDataset();

  return ratings.get(imdbId) ?? null;
}

async function applyKnownImdbRatings(showings) {
  const imdbIds = [
    ...new Set(
      showings
        .filter((showing) => hasNoRating(showing.imdbRating))
        .map((showing) => showing.imdbId ?? imdbLookupId(metadataTitle(showing)))
        .filter(Boolean),
    ),
  ];

  if (imdbIds.length === 0) {
    return showings;
  }

  const ratings = await loadRatingsDataset();

  return showings.map((showing) => {
    if (!hasNoRating(showing.imdbRating)) {
      return showing;
    }

    const imdbId = showing.imdbId ?? imdbLookupId(metadataTitle(showing));
    const imdbRating = imdbId ? ratings.get(imdbId) : null;

    if (!imdbId || imdbRating === undefined) {
      return showing;
    }

    return {
      ...showing,
      imdbId,
      imdbRating,
      imdbUrl: showing.imdbUrl ?? imdbUrl(imdbId),
    };
  });
}

function metadataFromOmdb(data: OmdbData) {
  const rating = Number.parseFloat(data.imdbRating);

  if (data.Response !== "True" || !data.imdbID) {
    return null;
  }

  return {
    imdbId: data.imdbID,
    imdbRating: Number.isFinite(rating) ? rating : null,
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

async function fetchImdbRating(imdbId) {
  const response = await fetch(imdbUrl(imdbId), {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });

  if (!response.ok) {
    return null;
  }

  const html = await response.text();
  const match = html.match(/"aggregateRating"\s*:\s*\{[^}]*"ratingValue"\s*:\s*([0-9.]+)/);
  const rating = Number.parseFloat(match?.[1]);

  return Number.isFinite(rating) ? rating : null;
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

  if (cached?.value && cached.expiresAt > now && !hasMissingRating(cached.value)) {
    return cached.value;
  }

  try {
    const exactData = await fetchOmdb({ t: title, type: "movie" });
    let value = metadataFromOmdb(exactData);

    if (!value) {
      const searchData = await fetchOmdb({ s: title, type: "movie" });
      const searchMatch = bestSearchMatch(title, searchData.Search);

      if (searchMatch?.imdbID) {
        value = metadataFromOmdb(await fetchOmdb({ i: searchMatch.imdbID, type: "movie" }));
      }
    }

    if (value?.imdbId && value.imdbRating === null) {
      value = {
        ...value,
        imdbRating: await fetchImdbRating(value.imdbId) ?? await fetchImdbDatasetRating(value.imdbId),
      };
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

async function fetchOmdbMetadataById(imdbId) {
  const apiKey = process.env.OMDB_API_KEY;

  if (!imdbId) {
    return null;
  }

  await loadCache();

  const key = cacheKey(imdbId);
  const cached = metadataCache.get(key);
  const now = Date.now();

  if (cached?.value && cached.expiresAt > now && !hasMissingRating(cached.value)) {
    return cached.value;
  }

  try {
    let value = apiKey ? metadataFromOmdb(await fetchOmdb({ i: imdbId, type: "movie" })) : null;
    const imdbRating = value?.imdbRating ?? await fetchImdbRating(imdbId) ?? await fetchImdbDatasetRating(imdbId);

    value = {
      imdbId,
      imdbRating,
      imdbUrl: imdbUrl(imdbId),
    };

    metadataCache.set(key, {
      value,
      expiresAt: now + cacheTtlMs,
      updatedAt: now,
    });
    await saveCache();

    return value;
  } catch (error) {
    console.warn(`IMDb metadata lookup failed for "${imdbId}": ${error.message}`);
    const value = {
      imdbId,
      imdbRating: null,
      imdbUrl: imdbUrl(imdbId),
    };

    metadataCache.set(key, {
      value,
      expiresAt: now + cacheTtlMs,
      updatedAt: now,
    });
    await saveCache();
    return value;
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
  const showingsWithApolloFallback = applyApolloMovieFallback(showings);
  const showingsWithKnownRatings = await applyKnownImdbRatings(showingsWithApolloFallback);

  if (!process.env.OMDB_API_KEY) {
    return showingsWithKnownRatings;
  }

  const titles = [...new Set(showingsWithKnownRatings.map(metadataTitle).filter(Boolean))];
  const entries = await mapWithConcurrency(titles, 4, async (title) => {
    const lookupId = imdbLookupId(title);
    const lookupTitle = imdbLookupTitle(title);

    return [
      cacheKey(title),
      lookupId ? await fetchOmdbMetadataById(lookupId) : await fetchOmdbMetadata(lookupTitle),
    ];
  });
  const metadataByTitle = new Map(entries);

  const metadataByShowingTitle = new Map();

  showingsWithKnownRatings.forEach((showing) => {
    const metadata = metadataByTitle.get(cacheKey(metadataTitle(showing)));

    if (metadata && showing.title) {
      const titleKey = cacheKey(cleanTitle(showing.title));
      const existing = metadataByShowingTitle.get(titleKey);

      if (!existing || showing.provider === "apollo") {
        metadataByShowingTitle.set(titleKey, metadata);
      }
    }
  });

  return applyKnownImdbRatings(showingsWithKnownRatings.map((showing) => {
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
  }));
}
