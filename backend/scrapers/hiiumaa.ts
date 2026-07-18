import * as cheerio from "cheerio";

const BASE_URL = "https://hiiumaakino.ee";
const HIIUMAA_TIMEZONE = "Europe/Tallinn";

const estonianMonths = new Map([
  ["jaan", "01"],
  ["jaanuar", "01"],
  ["veebr", "02"],
  ["veebruar", "02"],
  ["märts", "03"],
  ["apr", "04"],
  ["aprill", "04"],
  ["mai", "05"],
  ["juuni", "06"],
  ["juuli", "07"],
  ["aug", "08"],
  ["august", "08"],
  ["sept", "09"],
  ["september", "09"],
  ["okt", "10"],
  ["oktoober", "10"],
  ["nov", "11"],
  ["november", "11"],
  ["dets", "12"],
  ["detsember", "12"],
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
    timeZone: HIIUMAA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function dateTimeFromHiiumaaDate(value) {
  const match = cleanText(value).match(
    /^\S+,\s*(\d{1,2})\.\s*([a-zõäöüšž]+)\.?\s+(\d{4})\s+(\d{1,2}:\d{2})$/i,
  );

  if (!match) {
    return null;
  }

  const [, day, monthName, year, time] = match;
  const month = estonianMonths.get(monthName.toLocaleLowerCase("et-EE").replace(/\.$/, ""));

  if (!month) {
    return null;
  }

  return {
    dateKey: `${year}-${month}-${day.padStart(2, "0")}`,
    time,
  };
}

function extractId(url, pattern) {
  if (!url) return null;
  return url.match(pattern)?.[1] ?? null;
}

function imageUrl(value, { width, height = null }) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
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

export async function getHiiumaaSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(BASE_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Hiiumaa Kino returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $(".kinola-event").each((_, eventElement) => {
    const event = $(eventElement);
    const parsedDate = dateTimeFromHiiumaaDate(event.find(".kinola-event-date").text());

    if (!parsedDate || parsedDate.dateKey !== dateKey) {
      return;
    }

    const titleElement = event.find(".kinola-event-details .kinola-event-title").first();
    const eventUrl = titleElement.attr("href") ?? event.find("a.kinola-event-title").first().attr("href");
    const bookingUrl = event.find(".kinola-event-tickets-link").attr("href");
    const posterSource = event.find(".kinola-event-poster img").attr("src");

    showings.push({
      provider: "hiiumaa",
      eventId: extractId(eventUrl, /\/film\/([^/]+)/),
      showingId: extractId(bookingUrl, /\/checkout\/([^/?#]+)/),
      title: cleanText(titleElement.text()),
      originalTitle: "",
      startsAt: `${parsedDate.dateKey}T${parsedDate.time}:00.0000000`,
      cinema: "Hiiumaa Kino",
      city: "Hiiumaa",
      hall: cleanText(event.find(".kinola-event-venue").text()),
      ageRating: "",
      genres: [],
      availableSeats: null,
      totalSeats: null,
      seatOccupancyPercent: null,
      language: null,
      subtitles: [],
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
