import * as cheerio from "cheerio";
import { normalizeLanguage, normalizeLanguageList } from "./language.js";

const BASE_URL = "https://elektriteater.ee";
const ELEKTRITEATER_TIMEZONE = "Europe/Tallinn";

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function cleanText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function dateKeyInTallinn(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ELEKTRITEATER_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function dateKeyFromElektriteaterDate(value) {
  const match = value?.match(/^(\d{4})(\d{2})(\d{2})$/);

  if (!match) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

function extractId(url, pattern) {
  if (!url) return null;
  return url.match(pattern)?.[1] ?? null;
}

function firstSrcFromSrcset(srcset) {
  return srcset?.split(",")[0]?.trim()?.split(/\s+/)[0] ?? null;
}

function imageUrl(value, { width, height = null }) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl || resolvedUrl.startsWith("data:")) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.searchParams.set("width", width.toString());

  if (height) {
    url.searchParams.set("height", height.toString());
  } else {
    url.searchParams.delete("height");
  }

  url.searchParams.set("quality", "85");

  return url.toString();
}

function languageAndSubtitles($, session) {
  let language = null;
  let subtitles = [];

  session.find(".session__tag").each((_, tagElement) => {
    const tag = $(tagElement);
    const icon = tag.find("use").attr("xlink:href") ?? tag.find("use").attr("href") ?? "";
    const text = cleanText(tag.find(".tag__text").text());

    if (!text) {
      return;
    }

    if (icon.includes("ear-hearing")) {
      language = normalizeLanguage(text);
    }

    if (icon.includes("subtitles")) {
      subtitles = normalizeLanguageList(
        text
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      );
    }
  });

  return { language, subtitles };
}

export async function getElektriteaterSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(BASE_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Elektriteater returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $(".sessions__grid .sessions__grid-col").each((_, columnElement) => {
    const column = $(columnElement);
    const eventDateKey = dateKeyFromElektriteaterDate(column.attr("data-date"));

    if (eventDateKey !== dateKey) {
      return;
    }

    const session = column.find("article.session").first();
    const time = cleanText(session.find(".session__time-item--time").text());
    const eventUrl = session.find(".session__link").attr("href");
    const bookingUrl = session.find(".session__action").attr("href");
    const posterSource = firstSrcFromSrcset(session.find(".session__image img").attr("data-srcset")) ??
      session.find(".session__image img").attr("data-src");
    const { language, subtitles } = languageAndSubtitles($, session);

    if (!time) {
      return;
    }

    showings.push({
      provider: "elektriteater",
      eventId: extractId(eventUrl, /\/film\/([^/]+)/),
      showingId: extractId(bookingUrl, /\/checkout\/([^/?#]+)/),
      title: cleanText(session.find(".session__title").text()),
      originalTitle: "",
      startsAt: `${eventDateKey}T${time}:00.0000000`,
      cinema: "Elektriteater",
      city: "Tartu",
      hall: cleanText(session.find(".session__location").text()),
      ageRating: "",
      genres: session
        .find(".session__program")
        .map((_, program) => cleanText($(program).text()))
        .get()
        .filter(Boolean),
      availableSeats: null,
      totalSeats: null,
      seatOccupancyPercent: null,
      language,
      subtitles,
      format: null,
      eventUrl: absoluteUrl(eventUrl),
      bookingUrl: absoluteUrl(bookingUrl),
      posterUrl: imageUrl(posterSource, { width: 350, height: 200 }),
      largePosterUrl: imageUrl(posterSource, { width: 1000 }),
      trailerUrl: null,
    });
  });

  return showings.filter((showing) => showing.title && showing.startsAt);
}
