export type SelectedDate = "today" | "tomorrow";
export type ViewMode = "showings" | "movies";

export const defaultCity = "Tallinn";
export const siteOrigin = "https://amiskinoson.ee";
export const siteName = "A mis kinos on?";
export const ogImageUrl = `${siteOrigin}/og-image.png`;
export const defaultDescription =
  "A mis kinos on? koondab Eesti kinode tänased ja homsed seansid ühte mugavasse otsitavasse vaatesse.";

export const knownCinemaLocations = [
  { city: "Haapsalu", cinema: "Haapsalu Kultuurikeskus" },
  { city: "Kärdla", cinema: "Hiiumaa Kino" },
  { city: "Jõhvi", cinema: "Apollo Kino Jõhvi" },
  { city: "Keila", cinema: "Apollo Kino Keila" },
  { city: "Kuressaare", cinema: "Apollo Kino Saaremaa" },
  { city: "Kuressaare", cinema: "Thule Kino" },
  { city: "Narva", cinema: "Apollo Kino Astri" },
  { city: "Pärnu", cinema: "Apollo Kino Pärnu" },
  { city: "Rakvere", cinema: "Rakvere Teatrikino" },
  { city: "Tallinn", cinema: "Apollo Kino Kristiine" },
  { city: "Tallinn", cinema: "Apollo Kino Mustamäe" },
  { city: "Tallinn", cinema: "Apollo Kino Plaza" },
  { city: "Tallinn", cinema: "Apollo Kino Solaris" },
  { city: "Tallinn", cinema: "Apollo Kino Ülemiste" },
  { city: "Tallinn", cinema: "Artis" },
  { city: "Tallinn", cinema: "Cinamon Kosmos" },
  { city: "Tallinn", cinema: "Kino Sõprus" },
  { city: "Tartu", cinema: "Apollo Kino Eeden" },
  { city: "Tartu", cinema: "Apollo Kino Lõunakeskus" },
  { city: "Tartu", cinema: "Apollo Kino Tasku" },
  { city: "Tartu", cinema: "Elektriteater" },
  { city: "Tõrva", cinema: "Kino Koit" },
  { city: "Viimsi", cinema: "Viimsi Kino" },
  { city: "Viljandi", cinema: "Apollo Kino Viljandi" },
  { city: "Võru", cinema: "Kino Kannel" },
];

export const citySlugs = new Map([
  ["koik", "all"],
  ["haapsalu", "Haapsalu"],
  ["johvi", "Jõhvi"],
  ["kardla", "Kärdla"],
  ["keila", "Keila"],
  ["kuressaare", "Kuressaare"],
  ["narva", "Narva"],
  ["parnu", "Pärnu"],
  ["rakvere", "Rakvere"],
  ["tallinn", "Tallinn"],
  ["tartu", "Tartu"],
  ["torva", "Tõrva"],
  ["viimsi", "Viimsi"],
  ["viljandi", "Viljandi"],
  ["voru", "Võru"],
]);

export const viewSlugs = new Map<string, ViewMode>([
  ["seansid", "showings"],
  ["filmid", "movies"],
]);

export const cityNamesToSlugs = new Map([...citySlugs.entries()].map(([slug, city]) => [city, slug]));
export const viewModesToSlugs = new Map([...viewSlugs.entries()].map(([slug, viewMode]) => [viewMode, slug]));

export function slugifyPathPart(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLocaleLowerCase("et-EE");
}

export const cinemaSlugs = new Map(knownCinemaLocations.map((location) => [slugifyPathPart(location.cinema), location.cinema]));
export const cinemaNamesToSlugs = new Map([...cinemaSlugs.entries()].map(([slug, cinema]) => [cinema, slug]));

export function normalizePathSegment(segment: string) {
  return decodeURIComponent(segment).toLocaleLowerCase("et-EE");
}

export function cityFromPathSegments(segments: string[]) {
  const citySegment = segments.find((segment) => citySlugs.has(normalizePathSegment(segment)));

  return citySegment ? citySlugs.get(normalizePathSegment(citySegment)) ?? null : null;
}

export function cinemaFromPathSegments(segments: string[]) {
  const cinemaSegment = segments.find((segment) => cinemaSlugs.has(normalizePathSegment(segment)));

  return cinemaSegment ? cinemaSlugs.get(normalizePathSegment(cinemaSegment)) ?? null : null;
}

export function viewModeFromPathSegments(segments: string[]) {
  const viewSegment = segments.find((segment) => viewSlugs.has(normalizePathSegment(segment)));

  return viewSegment ? viewSlugs.get(normalizePathSegment(viewSegment)) ?? null : null;
}

export function pathIncludesTomorrow(segments: string[]) {
  return segments.map(normalizePathSegment).includes("homme");
}

export function cityPath(city: string, selectedDate: SelectedDate, viewMode: ViewMode, cinema = "all") {
  const citySlug = city === "all" ? "koik" : cityNamesToSlugs.get(city);
  const cinemaSlug = cinema === "all" ? null : cinemaNamesToSlugs.get(cinema);
  const viewSlug = viewModesToSlugs.get(viewMode);
  const segments = [viewSlug, citySlug, cinemaSlug, selectedDate === "tomorrow" ? "homme" : null].filter(Boolean);

  return segments.length > 0 ? `/${segments.join("/")}` : "/";
}

export function uniqueCities() {
  return ["all", ...new Set(knownCinemaLocations.map((location) => location.city))].sort((left, right) =>
    left === "all" ? -1 : right === "all" ? 1 : left.localeCompare(right, "et-EE"),
  );
}

