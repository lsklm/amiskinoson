import express from "express";
import cors from "cors";
import { getApolloRegionalSchedule } from "./scrapers/apollo.js";
import { getArtisSchedule } from "./scrapers/artis.js";
import { getCinamonKosmosSchedule } from "./scrapers/cinamon.js";
import { getSoprusSchedule } from "./scrapers/soprus.js";
import { getViimsiSchedule } from "./scrapers/viimsi.js";
import { getCached } from "./services/cache.js";
import { enrichShowingsWithMovieMetadata } from "./services/movieMetadata.js";

const app = express();
const port = process.env.PORT ?? 3000;
const scheduleTtlMs = 60 * 60 * 1000;
const appTimeZone = "Europe/Tallinn";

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

app.use(cors());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/showings", async (req, res, next) => {
  try {
    const requestedDate = req.query.date?.toString() === "tomorrow" ? "tomorrow" : "today";
    const dateKey = selectedDateKey(requestedDate);
    const refresh = req.query.refresh === "1" || req.query.refresh === "true";
    const { value, cache, updatedAt } = await getCached(
      `showings:all:${dateKey}`,
      scheduleTtlMs,
      async () => {
        const [apolloShowings, artisShowings, cinamonShowings, soprusShowings, viimsiShowings] = await Promise.all([
          getApolloRegionalSchedule(apolloDateFromKey(dateKey)),
          getArtisSchedule(apolloDateFromKey(dateKey)),
          getCinamonKosmosSchedule(dateKey),
          getSoprusSchedule(dateKey),
          getViimsiSchedule(apolloDateFromKey(dateKey)),
        ]);

        const showings = onlySelectedDate(
          [
            ...apolloShowings,
            ...artisShowings,
            ...cinamonShowings,
            ...soprusShowings,
            ...viimsiShowings,
          ],
          dateKey,
        ).sort((left, right) => new Date(left.startsAt) - new Date(right.startsAt));

        return enrichShowingsWithMovieMetadata(showings);
      },
      { refresh },
    );

    res.json({
      fetchedAt: new Date().toISOString(),
      date: requestedDate,
      dateKey,
      cache,
      cacheUpdatedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
      metadata: {
        imdbRatings: process.env.OMDB_API_KEY ? "enabled" : "disabled",
      },
      count: value.length,
      showings: value,
    });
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

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
