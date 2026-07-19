import * as cheerio from "cheerio";

const BASE_URL = "https://kinosoprus.ee";
const SOPRUS_TIMEZONE = "Europe/Tallinn";

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function firstSrcFromSrcset(srcset) {
  return srcset?.split(",")[0]?.trim()?.split(/\s+/)[0] ?? null;
}

function imageUrl(value, { width, height }) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.searchParams.set("width", width.toString());
  url.searchParams.set("height", height.toString());
  url.searchParams.set("quality", "82");
  url.searchParams.set("format", "auto");

  return url.toString();
}

function dateKeyInTallinn(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SOPRUS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value instanceof Date ? value : new Date(value));
}

function todayInTallinn() {
  return dateKeyInTallinn();
}

function splitGenres(value) {
  if (!value) return [];
  return value
    .split(",")
    .map((genre) => genre.trim())
    .filter(Boolean)
    .map((genre) => genre.charAt(0).toUpperCase() + genre.slice(1));
}

function extractShowingId(bookingUrl) {
  if (!bookingUrl) return null;
  return bookingUrl.match(/\/checkout\/([^/?#]+)/)?.[1] ?? null;
}

function cleanText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function releaseYear(value?: string | null) {
  return value?.match(/\d{4}/)?.[0] ?? null;
}

async function fetchMovieDetails(eventUrl) {
  const resolvedUrl = absoluteUrl(eventUrl);

  if (!resolvedUrl) {
    return {};
  }

  const response = await fetch(resolvedUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    return {};
  }

  const $ = cheerio.load(await response.text());
  const originalTitle = cleanText($(".title-secondary").first().text()).replace(/^\((.*)\)$/, "$1");
  let director = null;

  $(".film-detail").each((_, detailElement) => {
    const detail = $(detailElement);
    const key = cleanText(detail.find("strong").first().text());
    const value = cleanText(detail.find("p").last().text());

    if (/režissöör|director/i.test(key)) {
      director = value;
    }
  });

  const year = releaseYear($(".film-details > div").first().find("p").map((_, item) => cleanText($(item).text())).get().join(" "));

  return {
    originalTitle,
    director,
    productionYear: year,
  };
}

async function enrichMovieDetails(showings) {
  const detailUrls = [...new Set(showings.map((showing) => showing.eventUrl).filter(Boolean))];
  const detailsByUrl = new Map();

  await Promise.all(detailUrls.map(async (eventUrl) => {
    try {
      detailsByUrl.set(eventUrl, await fetchMovieDetails(eventUrl));
    } catch (error) {
      console.warn(`Sõprus movie detail lookup failed for "${eventUrl}": ${error.message}`);
      detailsByUrl.set(eventUrl, {});
    }
  }));

  return showings.map((showing) => {
    const details = detailsByUrl.get(showing.eventUrl) ?? {};

    return {
      ...showing,
      originalTitle: details.originalTitle || showing.originalTitle,
      director: details.director ?? null,
      productionYear: details.productionYear ?? null,
    };
  });
}

export async function getSoprusSchedule(dateKey = todayInTallinn()) {
  const response = await fetch(`${BASE_URL}/kinokava/`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!response.ok) {
    throw new Error(`Sõprus returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const showings = [];

  $(".kinola-date-group").each((_, groupElement) => {
    const group = $(groupElement);

    group.find(".kinola-event").each((__, eventElement) => {
      const event = $(eventElement);
      const timeElement = event.find(".kinola-event-time time").first();
      const startsAt = timeElement.attr("datetime") ?? null;

      if (!startsAt || dateKeyInTallinn(startsAt) !== dateKey) {
        return;
      }

      const title = event.find(".kinola-event-title .kinola-title").text().trim();
      const eventUrl = event.find(".kinola-event-title a").attr("href");
      const bookingUrl = event.find(".kinola-event-tickets-link").attr("href");
      const posterImage = event.find(".kinola-event-poster img").first();
      const posterSource = firstSrcFromSrcset(posterImage.attr("srcset")) ?? posterImage.attr("src");
      const genreText = event.find(".kinola-event-meta .film-genre").text().trim();

      showings.push({
        provider: "soprus",
        eventId: eventUrl?.match(/\/film\/([^/]+)/)?.[1] ?? null,
        showingId: extractShowingId(bookingUrl),
        title,
        originalTitle: "",
        startsAt,
        cinema: "Kino Sõprus",
        city: "Tallinn",
        hall: "",
        ageRating: "",
        genres: splitGenres(genreText),
        availableSeats: null,
        totalSeats: null,
        seatOccupancyPercent: null,
        language: null,
        subtitles: [],
        format: null,
        eventUrl: absoluteUrl(eventUrl),
        bookingUrl: absoluteUrl(bookingUrl),
        posterUrl: imageUrl(posterSource, { width: 350, height: 200 }),
        largePosterUrl: imageUrl(posterSource, { width: 1920, height: 1080 }),
        trailerUrl: null,
      });
    });
  });

  return enrichMovieDetails(showings.filter((showing) => showing.title && showing.startsAt));
}
