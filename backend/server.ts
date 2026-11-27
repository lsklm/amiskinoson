import express from "express";
import cors from "cors";
import { renderSeoShowings } from "./services/seoShowings.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getApolloRegionalSchedule } from "./scrapers/apollo.js";
import { getArtisSchedule } from "./scrapers/artis.js";
import { cityForCinema } from "./scrapers/city.js";
import { getCinamonKosmosSchedule } from "./scrapers/cinamon.js";
import { getElektriteaterSchedule } from "./scrapers/elektriteater.js";
import { getHiiumaaSchedule } from "./scrapers/hiiumaa.js";
import { getKannelSchedule } from "./scrapers/kannel.js";
import { getKoitSchedule } from "./scrapers/koit.js";
import { getKultuurimajaSchedule } from "./scrapers/kultuurimaja.js";
import { getRakvereSchedule } from "./scrapers/rakvere.js";
import { getSoprusSchedule } from "./scrapers/soprus.js";
import { getThuleSchedule } from "./scrapers/thule.js";
import { getViimsiSchedule } from "./scrapers/viimsi.js";
import { getCached, getCacheEntries } from "./services/cache.js";
import { enrichShowingsWithMovieMetadata, getMovieDescription } from "./services/movieMetadata.js";
import {
  getRecentScrapeFailures,
  getRecentScrapeFailuresFromDisk,
  recordScrapeFailure,
} from "./services/scrapeFailureLog.js";
import {
  buildSeoMeta,
  cinemaFromPathSegments,
  cityFromPathSegments,
  cityPath,
  knownCinemaLocations,
  ogImageUrl,
  pathIncludesTomorrow,
  shouldNoindexQuery,
  siteOrigin,
  uniqueCities,
  viewModeFromPathSegments,
} from "./shared/seoRoutes.js";
import type { ViewMode } from "./shared/seoRoutes.js";

const app = express();
const port = process.env.PORT ?? 3000;
const host = process.env.HOST;
const scheduleTtlMs = 60 * 60 * 1000;
const appTimeZone = "Europe/Tallinn";
const currentFilePath = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFilePath);
const frontendDistDirectory = path.resolve(currentDirectory, "../../frontend/dist");
const frontendIndexPath = path.join(frontendDistDirectory, "index.html");
const canonicalHost = new URL(siteOrigin).host;
const wwwHost = `www.${canonicalHost}`;

interface SchedulePayload {
  showings: any[];
  sources: Array<{
    name: string;
    status: string;
    error?: string;
    count: number;
    cinemas?: Array<{
      name: string;
      count: number;
    }>;
  }>;
}

interface ScrapeProgress {
  active: boolean;
  completed: number;
  total: number;
  currentSources: string[];
  startedAt: string;
  finishedAt?: string;
}

const scrapeProgressByKey = new Map<string, ScrapeProgress>();

app.use((req, res, next) => {
  const requestHost = req.hostname.toLocaleLowerCase("en-US");

  if (requestHost === wwwHost) {
    res.redirect(301, `${siteOrigin}${req.originalUrl}`);
    return;
  }

  next();
});

function dateKeyInTallinn(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: appTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function dateTimeKeyInTallinn(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: appTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value instanceof Date ? value : new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
}

function selectedDateKey(date = "today") {
  const now = new Date();

  if (date === "tomorrow") {
    now.setDate(now.getDate() + 1);
  }

  return dateKeyInTallinn(now);
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function requestPathSegments(req) {
  return req.path
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment).toLocaleLowerCase("et-EE"));
}

function buildSeo(req) {
  const segments = requestPathSegments(req);
  const selectedDate = pathIncludesTomorrow(segments) || req.query.date === "tomorrow" ? "tomorrow" : "today";
  const viewMode = viewModeFromPathSegments(segments) ?? "showings";
  const city = cityFromPathSegments(segments) ?? (segments.length === 0 ? "all" : "Tallinn");
  const cinema = cinemaFromPathSegments(segments) ?? req.query.cinema?.toString() ?? "all";
  const search = (req.query.otsi?.toString() ?? req.query.q?.toString() ?? "").trim();
  const canonicalUrl = new URL(req.path, siteOrigin);
  const queryParams = new URLSearchParams();

  Object.entries(req.query).forEach(([key, value]) => {
    if (value !== undefined) {
      queryParams.set(key, Array.isArray(value) ? value.join(",") : value.toString());
    }
  });

  const robots = shouldNoindexQuery(queryParams) ? "noindex,follow" : "index,follow";
  const seo = buildSeoMeta({
    city,
    cinema,
    search,
    selectedDate,
    viewMode,
  });

  canonicalUrl.hash = "";

  return {
    city, cinema, selectedDate, viewMode,
    heading: seo.heading,
    canonicalUrl: canonicalUrl.toString(),
    description: seo.description,
    imageUrl: ogImageUrl,
    robots,
    title: seo.title,
  };
}

