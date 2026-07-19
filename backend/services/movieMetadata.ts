import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import * as cheerio from "cheerio";

interface MetadataValue {
  imdbId: string | null;
  imdbRating: number | null;
  imdbUrl: string | null;
  englishTitle?: string | null;
}

interface MovieLookupContext {
  director?: string | null;
  year?: string | null;
}

interface DescriptionValue {
  description: string | null;
  source: string | null;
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

interface DescriptionCacheEntry {
  value: DescriptionValue | null;
  expiresAt: number;
  updatedAt?: number;
}

interface OmdbData {
  Response?: string;
  imdbRating?: string;
  imdbID?: string;
  Plot?: string;
  Title?: string;
  Year?: string;
  Director?: string;
  Genre?: string;
  Language?: string;
  Search?: Array<{ Title?: string; Year?: string; imdbID?: string }>;
}

interface ImdbSuggestionResult {
  id?: string;
  l?: string;
  q?: string;
  qid?: string;
  y?: number;
}

const metadataCache = new Map<string, MetadataCacheEntry>();
const descriptionCache = new Map<string, DescriptionCacheEntry>();
const cacheTtlMs = 12 * 60 * 60 * 1000;
const descriptionCacheTtlMs = 30 * 24 * 60 * 60 * 1000;
const ratingsDatasetTtlMs = 24 * 60 * 60 * 1000;
const cacheDirectory = path.join(process.cwd(), ".cache");
const cacheFilePath = path.join(cacheDirectory, "imdb-metadata.json");
const descriptionCacheFilePath = path.join(cacheDirectory, "movie-descriptions.json");
const ratingsDatasetPath = path.join(cacheDirectory, "title.ratings.tsv.gz");
const ratingsDatasetUrl = "https://datasets.imdbws.com/title.ratings.tsv.gz";
let cacheLoadPromise = null;
let cacheSavePromise = Promise.resolve();
let descriptionCacheLoadPromise = null;
let descriptionCacheSavePromise = Promise.resolve();
let ratingsDatasetPromise = null;
const cinemaContextCache = new Map<string, { value: MovieLookupContext; expiresAt: number }>();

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

async function loadDescriptionCache() {
  if (!descriptionCacheLoadPromise) {
    descriptionCacheLoadPromise = readFile(descriptionCacheFilePath, "utf8")
      .then((contents) => JSON.parse(contents))
      .then((entries) => {
        Object.entries(entries as Record<string, DescriptionCacheEntry>).forEach(([key, entry]) => {
          if (entry && Number.isFinite(entry.expiresAt)) {
            descriptionCache.set(key, entry);
          }
        });
      })
      .catch((error) => {
        if (error.code !== "ENOENT") {
          console.warn(`Movie description cache load failed: ${error.message}`);
        }
      });
  }

  return descriptionCacheLoadPromise;
}

async function saveDescriptionCache() {
  descriptionCacheSavePromise = descriptionCacheSavePromise
    .catch(() => {})
    .then(async () => {
      await mkdir(cacheDirectory, { recursive: true });

      const entries = Object.fromEntries(descriptionCache);
      const temporaryPath = `${descriptionCacheFilePath}.tmp`;

      await writeFile(temporaryPath, `${JSON.stringify(entries, null, 2)}\n`);
      await rename(temporaryPath, descriptionCacheFilePath);
    })
    .catch((error) => {
      console.warn(`Movie description cache save failed: ${error.message}`);
    });

  return descriptionCacheSavePromise;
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

function metadataLookupCacheKey(title, context: MovieLookupContext = {}) {
  return [
    cacheKey(title),
    context.year ? `year:${context.year}` : null,
    context.director ? `director:${cacheKey(context.director)}` : null,
  ]
    .filter(Boolean)
    .join("|");
}

const imdbIdAliases = new Map([
  [cacheKey("Minu naaber Totoro"), "tt0096283"],
  [cacheKey("Moana (live-action)"), "tt27419466"],
  [cacheKey("Moana"), "tt27419466"],
  [cacheKey("My Neighbor Totoro"), "tt0096283"],
  [cacheKey("The Get Out"), "tt32321803"],
  [cacheKey("Tonari no Totoro"), "tt0096283"],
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

function imdbIdFromUrl(value) {
  return value?.match(/\/title\/(tt\d+)/)?.[1] ?? null;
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
    englishTitle: cleanTitle(data.Title) || null,
  };
}

function descriptionFromOmdb(data: OmdbData): DescriptionValue | null {
  if (data.Response !== "True") {
    return null;
  }

  const description = data.Plot?.trim();

  if (!description || description === "N/A") {
    return null;
  }

  return {
    description,
    source: "OMDb",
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

function normalizedPersonName(value) {
  return normalizedMatchTitle(value);
}

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    const current = [leftIndex + 1];

    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      current[rightIndex + 1] = left[leftIndex] === right[rightIndex]
        ? previous[rightIndex]
        : Math.min(previous[rightIndex], previous[rightIndex + 1], current[rightIndex]) + 1;
    }

    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
}

function releaseYear(value?: string | null) {
  return value?.match(/\d{4}/)?.[0] ?? null;
}

function yearDistance(expected?: string | null, actual?: string | null) {
  const expectedYear = expected ? Number.parseInt(expected, 10) : Number.NaN;
  const actualYear = actual ? Number.parseInt(releaseYear(actual) ?? "", 10) : Number.NaN;

  if (!Number.isFinite(expectedYear) || !Number.isFinite(actualYear)) {
    return null;
  }

  return Math.abs(expectedYear - actualYear);
}

function isDirectorMatch(expected?: string | null, actual?: string | null) {
  if (!expected || !actual || actual === "N/A") {
    return true;
  }

  const expectedName = normalizedPersonName(expected);
  const actualNames = actual.split(",").map(normalizedPersonName);

  return actualNames.some((name) =>
    name === expectedName ||
    name.includes(expectedName) ||
    expectedName.includes(name) ||
    editDistance(name, expectedName) <= 1
  );
}

function isYearMatch(expected?: string | null, actual?: string | null) {
  if (!expected || !actual || actual === "N/A") {
    return true;
  }

  const distance = yearDistance(expected, actual);

  return distance !== null && distance <= 1;
}

function matchesLookupContext(data: OmdbData, context: MovieLookupContext = {}) {
  return isYearMatch(context.year, data.Year) && isDirectorMatch(context.director, data.Director);
}

function scoreOmdbCandidate(title: string, data: OmdbData, context: MovieLookupContext = {}) {
  if (data.Response !== "True" || !data.imdbID) {
    return Number.NEGATIVE_INFINITY;
  }

  const distance = yearDistance(context.year, data.Year);

  if (distance !== null && distance > 1) {
    return Number.NEGATIVE_INFINITY;
  }

  if (context.director && data.Director && data.Director !== "N/A" && !isDirectorMatch(context.director, data.Director)) {
    return Number.NEGATIVE_INFINITY;
  }

  const expectedTitle = normalizedMatchTitle(title);
  const candidateTitle = normalizedMatchTitle(data.Title);
  let score = 0;

  if (candidateTitle === expectedTitle) {
    score += 100;
  } else if (candidateTitle.includes(expectedTitle) || expectedTitle.includes(candidateTitle)) {
    score += 45;
  } else {
    score -= 100;
  }

  if (context.year) {
    score += distance === 0 ? 80 : distance === 1 ? 30 : -80;
  }

  if (context.director && data.Director && data.Director !== "N/A") {
    score += isDirectorMatch(context.director, data.Director) ? 120 : -120;
  }

  return score;
}

async function fetchCinemaLookupContext(eventUrl?: string | null): Promise<MovieLookupContext> {
  if (!eventUrl || !/^https:\/\/(www\.)?(apollokino|kino|viimsikino)\.ee\//i.test(eventUrl)) {
    return {};
  }

  const cached = cinemaContextCache.get(eventUrl);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const context: MovieLookupContext = {};

  try {
    const response = await fetch(eventUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) {
      return context;
    }

    const $ = cheerio.load(await response.text());

    $(".movie-details__item, .specs__item").each((_, element) => {
      const item = $(element);
      const key = item.find(".movie-details__key, .specs__key").first().text().replace(/\s+/g, " ").trim();
      const value = item.find(".movie-details__value, .specs__value").first().text().replace(/\s+/g, " ").trim();

      if (!key || !value) {
        return;
      }

      if (/lavastaja|režiss|reziss|director/i.test(key)) {
        context.director = value;
      }

      if (/valmimisaasta|tootmisaasta|year|release/i.test(key)) {
        context.year = releaseYear(value);
      }
    });

    $(".table-movies-meta tr").each((_, element) => {
      const row = $(element);
      const key = row.find("th").first().text().replace(/\s+/g, " ").trim();
      const value = row.find("td").first().text().replace(/\s+/g, " ").trim();

      if (!key || !value) {
        return;
      }

      if (/lavastaja|režiss|reziss|director/i.test(key)) {
        context.director = value;
      }

      if (/valmimisaasta|tootmisaasta|aasta|year|release/i.test(key)) {
        context.year = releaseYear(value);
      }
    });
  } catch (error) {
    console.warn(`Cinema movie context lookup failed for "${eventUrl}": ${error.message}`);
  }

  cinemaContextCache.set(eventUrl, {
    value: context,
    expiresAt: Date.now() + cacheTtlMs,
  });

  return context;
}

function shouldFetchCinemaLookupContext(showing) {
  if (!showing?.eventUrl) {
    return false;
  }

  const title = cleanTitle(showing.title);
  const originalTitle = cleanTitle(showing.originalTitle);

  return ["apollo", "artis", "viimsi"].includes(showing.provider) ||
    (title && originalTitle && cacheKey(title) === cacheKey(originalTitle));
}

async function lookupContextForShowing(showing): Promise<MovieLookupContext> {
  const directContext = {
    director: showing.director ?? null,
    year: showing.productionYear ?? showing.year ?? null,
  };

  if (directContext.director || directContext.year) {
    return directContext;
  }

  return shouldFetchCinemaLookupContext(showing)
    ? await fetchCinemaLookupContext(showing.eventUrl)
    : {};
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

async function fetchImdbDescription(imdbId) {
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
  const jsonLdMatch = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);

  if (jsonLdMatch?.[1]) {
    try {
      const json = JSON.parse(jsonLdMatch[1].trim());
      const description = json?.description?.trim();

      if (description) {
        return {
          description,
          source: "IMDb",
        };
      }
    } catch {
      // Fall back to meta description below.
    }
  }

  const metaDescription = html
    .match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)?.[1]
    ?.replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

  return metaDescription
    ? {
        description: metaDescription,
        source: "IMDb",
      }
    : null;
}

async function bestSearchMatch(title: string, results: OmdbData["Search"] = [], context: MovieLookupContext = {}) {
  const expectedTitle = normalizedMatchTitle(title);
  const titleMatches = results.filter((result) => {
    const candidateTitle = normalizedMatchTitle(result.Title);

    return candidateTitle === expectedTitle || candidateTitle.includes(expectedTitle) || expectedTitle.includes(candidateTitle);
  });
  const candidates = await mapWithConcurrency(titleMatches.slice(0, 10), 3, async (result) =>
    result.imdbID ? fetchOmdb({ i: result.imdbID, type: "movie" }) : null,
  );

  return candidates
    .filter(Boolean)
    .map((candidate) => ({
      candidate,
      score: scoreOmdbCandidate(title, candidate, context),
    }))
    .filter(({ score }) => Number.isFinite(score))
    .sort((left, right) => right.score - left.score)[0]?.candidate ?? null;
}

function imdbSuggestionQuery(title: string) {
  return normalizedMatchTitle(title).replace(/\s+/g, "_");
}

async function fetchImdbSuggestions(title: string): Promise<ImdbSuggestionResult[]> {
  const query = imdbSuggestionQuery(title);

  if (!query) {
    return [];
  }

  const response = await fetch(`https://v2.sg.media-imdb.com/suggestion/${query[0]}/${query}.json`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    return [];
  }

  const data = await response.json() as { d?: ImdbSuggestionResult[] };

  return data.d ?? [];
}

async function bestImdbSuggestionMatch(title: string, context: MovieLookupContext = {}) {
  const suggestions = (await fetchImdbSuggestions(title))
    .filter((result) => result.id?.startsWith("tt") && (result.qid === "movie" || result.q === "feature"));

  if (suggestions.length === 0) {
    return null;
  }

  const candidates = await mapWithConcurrency(suggestions.slice(0, 8), 3, async (result) => {
    if (!result.id) {
      return null;
    }

    const detail = process.env.OMDB_API_KEY
      ? await fetchOmdb({ i: result.id, type: "movie" })
      : null;

    return {
      result,
      detail,
      score: scoreOmdbCandidate(title, detail ?? {
        Response: "True",
        imdbID: result.id,
        Title: result.l,
        Year: result.y?.toString(),
      }, context),
    };
  });

  return candidates
    .filter(Boolean)
    .filter(({ score }) => Number.isFinite(score))
    .sort((left, right) => right.score - left.score)[0] ?? null;
}

async function fetchOmdbMetadata(title, context: MovieLookupContext = {}) {
  const apiKey = process.env.OMDB_API_KEY;

  if (!apiKey || !title) {
    return null;
  }

  await loadCache();

  const key = metadataLookupCacheKey(title, context);
  const cached = metadataCache.get(key);
  const now = Date.now();

  if (cached?.value && cached.expiresAt > now && !hasMissingRating(cached.value)) {
    return cached.value;
  }

  try {
    const exactData = await fetchOmdb({ t: title, type: "movie", y: context.year });
    let value = matchesLookupContext(exactData, context) ? metadataFromOmdb(exactData) : null;

    if (!value) {
      const searchData = await fetchOmdb({ s: title, type: "movie" });
      const searchMatch = await bestSearchMatch(title, searchData.Search, context);

      if (searchMatch?.imdbID) {
        value = metadataFromOmdb(searchMatch);
      }
    }

    if (!value) {
      const suggestionMatch = await bestImdbSuggestionMatch(title, context);

      if (suggestionMatch?.result.id) {
        value = suggestionMatch.detail
          ? metadataFromOmdb(suggestionMatch.detail)
          : {
              imdbId: suggestionMatch.result.id,
              imdbRating: null,
              imdbUrl: imdbUrl(suggestionMatch.result.id),
              englishTitle: cleanTitle(suggestionMatch.result.l) || null,
            };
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
      englishTitle: value?.englishTitle ?? null,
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

async function fetchOmdbDescriptionByTitle(title, context: MovieLookupContext = {}) {
  if (!process.env.OMDB_API_KEY || !title) {
    return null;
  }

  const exactData = await fetchOmdb({ t: title, type: "movie", y: context.year, plot: "full" });
  let value = matchesLookupContext(exactData, context) ? descriptionFromOmdb(exactData) : null;

  if (value) {
    return value;
  }

  const searchData = await fetchOmdb({ s: title, type: "movie" });
  const searchMatch = await bestSearchMatch(title, searchData.Search, context);

  if (!searchMatch?.imdbID) {
    const suggestionMatch = await bestImdbSuggestionMatch(title, context);

    if (!suggestionMatch?.result.id) {
      return null;
    }

    return (
      (suggestionMatch.detail ? descriptionFromOmdb(suggestionMatch.detail) : null) ??
      await fetchOmdbDescriptionById(suggestionMatch.result.id)
    );
  }

  value = descriptionFromOmdb(await fetchOmdb({ i: searchMatch.imdbID, type: "movie", plot: "full" }));

  return value;
}

async function fetchOmdbDescriptionById(imdbId) {
  if (!process.env.OMDB_API_KEY || !imdbId) {
    return null;
  }

  return descriptionFromOmdb(await fetchOmdb({ i: imdbId, type: "movie", plot: "full" }));
}

function descriptionCacheKeys({ title, originalTitle, imdbId, imdbUrl: url }) {
  return [
    imdbId,
    imdbIdFromUrl(url),
    imdbLookupId(originalTitle),
    imdbLookupId(title),
    cleanTitle(originalTitle),
    imdbLookupTitle(cleanTitle(originalTitle)),
    cleanTitle(title),
    imdbLookupTitle(cleanTitle(title)),
  ]
    .filter(Boolean)
    .map(cacheKey);
}

export async function getMovieDescription({ title, originalTitle, imdbId, imdbUrl: url }) {
  await loadDescriptionCache();

  const keys = [...new Set(descriptionCacheKeys({ title, originalTitle, imdbId, imdbUrl: url }))];
  const now = Date.now();
  const lookupId = imdbId ?? imdbIdFromUrl(url) ?? imdbLookupId(originalTitle) ?? imdbLookupId(title);
  const idKey = lookupId ? cacheKey(lookupId) : null;
  const cachedIdValue = idKey ? descriptionCache.get(idKey) : null;

  if (cachedIdValue?.value && cachedIdValue.expiresAt > now) {
    return cachedIdValue.value;
  }

  if (cachedIdValue && cachedIdValue.expiresAt > now && cachedIdValue.value === null) {
    return null;
  }

  const cachedValue = lookupId ? null : keys
    .map((key) => descriptionCache.get(key))
    .find((entry) => entry?.value && entry.expiresAt > now);

  if (cachedValue) {
    return cachedValue.value;
  }

  const cachedNull = lookupId ? null : keys
    .map((key) => descriptionCache.get(key))
    .find((entry) => entry && entry.expiresAt > now && entry.value === null);

  if (cachedNull && (!lookupId || descriptionCache.has(cacheKey(lookupId)))) {
    return null;
  }

  const lookupTitle = imdbLookupTitle(cleanTitle(originalTitle) || cleanTitle(title));
  let value: DescriptionValue | null = null;

  try {
    value =
      (lookupId ? await fetchOmdbDescriptionById(lookupId) : null) ??
      (lookupTitle ? await fetchOmdbDescriptionByTitle(lookupTitle) : null) ??
      (lookupId ? await fetchImdbDescription(lookupId) : null);
  } catch (error) {
    console.warn(`Movie description lookup failed for "${lookupTitle || lookupId}": ${error.message}`);
  }

  const entry = {
    value,
    expiresAt: now + descriptionCacheTtlMs,
    updatedAt: now,
  };

  keys.forEach((key) => {
    descriptionCache.set(key, entry);
  });
  await saveDescriptionCache();

  return value;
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

  const showingsByTitle = new Map();

  showingsWithKnownRatings.forEach((showing) => {
    const title = metadataTitle(showing);

    if (!title) {
      return;
    }

    const existing = showingsByTitle.get(cacheKey(title));

    if (!existing || showing.provider === "apollo" || showing.provider === "artis") {
      showingsByTitle.set(cacheKey(title), showing);
    }
  });

  const entries = await mapWithConcurrency([...showingsByTitle.values()], 4, async (showing) => {
    const title = metadataTitle(showing);
    const lookupId = imdbLookupId(title);
    const lookupTitle = imdbLookupTitle(title);
    const context = await lookupContextForShowing(showing);

    return [
      cacheKey(title),
      lookupId ? await fetchOmdbMetadataById(lookupId) : await fetchOmdbMetadata(lookupTitle, context),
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
      originalTitle:
        metadata.englishTitle && cacheKey(metadata.englishTitle) !== cacheKey(showing.title)
          ? metadata.englishTitle
          : showing.originalTitle,
    };
  }));
}
