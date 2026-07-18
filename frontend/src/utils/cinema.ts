export const defaultCity = 'Tallinn'

export interface Showing {
  provider?: string
  eventId?: string | number | null
  showingId?: string | number | null
  title: string
  originalTitle?: string | null
  startsAt: string
  city?: string
  cinema: string
  hall?: string | null
  ageRating?: string | null
  genres?: string[]
  totalSeats?: number | null
  availableSeats?: number | null
  language?: string | null
  subtitles?: string[]
  format?: string | null
  eventUrl?: string | null
  bookingUrl?: string | null
  posterUrl?: string | null
  largePosterUrl?: string | null
  trailerUrl?: string | null
  imdbRating?: string | number | null
  imdbUrl?: string | null
}

export interface MovieGroup {
  key: string
  movie: Showing
  showings: Showing[]
  cinemas: string[]
  languages: string[]
}

export interface ImageSelection {
  src: string
  title: string
  originalTitle?: string | null
}

export interface UrlFilters {
  date: 'today' | 'tomorrow'
  viewMode: ViewMode
  search: string
  exactMovieKey: string | null
  city: string
  cinema: string
  language: string
  ageRating: string
  imdbRating: string
}

export type ViewMode = 'showings' | 'movies'

export const emptyShowings: Showing[] = []

export const colors = {
  appBg: '#f5fbf8',
  panelSoft: '#e7f6f1',
  primary: '#0f9f6e',
  primaryDark: '#087553',
  secondary: '#0d9488',
  secondaryDark: '#0f766e',
  highlightBg: '#dffcf2',
  highlightText: '#064e3b',
  warning: '#f5b301',
}

const dateFormatter = new Intl.DateTimeFormat('et-EE', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
})

const timeFormatter = new Intl.DateTimeFormat('et-EE', {
  hour: '2-digit',
  minute: '2-digit',
})

const dateTimeFormatter = new Intl.DateTimeFormat('et-EE', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

const estonianCollator = new Intl.Collator('et-EE', {
  numeric: true,
  sensitivity: 'base',
})

export function formatDate(value: string | number | Date) {
  return dateFormatter.format(new Date(value))
}

export function formatTime(value: string | number | Date) {
  return timeFormatter.format(new Date(value))
}

export function formatCacheTime(value?: string | number | Date | null) {
  if (!value) {
    return 'teadmata'
  }

  return dateTimeFormatter.format(new Date(value))
}

export function formatShowingCount(count: number) {
  return `${count} ${count === 1 ? 'seanss' : 'seanssi'}`
}

export function formatSeats(showing: Showing) {
  if (Number.isFinite(showing.totalSeats) && Number.isFinite(showing.availableSeats)) {
    return `${showing.availableSeats}/${showing.totalSeats}`
  }

  if (Number.isFinite(showing.totalSeats)) {
    return `${showing.totalSeats} kokku`
  }

  return showing.availableSeats ?? 'Täpsustamisel'
}

export function hasSeatInfo(showing: Showing) {
  return Number.isFinite(showing.totalSeats) || Number.isFinite(showing.availableSeats)
}

export function formatTitleSuffix(format?: string | null) {
  if (!format || format === '2D') {
    return ''
  }

  return ` (${format})`
}

export function formatImdbRating(value?: string | number | null) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  const rating = Number(value)

  if (!Number.isFinite(rating)) {
    return null
  }

  return rating.toFixed(1)
}

export function showingKey(showing: Showing) {
  return [
    showing.provider,
    showing.showingId,
    showing.startsAt,
    showing.cinema,
    showing.hall,
    showing.title,
  ]
    .filter(Boolean)
    .join(':')
}

function normalizedMovieTitleKey(value?: string | null) {
  return value
    ?.trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('et-EE')
}

function normalizedMovieFormatKey(value?: string | null) {
  const normalizedFormat = value?.trim().toLocaleUpperCase('et-EE')

  return !normalizedFormat || ['2D', '4K'].includes(normalizedFormat) ? null : normalizedFormat
}

