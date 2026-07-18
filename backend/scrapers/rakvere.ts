import * as cheerio from "cheerio";

const BASE_URL = "https://www.rakvereteater.ee";
const RAKVERE_TIMEZONE = "Europe/Tallinn";

const estonianMonths = new Map([
  ["jaanuar", "01"],
  ["veebruar", "02"],
  ["märts", "03"],
  ["aprill", "04"],
  ["mai", "05"],
  ["juuni", "06"],
  ["juuli", "07"],
  ["august", "08"],
  ["september", "09"],
  ["oktoober", "10"],
  ["november", "11"],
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
    timeZone: RAKVERE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function currentYearInTallinn() {
  return Number.parseInt(todayInTallinn().slice(0, 4), 10);
}

function dateKeyFromRakvereDate(value, year = currentYearInTallinn()) {
  const match = cleanText(value).match(/^\S+,\s*(\d{1,2})\.\s*([a-zõäöüšž]+)\s+(\d{1,2}:\d{2})$/i);

  if (!match) {
    return null;
  }

  const [, day, monthName, time] = match;
  const month = estonianMonths.get(monthName.toLocaleLowerCase("et-EE"));

  if (!month) {
    return null;
  }

  return {
    dateKey: `${year}-${month}-${day.padStart(2, "0")}`,
    time,
  };
}

function titleCaseIfUppercase(value) {
  const title = cleanText(value);

  if (title !== title.toLocaleUpperCase("et-EE")) {
    return title;
  }

  return title
    .toLocaleLowerCase("et-EE")
    .split(" ")
    .map((word) => word ? word.charAt(0).toLocaleUpperCase("et-EE") + word.slice(1) : word)
    .join(" ");
}

function extractShowingId(value) {
  if (!value) return null;
  return value.match(/\/performances\/(\d+)\/buy/)?.[1] ?? null;
}

function imageUrl(value, style) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.pathname = url.pathname.replace("/styles/portrait/public/", `/styles/${style}/public/`);

  return url.toString();
}

function originalImageUrl(value) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.pathname = url.pathname.replace(/\/styles\/[^/]+\/public\//, "/");
  url.search = "";

  return url.toString();
}

export async function getRakvereSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(`${BASE_URL}/kino-kava`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Rakvere Teatrikino returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $(".table-main-schedule tbody tr").each((_, rowElement) => {
    const row = $(rowElement);
    const parsedDate = dateKeyFromRakvereDate(row.find("#event-date").text());

    if (!parsedDate || parsedDate.dateKey !== dateKey) {
      return;
    }

    const titleElement = row.find("#title a").first();
    const eventUrl = titleElement.attr("href") ?? row.find(".clickable-row").first().attr("data-href");
    const bookingUrl = row.find("#purchase-ticket a").attr("href");
    const posterSource = row.find("#thumb-pic img").attr("src");
    const comment = cleanText(row.find("#comments").text());

    showings.push({
      provider: "rakvere",
      eventId: eventUrl?.replace(/^\/+/, "") || null,
      showingId: extractShowingId(bookingUrl),
      title: titleCaseIfUppercase(titleElement.text()),
      originalTitle: "",
      startsAt: `${parsedDate.dateKey}T${parsedDate.time}:00.0000000`,
      cinema: "Rakvere Teatrikino",
      city: "Rakvere",
      hall: cleanText(row.find("#location").text()),
      ageRating: "",
      genres: [],
      availableSeats: null,
      totalSeats: null,
      seatOccupancyPercent: null,
      language: null,
      subtitles: [],
      format: comment || null,
      eventUrl: absoluteUrl(eventUrl),
      bookingUrl: absoluteUrl(bookingUrl),
      posterUrl: imageUrl(posterSource, "portrait"),
      largePosterUrl: originalImageUrl(posterSource),
      trailerUrl: null,
    });
  });

  return showings.filter((showing) => showing.title && showing.startsAt);
}