function sitemapUrl(pathname, priority) {
  return [
    "  <url>",
    `    <loc>${siteOrigin}${pathname}</loc>`,
    "    <changefreq>hourly</changefreq>",
    `    <priority>${priority.toFixed(1)}</priority>`,
    "  </url>",
  ].join("\n");
}

function htmlLink(href, label) {
  return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

function buildSeoFallbackHtml(seo, screeningsHtml = "") {
  const cityLinks = uniqueCities()
    .map((city) => htmlLink(cityPath(city, "today", "showings"), city === "all" ? "Kõik linnad" : city))
    .join(" ");
  const cinemaLinks = [...knownCinemaLocations]
    .sort((left, right) => left.cinema.localeCompare(right.cinema, "et-EE"))
    .map((location) => htmlLink(cityPath(location.city, "today", "showings", location.cinema), location.cinema))
    .join(" ");

  return [
    '<main id="seo-content" style="max-width:72rem;margin:auto;padding:24px;font-family:system-ui;line-height:1.6">',
    '<section aria-label="A mis kinos on? info">',
    `<h1>${escapeHtml(seo.heading)}</h1>`,
    `<p>${escapeHtml(seo.description)}</p>`,
    "<nav aria-label=\"Kinokava lingid\">",
    `<p><strong>Päevad:</strong> ${htmlLink(cityPath(seo.city, "today", seo.viewMode, seo.cinema), "Täna")} ${htmlLink(cityPath(seo.city, "tomorrow", seo.viewMode, seo.cinema), "Homme")}</p>`,
    "</nav>",
    screeningsHtml,
    "<nav aria-label=\"Linnad ja kinod\">",
    `<p><strong>Linnad:</strong> ${cityLinks}</p>`,
    `<p><strong>Kinod:</strong> ${cinemaLinks}</p>`,
    "</nav>",
    "</section>",
    "</main>",
  ].join("");
}

function buildSitemapXml() {
  const urls = [sitemapUrl("/", 1)];

  for (const viewMode of ["showings", "movies"] satisfies ViewMode[]) {
    for (const city of uniqueCities()) {
      urls.push(sitemapUrl(cityPath(city, "today", viewMode), city === "all" ? 0.9 : 0.8));
      urls.push(sitemapUrl(cityPath(city, "tomorrow", viewMode), city === "all" ? 0.8 : 0.7));
    }
  }

  for (const location of knownCinemaLocations) {
    urls.push(sitemapUrl(cityPath(location.city, "today", "showings", location.cinema), 0.7));
    urls.push(sitemapUrl(cityPath(location.city, "tomorrow", "showings", location.cinema), 0.6));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

function injectSeo(html, seo, screeningsHtml = "") {
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(seo.title)}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/,
      `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    )
    .replace(
      /<meta\s+name="robots"[\s\S]*?\/>/,
      `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    )
    .replace(/<link\s+rel="canonical"[\s\S]*?\/>/, `<link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />`)
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/,
      `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/,
      `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    )
    .replace(
      /<meta\s+property="og:url"[\s\S]*?\/>/,
      `<meta property="og:url" content="${escapeHtml(seo.canonicalUrl)}" />`,
    )
    .replace(
      /<meta\s+property="og:image"[\s\S]*?\/>/,
      `<meta property="og:image" content="${escapeHtml(seo.imageUrl)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/,
      `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/,
      `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:image"[\s\S]*?\/>/,
      `<meta name="twitter:image" content="${escapeHtml(seo.imageUrl)}" />`,
    )
    .replace('<div id="seo-fallback"></div>', "")
    .replace('<div id="root"></div>', () => `<div id="root">${buildSeoFallbackHtml(seo, screeningsHtml)}</div>`);
}

function apolloDateFromKey(dateKey) {
  const [year, month, day] = dateKey.split("-");
  return `${day}.${month}.${year}`;
}

function showingLocalDateTimeKey(showing) {
  return showing.startsAt?.toString().slice(0, 19) ?? "";
}

function onlySelectedDate(showings, dateKey) {
  return showings.filter((showing) => {
    const showingDateTimeKey = showingLocalDateTimeKey(showing);

    return showingDateTimeKey.startsWith(dateKey);
  });
}

function onlyCurrentOrFuture(showings, requestedDate) {
  if (requestedDate !== "today") {
    return showings;
  }

  const minimumDateTimeKey = dateTimeKeyInTallinn();

  return showings.filter((showing) => showingLocalDateTimeKey(showing) >= minimumDateTimeKey);
}

function optimizedPosterUrl(value) {
  if (!value) {
    return value;
  }

  try {
    const url = new URL(value);

    if (url.hostname !== "images.markus.live") {
      return value;
    }

    url.searchParams.set("width", "350");
    url.searchParams.set("height", "200");
    url.searchParams.set("format", "webp");
    url.searchParams.set("quality", "75");

    return url.toString();
  } catch {
    return value;
  }
}

function ensureShowingCity(showing) {
  return {
    ...showing,
    city: showing.city || cityForCinema(showing.cinema),
    language: showing.language || "inglise",
    posterUrl: optimizedPosterUrl(showing.posterUrl),
  };
}

function countShowingsByCinema(showings) {
  const counts = new Map<string, number>();

  showings.forEach((showing) => {
    if (!showing.cinema) {
      return;
    }

    counts.set(showing.cinema, (counts.get(showing.cinema) ?? 0) + 1);
  });

  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => left.name.localeCompare(right.name, "et"));
}

function hasMissingImdbRating(showings) {
  return showings.some(
    (showing) =>
      (showing.imdbId || showing.imdbUrl) &&
      (showing.imdbRating === null || showing.imdbRating === undefined || showing.imdbRating === ""),
  );
}

async function refreshMissingMovieMetadata(showings) {
  if (!hasMissingImdbRating(showings)) {
    return showings;
  }

  return enrichShowingsWithMovieMetadata(showings);
}

async function scrapeCachedSource(name, dateKey, load, refresh) {
  try {
    const { value, cache } = await getCached<any[]>(
      `source:v1:${name}:${dateKey}`,
      scheduleTtlMs,
      load,
      {
        refresh,
        staleOnError: true,
        shouldUseLoadedValue: (loaded, cached) => {
          if (!refresh || !Array.isArray(loaded) || !Array.isArray(cached) || cached.length === 0) {
            return true;
          }

          return loaded.length >= Math.floor(cached.length * 0.8);
        },
      },
    );

    return {
      name,
      status: cache === "hit" && refresh ? "stale" : "ok",
      showings: value,
    };
  } catch (error) {
    console.error(`${name} scraper failed`, error);
    await recordScrapeFailure({
      dateKey,
      error,
      name,
      refresh,
    });

    return {
      name,
      status: "error",
      error: error.message,
      showings: [],
    };
  }
}

async function scrapeSourceWithProgress(name, dateKey, load, refresh, cacheKey) {
  const progress = scrapeProgressByKey.get(cacheKey);

  if (progress) {
    progress.currentSources = [...new Set([...progress.currentSources, name])];
  }

  try {
    return await scrapeCachedSource(name, dateKey, load, refresh);
  } finally {
    const nextProgress = scrapeProgressByKey.get(cacheKey);

    if (nextProgress) {
      nextProgress.completed = Math.min(nextProgress.total, nextProgress.completed + 1);
      nextProgress.currentSources = nextProgress.currentSources.filter((sourceName) => sourceName !== name);
    }
  }
}

async function loadSchedulePayload(dateKey, requestedDate, refresh, cacheKey) {
  const sourceDefinitions = [
    ["apollo", () => getApolloRegionalSchedule(apolloDateFromKey(dateKey))],
    ["artis", () => getArtisSchedule(apolloDateFromKey(dateKey))],
    ["cinamon", () => getCinamonKosmosSchedule(dateKey)],
    ["elektriteater", () => getElektriteaterSchedule(dateKey)],
    ["hiiumaa", () => getHiiumaaSchedule(dateKey)],
    ["kannel", () => getKannelSchedule(dateKey)],
    ["koit", () => getKoitSchedule(dateKey)],
    ["kultuurimaja", () => getKultuurimajaSchedule(dateKey)],
    ["rakvere", () => getRakvereSchedule(dateKey)],
    ["soprus", () => getSoprusSchedule(dateKey)],
    ["thule", () => getThuleSchedule(dateKey)],
    ["viimsi", () => getViimsiSchedule(apolloDateFromKey(dateKey))],
  ];

  scrapeProgressByKey.set(cacheKey, {
    active: true,
    completed: 0,
    total: sourceDefinitions.length,
    currentSources: [],
    startedAt: new Date().toISOString(),
  });

  try {
    const sources = await Promise.all(
      sourceDefinitions.map(([name, load]) =>
        scrapeSourceWithProgress(name, dateKey, load, refresh, cacheKey),
      ),
    );
    const apolloSource = sources.find((source) => source.name === "apollo");

    if (apolloSource) {
      const showings = await bestHistoricalApolloShowings(dateKey, requestedDate, apolloSource.showings);

      if (showings !== apolloSource.showings) {
        apolloSource.showings = showings;
        apolloSource.status = "stale";
      }
    }

    const showings = onlySelectedDate(
      sources.flatMap((source) => source.showings),
      dateKey,
    ).sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime());

    return {
      showings: await enrichShowingsWithMovieMetadata(showings),
      sources: sources.map(({ name, status, error, showings }) => ({
        name,
        status,
        error,
        count: showings.length,
        ...(name === "apollo" ? { cinemas: countShowingsByCinema(showings) } : {}),
      })),
    };
  } finally {
    const progress = scrapeProgressByKey.get(cacheKey);

    if (progress) {
      progress.active = false;
      progress.completed = progress.total;
      progress.currentSources = [];
      progress.finishedAt = new Date().toISOString();

      setTimeout(() => {
        if (!scrapeProgressByKey.get(cacheKey)?.active) {
          scrapeProgressByKey.delete(cacheKey);
        }
      }, 30_000).unref?.();
    }
  }
}

function hasTallinnApollo(showings) {
  return showings.some((showing) => cityForCinema(showing.cinema) === "Tallinn");
}

async function bestHistoricalApolloShowings(dateKey, requestedDate, currentShowings) {
  const currentVisibleCount = onlyCurrentOrFuture(onlySelectedDate(currentShowings, dateKey), requestedDate).length;
  const historicalApollo = (await getCacheEntries())
    .filter(([key]) => key.startsWith("showings:") && key.endsWith(`:all:${dateKey}`))
    .map(([, entry]) => {
      const showings = (entry.value as any)?.showings ?? [];
      const apolloShowings = showings.filter((showing) => showing.provider === "apollo");

      return {
        updatedAt: entry.updatedAt ?? 0,
        showings: apolloShowings,
        visibleCount: onlyCurrentOrFuture(onlySelectedDate(apolloShowings, dateKey), requestedDate).length,
      };
    })
    .filter(({ showings, visibleCount }) =>
      visibleCount > currentVisibleCount &&
      hasTallinnApollo(showings) &&
      (!hasTallinnApollo(currentShowings) || visibleCount >= Math.floor(currentVisibleCount * 1.15))
    )
    .sort((left, right) => right.visibleCount - left.visibleCount || right.updatedAt - left.updatedAt)[0]?.showings;

  return historicalApollo ?? currentShowings;
}

// Share cold loads between HTML requests and the API without blocking HTML on scrapers.
const pendingSchedules = new Map<string, ReturnType<typeof fetchSchedule>>();
function fetchSchedule(dateKey, requestedDate, refresh) {
  const key = `showings:v34:all:${dateKey}`;
  return getCached<SchedulePayload | any[]>(key, scheduleTtlMs,
    () => loadSchedulePayload(dateKey, requestedDate, refresh, key),
    { refresh, staleOnError: true, staleWhileRevalidate: true });
}
function getSchedule(dateKey, requestedDate, refresh = false) {
  if (refresh) return fetchSchedule(dateKey, requestedDate, true);
  if (!pendingSchedules.has(dateKey)) {
    const pending = fetchSchedule(dateKey, requestedDate, false)
      .finally(() => pendingSchedules.delete(dateKey));
    pendingSchedules.set(dateKey, pending);
  }
  return pendingSchedules.get(dateKey)!;
}

async function initialScreeningsHtml(seo) {
  // Query filters belong to the interactive view; do not render unfiltered results for them.
  if (seo.robots !== "index,follow") return "";
  const dateKey = selectedDateKey(seo.selectedDate);
  const entry = (await getCacheEntries()).find(([key]) => key === `showings:v34:all:${dateKey}`)?.[1];
  void getSchedule(dateKey, seo.selectedDate).catch((error) => console.warn("HTML schedule refresh failed", error.message));
  if (!entry) return "<p>Kinokava laaditakse. Seansside nägemiseks laadi leht hetke pärast uuesti.</p>";
  const value = entry.value as SchedulePayload | any[];
  return renderSeoShowings((Array.isArray(value) ? value : value.showings).map(ensureShowingCity), {
    city: seo.city, cinema: seo.cinema, dateKey,
    minimumDateTime: seo.selectedDate === "today" ? dateTimeKeyInTallinn() : `${dateKey}T00:00:00`,
  });
}

app.use(cors());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/scrape-progress", (req, res) => {
  res.set("Cache-Control", "no-store");

  const requestedDate = req.query.date?.toString() === "tomorrow" ? "tomorrow" : "today";
  const dateKey = selectedDateKey(requestedDate);
  const scheduleCacheKey = `showings:v34:all:${dateKey}`;
  const progress = scrapeProgressByKey.get(scheduleCacheKey);

  res.json({
    date: requestedDate,
    dateKey,
    scrapeProgress: progress?.active ? progress : null,
  });
});

app.get("/api/scrape-failures", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");

    res.json({
      failureLog: await getRecentScrapeFailuresFromDisk(),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/showings", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");

    const requestedDate = req.query.date?.toString() === "tomorrow" ? "tomorrow" : "today";
    const dateKey = selectedDateKey(requestedDate);
    const refresh = req.query.refresh === "1" || req.query.refresh === "true";
    const scheduleCacheKey = `showings:v34:all:${dateKey}`;
    const { value, cache, updatedAt, refreshing } = await getSchedule(dateKey, requestedDate, refresh);
    const scrapeProgress = scrapeProgressByKey.get(scheduleCacheKey);
    const baseShowings = onlyCurrentOrFuture(
      (Array.isArray(value) ? value : value.showings).map(ensureShowingCity),
      requestedDate,
    );
    const showings = cache === "stale" ? baseShowings : await refreshMissingMovieMetadata(baseShowings);
    const sources = Array.isArray(value) ? [] : value.sources;

    res.json({
      fetchedAt: new Date().toISOString(),
      date: requestedDate,
      dateKey,
      cache,
      cacheUpdatedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
      refreshing,
      scrapeProgress: scrapeProgress?.active ? scrapeProgress : null,
      metadata: {
        imdbRatings: process.env.OMDB_API_KEY ? "enabled" : "disabled",
      },
      sources,
      failureLog: await getRecentScrapeFailures(),
      count: showings.length,
      showings,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/movie-description", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");

    const title = req.query.title?.toString() ?? "";
    const originalTitle = req.query.originalTitle?.toString() ?? "";
    const imdbId = req.query.imdbId?.toString() || null;
    const imdbUrl = req.query.imdbUrl?.toString() || null;
    const translateParam = req.query.translate?.toString();
    const translate = translateParam === "background" || translateParam === "status" ? translateParam : "sync";

    if (!title && !originalTitle && !imdbId && !imdbUrl) {
      res.status(400).json({ error: "Missing movie identifier" });
      return;
    }

    const description = await getMovieDescription({
      title,
      originalTitle,
      imdbId,
      imdbUrl,
      translate,
    });

    res.json({
      title,
      originalTitle,
      imdbId,
      imdbUrl,
      description: description?.description ?? null,
      originalDescription: description?.originalDescription ?? null,
      originalSource: description?.originalSource ?? null,
      source: description?.source ?? null,
      translatedDescription: description?.translatedDescription ?? null,
      translationStatus: description?.translationStatus ?? null,
      translationSource: description?.translationSource ?? null,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/sitemap.xml", (req, res) => {
  res.set("Cache-Control", "public, max-age=3600");
  res.type("application/xml").send(buildSitemapXml());
});

app.use(express.static(frontendDistDirectory, { index: false }));

app.get(/^(?!\/api(?:\/|$)).*/, async (req, res, next) => {
  try {
    const html = await fs.promises.readFile(frontendIndexPath, "utf8");
    const seo = buildSeo(req);
    const screeningsHtml = await initialScreeningsHtml(seo);
    res.set("Cache-Control", "no-store");
    res.type("html").send(injectSeo(html, seo, screeningsHtml));
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(502).json({
    error: "Failed to fetch cinema schedule",
    message: error.message,
  });
});

app.listen(Number(port), host, () => {
  console.log(`Server running on ${host ?? "0.0.0.0"}:${port}`);
});