export function movieKey(showing: Showing) {
  return [
    normalizedMovieTitleKey(showing.title),
    normalizedMovieFormatKey(showing.format),
  ]
    .filter(Boolean)
    .join(':')
}

export function sortedUnique(values: Array<string | null | undefined>) {
  return [...new Set(values.filter(Boolean) as string[])].sort(estonianCollator.compare)
}

export const knownCinemaLocations = [
  { city: 'Kärdla', cinema: 'Hiiumaa Kino' },
  { city: 'Jõhvi', cinema: 'Apollo Kino Jõhvi' },
  { city: 'Keila', cinema: 'Apollo Kino Keila' },
  { city: 'Kuressaare', cinema: 'Apollo Kino Saaremaa' },
  { city: 'Narva', cinema: 'Apollo Kino Astri' },
  { city: 'Pärnu', cinema: 'Apollo Kino Pärnu' },
  { city: 'Rakvere', cinema: 'Rakvere Teatrikino' },
  { city: 'Tallinn', cinema: 'Apollo Kino Kristiine' },
  { city: 'Tallinn', cinema: 'Apollo Kino Mustamäe' },
  { city: 'Tallinn', cinema: 'Apollo Kino Plaza' },
  { city: 'Tallinn', cinema: 'Apollo Kino Solaris' },
  { city: 'Tallinn', cinema: 'Apollo Kino Ülemiste' },
  { city: 'Tallinn', cinema: 'Artis' },
  { city: 'Tallinn', cinema: 'Cinamon Kosmos' },
  { city: 'Tallinn', cinema: 'Kino Sõprus' },
  { city: 'Tartu', cinema: 'Apollo Kino Eeden' },
  { city: 'Tartu', cinema: 'Apollo Kino Lõunakeskus' },
  { city: 'Tartu', cinema: 'Apollo Kino Tasku' },
  { city: 'Tartu', cinema: 'Elektriteater' },
  { city: 'Tõrva', cinema: 'Kino Koit' },
  { city: 'Viimsi', cinema: 'Viimsi Kino' },
  { city: 'Viljandi', cinema: 'Apollo Kino Viljandi' },
]

const citySlugs = new Map([
  ['koik', 'all'],
  ['johvi', 'Jõhvi'],
  ['kardla', 'Kärdla'],
  ['keila', 'Keila'],
  ['kuressaare', 'Kuressaare'],
  ['narva', 'Narva'],
  ['parnu', 'Pärnu'],
  ['rakvere', 'Rakvere'],
  ['tallinn', 'Tallinn'],
  ['tartu', 'Tartu'],
  ['torva', 'Tõrva'],
  ['viimsi', 'Viimsi'],
  ['viljandi', 'Viljandi'],
])

const cityNamesToSlugs = new Map([...citySlugs.entries()].map(([slug, city]) => [city, slug]))
const viewSlugs = new Map<string, ViewMode>([
  ['seansid', 'showings'],
  ['filmid', 'movies'],
])
const viewModesToSlugs = new Map([...viewSlugs.entries()].map(([slug, viewMode]) => [viewMode, slug]))
const allCitiesSlug = 'koik'

function pathSegments() {
  return window.location.pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
}

function pathViewMode() {
  const viewSegment = pathSegments().find((segment) =>
    viewSlugs.has(decodeURIComponent(segment).toLocaleLowerCase('et-EE')),
  )

  if (!viewSegment) {
    return null
  }

  return viewSlugs.get(decodeURIComponent(viewSegment).toLocaleLowerCase('et-EE')) ?? null
}

function cityFromPath() {
  const citySegment = pathSegments().find((segment) => {
    const normalizedSegment = decodeURIComponent(segment).toLocaleLowerCase('et-EE')

    return normalizedSegment !== 'homme' && !viewSlugs.has(normalizedSegment)
  })

  if (!citySegment) {
    return null
  }

  return citySlugs.get(decodeURIComponent(citySegment).toLocaleLowerCase('et-EE')) ?? null
}

function pathIncludesTomorrow() {
  return pathSegments().includes('homme')
}

