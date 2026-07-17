import * as cheerio from "cheerio";
import { normalizeAgeRating } from "./ageRating.js";
import { normalizeLanguage } from "./language.js";

const BASE_URL = "https://www.viimsikino.ee";
const VIIMSI_AREA_ID = "1003";
const VIIMSI_TIMEZONE = "Europe/Tallinn";

function absoluteUrl(value) {
  if (!value) return null;

  const url = new URL(value, BASE_URL);

  if (url.protocol === "http:") {
    url.protocol = "https:";
  }

  return url.toString();
}

function extractId(url, pattern) {
  if (!url) return null;
  return url.match(pattern)?.[1] ?? null;
}

function dateKeyInTallinn(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: VIIMSI_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayForViimsi() {
  const [year, month, day] = dateKeyInTallinn().split("-");
  return `${day}.${month}.${year}`;
}

function dateKeyFromViimsiDate(value) {
  const [day, month, year] = value.split(".");
  return `${year}-${month}-${day}`;
}

function startsAtFromDateAndTime(date, time) {
  return `${dateKeyFromViimsiDate(date)}T${time}:00.0000000`;
}

function cleanTitle(value) {
  return value.replace(/\((Eesti|Vene|Inglise) keeles\)/i, "").replace(/\s+/g, " ").trim();
}

function languageFromTitle(value) {
  const match = value.match(/\((Eesti|Vene|Inglise) keeles\)/i);
  return normalizeLanguage(match?.[1]);
}

function cleanOriginalTitle(value) {
  return value.replace(/\s*\(\d{4}\)\s*$/, "").replace(/\s+/g, " ").trim();
}

function ageRatingFromImage(value) {
  const rating = value?.match(/rating_large_([^./]+)\./)?.[1];

  if (!rating) {
    return "";
  }

  if (rating === "PERE") {
    return normalizeAgeRating("PERE");
  }

  const age = rating.match(/^(\d+)\+$/)?.[1];

  return normalizeAgeRating(age ? `K-${age}` : rating);
}

function posterUrl(value, size = "portrait_medium") {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  return resolvedUrl.replace("/portrait_micro/", `/${size}/`);
}

function formatAndHall(value) {
  const parts = (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const format = parts.includes("4K") ? "4K" : "2D";
  const hall = parts
    .filter((part) => !["4K", "Esilinastus"].includes(part))
    .at(-1) ?? "";

  return { format, hall };
}

export async function getViimsiSchedule(date = todayForViimsi()) {
  const url = new URL("/", BASE_URL);
  url.searchParams.set("area", VIIMSI_AREA_ID);
  url.searchParams.set("dt", date);

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Viimsi Kino returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $(".table-movies-row").each((_, rowElement) => {
    const row = $(rowElement);
    const titleElement = row.find(".movies-desc-title a").first();
    const titleText = titleElement.text();
    const title = cleanTitle(titleText);
    const language = languageFromTitle(titleText);
    const eventUrl = titleElement.attr("href");
    const eventId = extractId(eventUrl, /\/event\/(\d+)/);
    const originalTitle = cleanOriginalTitle(row.find(".movies-desc-alt-title a").first().text());
    const ageRating = ageRatingFromImage(row.find(".movies-desc-alt-title img").attr("src"));
    const thumbnail = row.find(".table-movies-thumb img").attr("src");
    const trailerUrl = row.find(".btn-trailer").attr("href") ?? null;

    row.find(".shows-time a").each((__, showElement) => {
      const show = $(showElement);
      const bookingUrl = show.attr("href");
      const { format, hall } = formatAndHall(show.attr("title"));
      const time = show.text().replace(/\s+/g, " ").trim().match(/\d{1,2}:\d{2}/)?.[0];

      if (!time) {
        return;
      }

      showings.push({
        provider: "viimsi",
        eventId,
        showingId: extractId(bookingUrl, /\/websales\/show\/(\d+)/),
        title,
        originalTitle,
        startsAt: startsAtFromDateAndTime(date, time),
        cinema: "Viimsi Kino",
        city: "Viimsi",
        hall,
        ageRating,
        genres: [],
        availableSeats: null,
        totalSeats: null,
        seatOccupancyPercent: null,
        language,
        subtitles: [],
        format,
        eventUrl: absoluteUrl(eventUrl),
        bookingUrl: absoluteUrl(bookingUrl),
        posterUrl: posterUrl(thumbnail),
        largePosterUrl: posterUrl(thumbnail, "portrait_large"),
        trailerUrl: absoluteUrl(trailerUrl),
      });
    });
  });

  return showings.filter((showing) => showing.title && showing.startsAt);
}
