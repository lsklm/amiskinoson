import { normalizeAgeRating } from "./ageRating.js";
import { normalizeLanguage, normalizeLanguageList } from "./language.js";

const BASE_URL = "https://thulekoda.ee";
const API_URL = "https://thule.kinola.ee/api/public/v1/events";
const THULE_TIMEZONE = "Europe/Tallinn";

function dateKeyInTallinn(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: THULE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function nextDateKey(dateKey) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);

  return date.toISOString().slice(0, 10);
}

function cleanText(value) {
  return `${value ?? ""}`.replace(/\s+/g, " ").trim();
}

function displayTitle(value) {
  return cleanText(value)
    .replace(/\s*\((?:eesti|inglise|vene)\s+keeles\)\s*$/i, "")
    .trim();
}

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function imageUrl(value, width) {
  if (!value) {
    return null;
  }

  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.searchParams.set("width", width.toString());
  url.searchParams.set("quality", "85");

  return url.toString();
}

function productionUrl(productionId) {
  return productionId ? `${BASE_URL}/kino?kview=tutvustus&film=${encodeURIComponent(productionId)}` : null;
}

function dateKeyFromLocalTime(value) {
  return typeof value === "string" ? value.slice(0, 10) : null;
}

function apiUrl(dateKey) {
  const url = new URL(API_URL);
  url.searchParams.set("time_from", `${dateKey}T00:00:00+03:00`);
  url.searchParams.set("time_to", `${nextDateKey(dateKey)}T00:00:00+03:00`);
  url.searchParams.set("limit", "200");

  return url.toString();
}

export async function getThuleSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(apiUrl(dateKey), {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Thule Kino returned ${response.status} ${response.statusText}`);
  }

  const payload = await response.json() as any;
  const events = Array.isArray(payload?.data) ? payload.data : [];

  return events
    .filter((event) => event?.visibility === "public")
    .filter((event) => dateKeyFromLocalTime(event.local_time) === dateKey)
    .map((event) => {
      const production = event.production ?? {};
      const imageSource = production.image?.src ?? production.image?.thumbnail ?? null;
      const originalTitle = cleanText(production.originalName);
      const title = displayTitle(production.name);

      return {
        provider: "thule",
        eventId: production.id ?? null,
        showingId: event.id ?? null,
        title,
        originalTitle,
        productionYear: production.year ? Number(production.year) : null,
        startsAt: event.local_time,
        cinema: "Thule Kino",
        city: "Kuressaare",
        hall: cleanText(event.room?.name),
        ageRating: normalizeAgeRating(production.rating),
        genres: [],
        availableSeats: null,
        totalSeats: null,
        seatOccupancyPercent: null,
        language: normalizeLanguage(production.languages?.[0]),
        subtitles: normalizeLanguageList(production.subtitles ?? []),
        format: null,
        eventUrl: productionUrl(production.id),
        bookingUrl: absoluteUrl(event.checkout_url),
        posterUrl: imageUrl(imageSource, 700),
        largePosterUrl: imageUrl(imageSource, 1400),
        trailerUrl: null,
        imdbId: cleanText(production.imdb_id) || null,
      };
    })
    .filter((showing) => showing.title && showing.startsAt);
}
