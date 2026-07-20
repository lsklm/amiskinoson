import * as cheerio from "cheerio";
import { normalizeAgeRating } from "./ageRating.js";

const BASE_URL = "https://www.kultuurimaja.ee";
const KULTUURIMAJA_TIMEZONE = "Europe/Tallinn";

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function cleanText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function dateKeyInTallinn(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KULTUURIMAJA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function extractId(url, pattern) {
  if (!url) return null;
  return url.match(pattern)?.[1] ?? null;
}

function splitGenres(value) {
  return cleanText(value)
    .split(",")
    .map((genre) => genre.trim())
    .filter(Boolean);
}

function parseAgeRating(value) {
  const normalized = cleanText(value).toLocaleLowerCase("et-EE");

  if (normalized.includes("kõigile sobilik") || normalized.includes("kogupere") || normalized.includes("perefilm")) {
    return normalizeAgeRating("PERE");
  }

  const match = normalized.match(/alla\s+(\d+)/);

  if (!match) {
    return "";
  }

  return normalizeAgeRating(normalized.includes("mittesoovitatav") ? `MS-${match[1]}` : `K-${match[1]}`);
}

function fullSizeImageUrl(value) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.pathname = url.pathname.replace(/-\d+x\d+(\.[^.]+)$/i, "$1");

  return url.toString();
}

function parseShowingDateTime(value, requestedDateKey) {
  const match = cleanText(value).match(/(\d{1,2})\.(\d{1,2}).*?(\d{1,2}:\d{2})/);

  if (!match) {
    return null;
  }

  const [, day, month, time] = match;

  return {
    dateKey: `${requestedDateKey.slice(0, 4)}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
    time,
  };
}

function metadataText($, item) {
  return item
    .find(".event-last-row span")
    .map((_, element) => cleanText($(element).text()))
    .get()
    .join(" ");
}

export async function getKultuurimajaSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(`${BASE_URL}/kategooria/kino/`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Haapsalu Kultuurikeskus returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $("a.event").each((_, itemElement) => {
    const item = $(itemElement);
    const eventUrl = item.attr("href");
    const title = cleanText(item.find("h3").first().text());
    const parsed = parseShowingDateTime(item.find(".event-time").text(), dateKey);

    if (!parsed || parsed.dateKey !== dateKey) {
      return;
    }

    const posterUrl = fullSizeImageUrl(item.find(".event-left img").attr("src"));
    const metadata = metadataText($, item);

    showings.push({
      provider: "kultuurimaja",
      eventId: extractId(eventUrl, /\/syndmused\/([^/?#]+)/),
      showingId: extractId(eventUrl, /\/syndmused\/([^/?#]+)/),
      title,
      originalTitle: "",
      startsAt: `${parsed.dateKey}T${parsed.time}:00.0000000`,
      cinema: "Haapsalu Kultuurikeskus",
      city: "Haapsalu",
      hall: "",
      ageRating: parseAgeRating(metadata),
      genres: splitGenres(item.find(".single-cat-zanr").text()),
      availableSeats: null,
      totalSeats: null,
      seatOccupancyPercent: null,
      language: null,
      subtitles: [],
      format: null,
      eventUrl: absoluteUrl(eventUrl),
      bookingUrl: absoluteUrl(eventUrl),
      posterUrl,
      largePosterUrl: posterUrl,
      trailerUrl: null,
    });
  });

  return showings.filter((showing) => showing.title && showing.startsAt);
}
