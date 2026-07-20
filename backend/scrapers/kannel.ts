import * as cheerio from "cheerio";
import { normalizeAgeRating } from "./ageRating.js";
import { normalizeLanguage, normalizeLanguageList } from "./language.js";

const BASE_URL = "https://kinokannel.ee";
const KANNEL_TIMEZONE = "Europe/Tallinn";

const estonianMonths = new Map([
  ["01", "01"],
  ["02", "02"],
  ["03", "03"],
  ["04", "04"],
  ["05", "05"],
  ["06", "06"],
  ["07", "07"],
  ["08", "08"],
  ["09", "09"],
  ["10", "10"],
  ["11", "11"],
  ["12", "12"],
]);

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function cleanText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function dateKeyInTallinn(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KANNEL_TIMEZONE,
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

function imageUrl(value) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  return resolvedUrl;
}

function parseDateHeader(value, requestedDateKey) {
  const match = cleanText(value).match(/(\d{1,2})\.(\d{1,2})/);

  if (!match) {
    return null;
  }

  const [, day, month] = match;
  const normalizedMonth = estonianMonths.get(month.padStart(2, "0"));

  if (!normalizedMonth) {
    return null;
  }

  return `${requestedDateKey.slice(0, 4)}-${normalizedMonth}-${day.padStart(2, "0")}`;
}

function originalTitleAndYear(value) {
  const cleaned = cleanText(value);
  const match = cleaned.match(/^(.*?)\s*\((\d{4})\)$/);

  if (!match) {
    return {
      originalTitle: cleaned,
      productionYear: null,
    };
  }

  return {
    originalTitle: cleanText(match[1]),
    productionYear: Number(match[2]),
  };
}

function splitGenres(value) {
  return cleanText(value)
    .split(",")
    .map((genre) => genre.trim())
    .filter(Boolean);
}

function parseAgeRating(value) {
  const normalized = cleanText(value).toLocaleLowerCase("et-EE");

  if (normalized.includes("perefilm")) {
    return normalizeAgeRating("PERE");
  }

  const match = normalized.match(/alla\s+(\d+)/);

  if (!match) {
    return "";
  }

  return normalizeAgeRating(normalized.includes("mittesoovitatav") ? `MS-${match[1]}` : `K-${match[1]}`);
}

function parseIconMetadata($, item) {
  const ageRatingValues = [];
  const languageValues = [];

  item.find(".kinokava-group-ikoonid img").each((_, element) => {
    const image = $(element);
    const value = image.attr("title") || image.attr("alt") || "";
    const src = image.attr("src") || "";

    if (/vanusereitingu-ikoonid/i.test(src)) {
      ageRatingValues.push(value);
    }

    if (/filmi-keele-ikoonid/i.test(src)) {
      languageValues.push(value);
    }
  });

  return {
    ageRating: parseAgeRating(ageRatingValues[0] ?? ""),
    language: normalizeLanguage(languageValues[0]),
  };
}

function parseShowingDateAndTime(value, requestedDateKey) {
  const match = cleanText(value).match(/(\d{1,2})\.(\d{1,2})\s+(\d{1,2}:\d{2})/);

  if (!match) {
    return null;
  }

  const [, day, month, time] = match;
  return {
    dateKey: `${requestedDateKey.slice(0, 4)}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
    time,
  };
}

export async function getKannelSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(`${BASE_URL}/kinokava-kuupaev`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Kino Kannel returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $(".view-kinokava-kuupaev .group-level-0").each((_, dateGroupElement) => {
    const dateGroup = $(dateGroupElement);
    const groupDateKey = parseDateHeader(dateGroup.children("h2").first().text(), dateKey);

    if (groupDateKey !== dateKey) {
      return;
    }

    dateGroup.find(".view-grouping.group-level-1").each((__, itemElement) => {
      const item = $(itemElement);
      const titleElement = item.find(".kinokava-field-title a").first();
      const eventUrl = titleElement.attr("href");
      const title = cleanText(titleElement.text());
      const posterSource = item.find(".kinokava-field-poster img").attr("src");
      const { originalTitle, productionYear } = originalTitleAndYear(item.find(".kinokava-field-originaalpealkiri").text());
      const { ageRating, language } = parseIconMetadata($, item);
      const genres = splitGenres(item.find(".kinokava-field-zanr").text());
      const description = cleanText(item.find(".kinokava-field-content").text());

      item.find(".views-row").each((___, showingElement) => {
        const showing = $(showingElement);
        const showingLink = showing.find(".views-field-field-seansi-marge a").first();
        const bookingUrl = showingLink.attr("href");
        const parsed = parseShowingDateAndTime(showingLink.text(), dateKey);

        if (!parsed || parsed.dateKey !== dateKey) {
          return;
        }

        showings.push({
          provider: "kannel",
          eventId: extractId(eventUrl, /\/film\/([^/?#]+)/),
          showingId: extractId(bookingUrl, /\/seanss\/([^/?#]+)/),
          title,
          originalTitle,
          productionYear,
          startsAt: `${parsed.dateKey}T${parsed.time}:00.0000000`,
          cinema: "Kino Kannel",
          city: "Võru",
          hall: "",
          ageRating,
          genres,
          availableSeats: null,
          totalSeats: null,
          seatOccupancyPercent: null,
          language,
          subtitles: normalizeLanguageList([]),
          format: null,
          eventUrl: absoluteUrl(eventUrl),
          bookingUrl: absoluteUrl(bookingUrl),
          posterUrl: imageUrl(posterSource),
          largePosterUrl: imageUrl(posterSource),
          trailerUrl: null,
          description: description || null,
        });
      });
    });
  });

  return showings.filter((showing) => showing.title && showing.startsAt);
}