function cityPath(city: string, selectedDate: 'today' | 'tomorrow', viewMode: ViewMode) {
  const citySlug = city === 'all' ? allCitiesSlug : cityNamesToSlugs.get(city)
  const viewSlug = viewModesToSlugs.get(viewMode)
  const segments = [viewSlug, citySlug, selectedDate === 'tomorrow' ? 'homme' : null].filter(Boolean)

  return segments.length > 0 ? `/${segments.join('/')}` : '/'
}

export function normalizeLanguageFilter(value: string) {
  return value === 'all' ? value : value.toLocaleLowerCase('et-EE')
}

export function normalizeAgeRatingFilter(value?: string | null) {
  if (!value) {
    return ''
  }

  if (value === 'all') {
    return value
  }

  const normalized = value.replace(/\s+/g, '').toLocaleUpperCase('et-EE')
  const match = normalized.match(/^(MS|K)-?(\d+)$/)

  return match ? `${match[1]}-${match[2]}` : normalized
}

export function normalizeImdbRatingFilter(value: string) {
  if (value === 'all') {
    return value
  }

  const rating = Number.parseFloat(value)

  if (!Number.isFinite(rating)) {
    return 'all'
  }

  return rating.toFixed(1).replace(/\.0$/, '')
}

export function getUrlFilters(): UrlFilters {
  const params = new URLSearchParams(window.location.search)
  const queryDate = params.get('date')
  const date = pathIncludesTomorrow() || queryDate === 'tomorrow' ? 'tomorrow' : 'today'
  const pathCity = cityFromPath()
  const queryView = params.get('vaade') ?? params.get('view')
  const viewMode = pathViewMode() ?? (queryView === 'filmid' || queryView === 'movies' ? 'movies' : 'showings')

  return {
    date,
    viewMode,
    search: params.get('otsi') ?? params.get('q') ?? '',
    exactMovieKey: params.get('film'),
    city: pathCity ?? params.get('linn') ?? defaultCity,
    cinema: params.get('cinema') ?? 'all',
    language: params.get('keel') ?? params.get('language') ?? 'all',
    ageRating: params.get('vanus') ?? params.get('rating') ?? 'all',
    imdbRating: params.get('hinne') ?? 'all',
  }
}

export function buildFilterUrl({ selectedDate, viewMode, search, exactMovieKey, city, cinema, language, ageRating, imdbRating }: {
  selectedDate: 'today' | 'tomorrow'
  viewMode: ViewMode
  search: string
  exactMovieKey?: string | null
  city: string
  cinema: string
  language: string
  ageRating: string
  imdbRating: string
}) {
  const params = new URLSearchParams()
  const trimmedSearch = search.trim()
  const path = cityPath(city, selectedDate, viewMode)

  if (trimmedSearch) {
    params.set('otsi', trimmedSearch)
  }

  if (exactMovieKey) {
    params.set('film', exactMovieKey)
  }

  if (city !== 'all' && !cityNamesToSlugs.has(city)) {
    params.set('linn', city)
  }

  if (cinema !== 'all') {
    params.set('cinema', cinema)
  }

  if (language !== 'all') {
    params.set('keel', language)
  }

  if (ageRating !== 'all') {
    params.set('vanus', ageRating)
  }

  if (imdbRating !== 'all') {
    params.set('hinne', imdbRating)
  }

  const query = params.toString()
  return `${path}${query ? `?${query}` : ''}${window.location.hash}`
}

export function inlineFilterStyles(color = 'inherit') {
  return {
    bg: 'transparent',
    border: 0,
    color,
    cursor: 'pointer',
    display: 'inline',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    lineHeight: 'inherit',
    m: 0,
    p: 0,
    textAlign: 'left',
    _hover: { color: colors.primaryDark, textDecoration: 'underline' },
    _focusVisible: { outline: '2px solid', outlineColor: colors.secondary, outlineOffset: '2px' },
  }
}

export const metadataFilterStyles = inlineFilterStyles(colors.secondary)
