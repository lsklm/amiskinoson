import { normalizeAgeRating } from "./ageRating.js";
import { normalizeLanguage, normalizeLanguageList } from "./language.js";

const BASE_URL = "https://cinamonkino.com";
const KOSMOS_CINEMA_ID = "1887271524";
const KOSMOS_TIMEZONE = "Europe/Tallinn";
const KOSMOS_LOCALE = "ee";

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, BASE_URL).toString();
}

function compact(value) {
  return value
    .filter(Boolean)
    .map((item) => item.trim())
    .filter(Boolean);
}

function startsAtFromShowtime(showtime) {
  return showtime ? showtime.replace(" ", "T") : null;
}

function attributeByClass(attributes, className) {
  return attributes.find((attribute) => attribute.css_class === className) ?? null;
}

function attributesByClass(attributes, className) {
  return attributes.filter((attribute) => attribute.css_class === className);
}

function formatSubtitle(attribute) {
  const value = attribute.description || attribute.short_name;
  return normalizeLanguage(value);
}

function formatHall(value) {
  if (!value) return "";

  const match = value.match(/^Zale\s+(.+)$/i);

  if (match) {
    return `${match[1]}. saal`;
  }

  return value;
}

function imageUrl(value, { width, height }) {
  const resolvedUrl = absoluteUrl(value);

  if (!resolvedUrl) {
    return null;
  }

  const url = new URL(resolvedUrl);
  url.searchParams.set("width", width.toString());
  url.searchParams.set("height", height.toString());

  return url.toString();
}

async function fetchJson(path, params) {
  const url = new URL(path, BASE_URL);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CinemaScheduleCollector/1.0)",
      Accept: "application/json,text/plain,*/*",
      Referer: `${BASE_URL}/kosmos`,
    },
  });

  if (!response.ok) {
    throw new Error(`Cinamon returned ${response.status} ${response.statusText}`);
  }

  return response.json();
}

function mapSession(session) {
  const attributes = session.relatedAttributes ?? [];
  const film = session.film ?? {};
  const format = attributeByClass(attributes, "movie-type")?.short_name ?? null;
  const audio = attributeByClass(attributes, "audio-language");
  const subtitles = normalizeLanguageList(
    attributesByClass(attributes, "subtitle-language").map(formatSubtitle),
  );
  const totalSeats = Number.parseInt(session.screen?.seats_totall, 10) || null;
  const availableSeats = Number.parseInt(session.seats_left, 10) || null;
  const filmSlug = film.slug || film.name_translations?.ee?.slug;
  const bookingPath = filmSlug
    ? `/kosmos/seat-plan/${filmSlug}/${session.pid}/${KOSMOS_LOCALE}`
    : `/kosmos/seat-plan/${session.pid}/${KOSMOS_LOCALE}`;

  return {
    provider: "cinamon",
    eventId: film.pid?.toString() ?? null,
    showingId: session.hash ?? session.pid?.toString() ?? null,
    title: film.name ?? "",
    originalTitle: film.original_name ?? "",
    startsAt: startsAtFromShowtime(session.showtime),
    cinema: "Cinamon Kosmos",
    city: "Tallinn",
    hall: formatHall(session.screen_name),
    ageRating: normalizeAgeRating(film.rating),
    genres: compact([film.genre?.name]),
    availableSeats,
    totalSeats,
    seatOccupancyPercent:
      Number.isFinite(availableSeats) && Number.isFinite(totalSeats) && totalSeats > 0
        ? Math.round(((totalSeats - availableSeats) / totalSeats) * 100)
        : null,
    language: normalizeLanguage(audio?.description || audio?.short_name),
    subtitles,
    format,
    eventUrl: absoluteUrl(`/kosmos/film/${filmSlug}/${KOSMOS_LOCALE}`),
    bookingUrl: absoluteUrl(bookingPath),
    posterUrl: imageUrl(film.cover ?? film.poster, { width: 350, height: 200 }),
    largePosterUrl: imageUrl(film.cover ?? film.poster, { width: 1920, height: 1080 }),
    trailerUrl: film.trailer_url ?? null,
  };
}

function todayInTallinn() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KOSMOS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function getCinamonKosmosSchedule(date = todayInTallinn()) {
  const commonParams = {
    cinema_id: KOSMOS_CINEMA_ID,
    timezone: KOSMOS_TIMEZONE,
    locale: KOSMOS_LOCALE,
  };
  const groupedSessions = await fetchJson("/api/schedule", {
    ...commonParams,
    grouped: "1",
    include: "film.genre,relatedAttributes,screen",
    date,
  });

  return Object.values(groupedSessions ?? {})
    .flat()
    .map(mapSession)
    .filter((showing) => showing.title && showing.startsAt);
}