const cityGenitives = new Map([
  ["Haapsalu", "Haapsalu"],
  ["Jõhvi", "Jõhvi"],
  ["Kärdla", "Kärdla"],
  ["Keila", "Keila"],
  ["Kuressaare", "Kuressaare"],
  ["Narva", "Narva"],
  ["Pärnu", "Pärnu"],
  ["Rakvere", "Rakvere"],
  ["Tallinn", "Tallinna"],
  ["Tartu", "Tartu"],
  ["Tõrva", "Tõrva"],
  ["Viimsi", "Viimsi"],
  ["Viljandi", "Viljandi"],
  ["Võru", "Võru"],
]);

const cityInessives = new Map([
  ["Haapsalu", "Haapsalus"],
  ["Jõhvi", "Jõhvis"],
  ["Kärdla", "Kärdlas"],
  ["Keila", "Keilas"],
  ["Kuressaare", "Kuressaares"],
  ["Narva", "Narvas"],
  ["Pärnu", "Pärnus"],
  ["Rakvere", "Rakveres"],
  ["Tallinn", "Tallinnas"],
  ["Tartu", "Tartus"],
  ["Tõrva", "Tõrvas"],
  ["Viimsi", "Viimsis"],
  ["Viljandi", "Viljandis"],
  ["Võru", "Võrus"],
]);

function cityGenitive(city: string) {
  return cityGenitives.get(city) ?? city;
}

function cityInessive(city: string) {
  return cityInessives.get(city) ?? city;
}

function showingsTitlePrefix(city: string | null, cinema: string | null, dateLabel: string) {
  const capitalizedDateLabel = `${dateLabel[0].toLocaleUpperCase("et-EE")}${dateLabel.slice(1)}`;

  if (cinema && cinema !== "all") {
    return `${cinema} kinokava ${dateLabel === "homne" ? "homme" : "täna"}`;
  }

  if (!city || city === "all") {
    return `${capitalizedDateLabel} kinokava Eestis`;
  }

  return `${cityGenitive(city)} kinokava ${dateLabel === "homne" ? "homme" : "täna"}`;
}

function moviesTitlePrefix(city: string | null, cinema: string | null) {
  if (cinema && cinema !== "all") {
    return `Filmid ${cinema}`;
  }

  if (!city || city === "all") {
    return "Filmid Eestis";
  }

  return `Filmid ${cityInessive(city)}`;
}

function showingsDescriptionLead(city: string | null, cinema: string | null, pluralDateLabel: string) {
  if (cinema && cinema !== "all") {
    return `${cinema} ${pluralDateLabel} kinoseansid`;
  }

  if (!city || city === "all") {
    return `Eesti kinode ${pluralDateLabel} kinoseansid`;
  }

  return `${cityGenitive(city)} ${pluralDateLabel} kinoseansid`;
}

export function buildSeoMeta({
  city,
  cinema,
  filteredShowingCount,
  movieCount,
  search = "",
  selectedDate,
  viewMode,
}: {
  city: string | null;
  cinema: string | null;
  filteredShowingCount?: number;
  movieCount?: number;
  search?: string;
  selectedDate: SelectedDate;
  viewMode: ViewMode;
}) {
  const trimmedSearch = search.trim();
  const dateLabel = selectedDate === "tomorrow" ? "homne" : "tänane";
  const pluralDateLabel = selectedDate === "tomorrow" ? "homsed" : "tänased";
  const countLabel =
    filteredShowingCount === undefined
      ? null
      : viewMode === "movies"
        ? `${movieCount ?? 0} filmi ja ${filteredShowingCount} seanssi`
        : `${filteredShowingCount} seanssi`;
  const titlePrefix = viewMode === "movies" ? moviesTitlePrefix(city, cinema) : showingsTitlePrefix(city, cinema, dateLabel);
  const descriptionLead = showingsDescriptionLead(city, cinema, pluralDateLabel);
  const title = `${titlePrefix}${trimmedSearch ? ` - ${trimmedSearch}` : ""} | ${siteName}`;
  const description = trimmedSearch
    ? countLabel
      ? `Otsingu "${trimmedSearch}" tulemused: ${countLabel}. Filtreeri Eesti kinode ${pluralDateLabel === "tänased" ? "tänaseid" : "homseid"} seansse linna, kino, keele, vanusepiirangu ja IMDb hinnangu järgi.`
      : `Otsingu "${trimmedSearch}" tulemused Eesti kinode ${pluralDateLabel === "tänased" ? "tänaste" : "homsete"} seansside hulgas. Filtreeri linna, kino, keele, vanusepiirangu ja IMDb hinnangu järgi.`
    : countLabel
      ? `${descriptionLead}: ${countLabel}. Vaata filme, algusaegu, keelt ja subtiitreid ning ava piletilingid.`
      : `${descriptionLead}. Vaata filme, algusaegu, keelt ja subtiitreid ning ava piletilingid.`;

  return {
    heading: titlePrefix,
    description: description || defaultDescription,
    imageUrl: ogImageUrl,
    title,
  };
}

const noisyQueryParams = new Set([
  "otsi",
  "q",
  "film",
  "keel",
  "language",
  "vanus",
  "rating",
  "hinne",
  "cinema",
  "linn",
  "vaade",
  "view",
  "date",
])

export function shouldNoindexQuery(searchParams: URLSearchParams) {
  return [...searchParams.keys()].some((key) => noisyQueryParams.has(key))
}
