import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getApolloRegionalSchedule } from "./scrapers/apollo.js";
import { getArtisSchedule } from "./scrapers/artis.js";
import { cityForCinema } from "./scrapers/city.js";
import { getCinamonKosmosSchedule } from "./scrapers/cinamon.js";
import { getElektriteaterSchedule } from "./scrapers/elektriteater.js";
import { getHiiumaaSchedule } from "./scrapers/hiiumaa.js";
import { getKoitSchedule } from "./scrapers/koit.js";
import { getRakvereSchedule } from "./scrapers/rakvere.js";
import { getSoprusSchedule } from "./scrapers/soprus.js";
import { getViimsiSchedule } from "./scrapers/viimsi.js";
import { getCached } from "./services/cache.js";
import { enrichShowingsWithMovieMetadata } from "./services/movieMetadata.js";

const app = express();
const port = process.env.PORT ?? 3000;
const host = process.env.HOST;
const scheduleTtlMs = 60 * 60 * 1000;
const appTimeZone = "Europe/Tallinn";
const currentFilePath = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFilePath);
const frontendDistDirectory = path.resolve(currentDirectory, "../../frontend/dist");
const frontendIndexPath = path.join(frontendDistDirectory, "index.html");

interface SchedulePayload {
  showings: any[];
  sources: Array<{
    name: string;
    status: string;
    error?: string;
    count: number;
  }>;
}

function dateKeyInTallinn(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: appTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function selectedDateKey(date = "today") {
  const now = new Date();

  if (date === "tomorrow") {
    now.setDate(now.getDate() + 1);
  }

  return dateKeyInTallinn(now);
}

function apolloDateFromKey(dateKey) {
  const [year, month, day] = dateKey.split("-");
  return `${day}.${month}.${year}`;
}

function onlySelectedDate(showings, dateKey) {
  return showings.filter((showing) => dateKeyInTallinn(showing.startsAt) === dateKey);
}

function ensureShowingCity(showing) {
  return {
    ...showing,
    city: showing.city || cityForCinema(showing.cinema),
    language: showing.language || "inglise",
  };
}

async function scrapeSource(name, load) {
  try {
    return {
      name,
      status: "ok",
      showings: await load(),
    };
  } catch (error) {
    console.error(`${name} scraper failed`, error);

    return {
      name,
      status: "error",
      error: error.message,
      showings: [],
    };
  }
}

app.use(cors());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/showings", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");

    const requestedDate = req.query.date?.toString() === "tomorrow" ? "tomorrow" : "today";
    const dateKey = selectedDateKey(requestedDate);
    const refresh = req.query.refresh === "1" || req.query.refresh === "true";
    const { value, cache, updatedAt } = await getCached<SchedulePayload | any[]>(
      `showings:v11:all:${dateKey}`,
      scheduleTtlMs,
      async () => {
        const sources = await Promise.all([
          scrapeSource("apollo", () => getApolloRegionalSchedule(apolloDateFromKey(dateKey))),
          scrapeSource("artis", () => getArtisSchedule(apolloDateFromKey(dateKey))),
          scrapeSource("cinamon", () => getCinamonKosmosSchedule(dateKey)),
          scrapeSource("elektriteater", () => getElektriteaterSchedule(dateKey)),
          scrapeSource("hiiumaa", () => getHiiumaaSchedule(dateKey)),
          scrapeSource("koit", () => getKoitSchedule(dateKey)),
          scrapeSource("rakvere", () => getRakvereSchedule(dateKey)),
          scrapeSource("soprus", () => getSoprusSchedule(dateKey)),
          scrapeSource("viimsi", () => getViimsiSchedule(apolloDateFromKey(dateKey))),
        ]);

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
          })),
        };
      },
      { refresh },
    );
    const showings = (Array.isArray(value) ? value : value.showings).map(ensureShowingCity);
    const sources = Array.isArray(value) ? [] : value.sources;

    res.json({
      fetchedAt: new Date().toISOString(),
      date: requestedDate,
      dateKey,
      cache,
      cacheUpdatedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
      metadata: {
        imdbRatings: process.env.OMDB_API_KEY ? "enabled" : "disabled",
      },
      sources,
      count: showings.length,
      showings,
    });
  } catch (error) {
    next(error);
  }
});

app.use(express.static(frontendDistDirectory));

app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
  res.sendFile(frontendIndexPath);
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
