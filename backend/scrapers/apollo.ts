import * as cheerio from "cheerio";
import { normalizeAgeRating } from "./ageRating.js";
import { cityForCinema } from "./city.js";
import { normalizeLanguage, normalizeLanguageList } from "./language.js";
import { getCached } from "../services/cache.js";

const BASE_URL = "https://www.apollokino.ee";
const APOLLO_TIMEZONE = "Europe/Tallinn";
const APOLLO_CACHE_TTL_MS = 60 * 60 * 1000;
const APOLLO_THEATRE_AREA_IDS = [
  "1004", // Tallinn, all Apollo cinemas
  "1026", // Keila
  "1015", // Tartu, all Apollo cinemas
  "1002", // Pärnu
  "1012", // Saaremaa
  "1008", // Narva Astri
  "1019", // Jõhvi
  "1025", // Viljandi
];

function absoluteUrl(value) {
  if (!value) return null;
  if (value.startsWith("//")) return `https:${value}`;
  return new URL(value, BASE_URL).toString();
}

function extractId(url, pattern) {
  if (!url) return null;
  return url.match(pattern)?.[1] ?? null;
}

function firstSrcFromSrcset(srcset) {
  return srcset?.split(",")[0]?.trim()?.split(/\s+/)[0] ?? null;
}

function largerImageUrl(value) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.searchParams.set("width", "1920");
  url.searchParams.set("height", "1080");
  url.searchParams.set("format", "jpg");
  url.searchParams.set("quality", "95");

  return url.toString();
}

function posterImageUrl(value) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.searchParams.set("width", "350");
  url.searchParams.set("height", "200");
  url.searchParams.set("format", "webp");
  url.searchParams.set("quality", "75");

  return url.toString();
}

function splitLanguageList(value) {
  if (!value) return [];
  return normalizeLanguageList(value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean));
}

function inferTotalSeats(availableSeats, occupiedPercent) {
  if (!Number.isFinite(availableSeats) || !Number.isFinite(occupiedPercent)) {
    return null;
  }

  if (occupiedPercent <= 0) {
    return availableSeats;
  }

  if (occupiedPercent >= 100) {
    return null;
  }

  return Math.round(availableSeats / (1 - occupiedPercent / 100));
}

function todayForApollo() {
  const parts = new Intl.DateTimeFormat("et-EE", {
    timeZone: APOLLO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${values.day}.${values.month}.${values.year}`;
}

export async function getApolloSchedule(theatreAreaId = "1004", date = todayForApollo()) {
  const url = new URL("/schedule", BASE_URL);

  if (theatreAreaId) {
    url.searchParams.set("theatreAreaID", theatreAreaId);
  }

  if (date) {
    url.searchParams.set("dt", date);
  }

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Apollo returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  return $(".schedule-card")
    .map((_, element) => {
      const card = $(element);
      const eventUrl =
        card.find(".schedule-card__title").closest("a").attr("href") ??
        card.find(".schedule-card__image-container > a").attr("href");
      const bookingUrl = card.find(".schedule-card__primary-button").attr("href");
      const posterUrl = firstSrcFromSrcset(
        card.find(".schedule-card__image img").attr("data-srcset") ??
          card.find(".schedule-card__image img").attr("srcset"),
      );
      const trailerButton = card.find(".js-event-trailer-button");
      const options: Record<string, { value: string; graphValue: number }> = {};

      card.find(".schedule-card__option").each((_, optionElement) => {
        const option = $(optionElement);
        const label = option.find(".schedule-card__option-label").text().trim();
        const value = option.find(".schedule-card__option-title").last().text().trim();

        if (label) {
          options[label] = {
            value,
            graphValue: Number.parseFloat(option.find(".schedule-card__graph").attr("data-value")),
          };
        }
      });

      const cinema =
        card.find(".schedule-card__cinema--desktop").text().trim() ||
        card.find(".schedule-card__cinema").first().text().trim();
      const title = card.find(".schedule-card__title").text().trim();
      const startsAt = card.find(".schedule-card__time").attr("datetime") ?? null;
      const availableSeats = Number.parseInt(options["Vabu kohti"]?.value, 10) || null;
      const occupiedPercent = options["Vabu kohti"]?.graphValue;

      return {
        provider: "apollo",
        eventId:
          trailerButton.attr("data-eventid") ?? extractId(eventUrl, /\/event\/(\d+)/),
        showingId: extractId(bookingUrl, /\/websales\/show\/(\d+)/),
        title,
        originalTitle: card.find(".schedule-card__secondary-title").text().trim(),
        startsAt,
        cinema,
        city: cityForCinema(cinema),
        hall: card.find(".schedule-card__hall").text().trim(),
        ageRating: normalizeAgeRating(card.find(".schedule-card__tag").text()),
        genres: card
          .find(".schedule-card__genre")
          .map((_, genre) => $(genre).text().replace(/,$/, "").trim())
          .get()
          .filter(Boolean),
        availableSeats,
        totalSeats: inferTotalSeats(availableSeats, occupiedPercent),
        seatOccupancyPercent: Number.isFinite(occupiedPercent) ? occupiedPercent : null,
        language: normalizeLanguage(options.Keel?.value),
        subtitles: splitLanguageList(options.Subtiitrid?.value),
        format: options.Formaat?.value || null,
        eventUrl: absoluteUrl(eventUrl),
        bookingUrl: absoluteUrl(bookingUrl),
        posterUrl: posterImageUrl(posterUrl),
        largePosterUrl: largerImageUrl(posterUrl),
        trailerUrl: absoluteUrl(trailerButton.attr("data-src")),
      };
    })
    .get()
    .filter((showing) => showing.title && showing.startsAt);
}

export async function getApolloRegionalSchedule(date = todayForApollo()) {
  const showings = [];

  for (const theatreAreaId of APOLLO_THEATRE_AREA_IDS) {
    try {
      const { value } = await getCached(
        `apollo-area:v2:${theatreAreaId}:${date}`,
        APOLLO_CACHE_TTL_MS,
        () => getApolloSchedule(theatreAreaId, date),
        { staleOnError: true },
      );

      showings.push(...value);
    } catch (error) {
      console.warn(`Apollo theatre area ${theatreAreaId} failed`, error);
    }
  }

  if (showings.length === 0) {
    throw new Error("All Apollo theatre areas failed");
  }

  const seen = new Set();

  return showings.filter((showing) => {
    const key = showing.showingId ?? [
      showing.provider,
      showing.eventId,
      showing.startsAt,
      showing.cinema,
      showing.hall,
    ].join(":");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}
