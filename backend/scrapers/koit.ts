import * as cheerio from "cheerio";
import { normalizeAgeRating } from "./ageRating.js";
import { normalizeLanguage, normalizeLanguageList } from "./language.js";

const BASE_URL = "https://kinokoit.ee";
const KOIT_TIMEZONE = "Europe/Tallinn";

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function extractId(url, pattern) {
  if (!url) return null;
  return url.match(pattern)?.[1] ?? null;
}

function dateKeyInTallinn(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KOIT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function cleanText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function splitGenres(value) {
  if (!value) return [];

  return value
    .split(",")
    .map((genre) => genre.trim())
    .filter(Boolean);
}

function ageRatingFromImage(value) {
  const rating = value?.match(/\/ages\/([^./]+)\./)?.[1]?.toLocaleLowerCase("et-EE");

  if (!rating || rating === "questionmark") {
    return "";
  }

  if (rating === "family") {
    return normalizeAgeRating("PERE");
  }

  const match = rating.match(/^(ms|k)(\d+)$/);

  return normalizeAgeRating(match ? `${match[1]}-${match[2]}` : rating);
}

function imageUrl(value, { width, height = 0, crop = "0" }) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.pathname = url.pathname.replace(
    /\/get\/image\/\d+\/\d+\/[^/]+\//,
    `/get/image/${width}/${height}/${crop}/`,
  );

  return url.toString();
}

function parseSubtitles(value) {
  const normalized = cleanText(value)
    .replace(/\s+subtiitrid$/i, "")
    .replace(/\s+subt\.$/i, "");

  return normalizeLanguageList(
    normalized
      .split(/[-,/]/)
      .map((language) => language.trim())
      .filter(Boolean),
  );
}

function languageAndSubtitles($, item) {
  const texts = item
    .find(".right-side .subst .lang")
    .map((_, element) => cleanText($(element).text()))
    .get()
    .filter(Boolean);
  const languageText = texts.find((value) => /keeles$/i.test(value));
  const subtitleText = texts.find((value) => /subtiitrid|subt\./i.test(value));

  return {
    language: normalizeLanguage(languageText),
    subtitles: subtitleText ? parseSubtitles(subtitleText) : [],
  };
}

function startsAtFromDateAndTime(dateKey, time) {
  return `${dateKey}T${time}:00.0000000`;
}

export async function getKoitSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(BASE_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Kino Koit returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $("#modCalendarFull .item").each((_, itemElement) => {
    const item = $(itemElement);
    const titleElement = item.find(".info > .desk--only h4 > a").first();
    const eventUrl = titleElement.attr("href") ?? item.find(".imageCont a").attr("href");
    const eventDateKey = eventUrl?.match(/\/kalender\/(\d{4}-\d{2}-\d{2})\//)?.[1] ?? null;

    if (eventDateKey !== dateKey) {
      return;
    }

    const title = cleanText(titleElement.text());
    const originalTitle = cleanText(item.find(".info > .desk--only .originalHeading").first().text());
    const posterSource = item.find(".imageCont img").attr("src");
    const ageRating = ageRatingFromImage(item.find(".right-side .mark img").attr("src"));
    const { language, subtitles } = languageAndSubtitles($, item);

    item.find(".seanses .seans").each((__, showingElement) => {
      const showing = $(showingElement);
      const time = cleanText(showing.clone().children().remove().end().text()).match(/\d{1,2}:\d{2}/)?.[0];
      const bookingUrl = showing.attr("data-buy") || item.find("#buyTicket").attr("href");

      if (!time || !bookingUrl) {
        return;
      }

      showings.push({
        provider: "koit",
        eventId: extractId(eventUrl, /\/kalender\/\d{4}-\d{2}-\d{2}\/([^/]+)/),
        showingId: extractId(bookingUrl, /\/screening\/([^/]+)/),
        title,
        originalTitle,
        startsAt: startsAtFromDateAndTime(eventDateKey, time),
        cinema: "Kino Koit",
        city: "Tõrva",
        hall: "",
        ageRating,
        genres: splitGenres(item.find(".info > .desk--only .zanrs").first().text()),
        availableSeats: null,
        totalSeats: null,
        seatOccupancyPercent: null,
        language,
        subtitles,
        format: null,
        eventUrl: absoluteUrl(eventUrl),
        bookingUrl: absoluteUrl(bookingUrl),
        posterUrl: imageUrl(posterSource, { width: 350 }),
        largePosterUrl: imageUrl(posterSource, { width: 1920, height: 1080, crop: "c" }),
        trailerUrl: null,
      });
    });
  });

  return showings.filter((showing) => showing.title && showing.startsAt);
}
