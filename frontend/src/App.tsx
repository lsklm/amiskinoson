// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Badge,
  Box,
  Button,
  CloseButton,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPositioner,
  DialogRoot,
  DialogTitle,
  Grid,
  Heading,
  IconButton,
  Image,
  Link,
  Portal,
  Skeleton,
  SkeletonText,
  Text,
} from '@chakra-ui/react'
import { getMovieDescription, getScrapeFailures, getScrapeProgress, getShowings } from './api/cinemaApi'
import { FilterControls } from './components/FilterControls'
import { ImageLightbox } from './components/ImageLightbox'
import { MovieGroupCard } from './components/MovieGroupCard'
import { ShowingCard } from './components/ShowingCard'
import {
  buildFilterUrl,
  cityPath,
  defaultCity,
  emptyShowings,
  formatCacheTime,
  formatShowingCount,
  getUrlFilters,
  isDefaultUrl,
  knownCinemaLocations,
  movieKey,
  normalizeAgeRatingFilter,
  normalizeImdbRatingFilter,
  normalizeLanguageFilter,
  officialCinemaDetails,
  officialCinemaDetailsForSource,
  showingKey,
  sortedUnique,
} from './utils/cinema'
import { applyPageSeo, buildPageSeo } from './utils/seo'

function matchesSelectedCity(showingCity, selectedCity) {
  if (selectedCity === 'all') {
    return true
  }

  if (selectedCity === defaultCity) {
    return showingCity === defaultCity || showingCity === 'Viimsi'
  }

  return showingCity === selectedCity
}

const apolloCinemaNames = knownCinemaLocations
  .map((location) => location.cinema)
  .filter((cinema) => cinema.startsWith('Apollo Kino '))
const descriptionLookupVersion = 2
const backgroundRefreshDelayMs = 15000
const initialDesktopVisibleCount = 24
const initialMobileVisibleCount = 8
const progressPollingDelayMs = 5000
const visibleCountIncrement = 48
const locationCitySessionKey = 'amiskinoson:location-city-attempted:v1'
const analyticsConsentStorageKey = 'amiskinoson:analytics-consent:v1'
const googleAnalyticsId = 'G-ZT4ZCGFFG3'
const cityCoordinates = [
  { city: 'Haapsalu', latitude: 58.9431, longitude: 23.5414 },
  { city: 'Jõhvi', latitude: 59.3592, longitude: 27.4211 },
  { city: 'Kärdla', latitude: 58.9978, longitude: 22.7492 },
  { city: 'Keila', latitude: 59.3036, longitude: 24.4131 },
  { city: 'Kuressaare', latitude: 58.2533, longitude: 22.4861 },
  { city: 'Narva', latitude: 59.3797, longitude: 28.1791 },
  { city: 'Pärnu', latitude: 58.3859, longitude: 24.4971 },
  { city: 'Rakvere', latitude: 59.3464, longitude: 26.3558 },
  { city: 'Tallinn', latitude: 59.437, longitude: 24.7536 },
  { city: 'Tartu', latitude: 58.378, longitude: 26.729 },
  { city: 'Tõrva', latitude: 58.0028, longitude: 25.935 },
  { city: 'Viimsi', latitude: 59.505, longitude: 24.8481 },
  { city: 'Viljandi', latitude: 58.3639, longitude: 25.59 },
  { city: 'Võru', latitude: 57.8422, longitude: 27.0194 },
]

function sourceCountKey(sourceName, cinemaName = null) {
  return cinemaName ? `${sourceName}:${cinemaName}` : sourceName
}

function distanceInKm(left, right) {
  const earthRadiusKm = 6371
  const toRadians = (degrees) => (degrees * Math.PI) / 180
  const latitudeDelta = toRadians(right.latitude - left.latitude)
  const longitudeDelta = toRadians(right.longitude - left.longitude)
  const leftLatitude = toRadians(left.latitude)
  const rightLatitude = toRadians(right.latitude)
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(leftLatitude) * Math.cos(rightLatitude) * Math.sin(longitudeDelta / 2) ** 2

  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function nearestKnownCity(position, availableCities = cityCoordinates.map(({ city }) => city)) {
  const availableCitySet = new Set(availableCities)
  const userLocation = {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  }

  return cityCoordinates
    .filter(({ city }) => availableCitySet.has(city))
    .map((candidate) => ({
      city: candidate.city,
      distance: distanceInKm(userLocation, candidate),
    }))
    .sort((left, right) => left.distance - right.distance)[0]?.city
}

function setLocationDebug(value) {
  const previous = window.__amiskinosonLocationDebug
  const history = [...(previous?.history ?? []), previous]
    .filter(Boolean)
    .slice(-5)

  window.__amiskinosonLocationDebug = {
    at: new Date().toISOString(),
    history,
    ...value,
  }
}

function readAnalyticsConsent() {
  try {
    const storedConsent = localStorage.getItem(analyticsConsentStorageKey)

    return storedConsent === 'accepted' || storedConsent === 'declined' ? storedConsent : null
  } catch {
    return null
  }
}

function saveAnalyticsConsent(value) {
  try {
    localStorage.setItem(analyticsConsentStorageKey, value)
  } catch {
    // Consent still applies for this page view if localStorage is unavailable.
  }
}

function updateGoogleAnalyticsConsent(value) {
  const gtag = window.gtag

  if (typeof gtag !== 'function') {
    return
  }

  if (value === 'accepted') {
    gtag('consent', 'update', {
      analytics_storage: 'granted',
    })
    gtag('config', googleAnalyticsId)
    return
  }

  gtag('consent', 'update', {
    analytics_storage: 'denied',
  })
}

function AnalyticsConsentBanner() {
  const [consent, setConsent] = useState(() => readAnalyticsConsent())

  useEffect(() => {
    if (consent) {
      updateGoogleAnalyticsConsent(consent)
    }
  }, [consent])

  function chooseConsent(value) {
    saveAnalyticsConsent(value)
    setConsent(value)
  }

  if (consent) {
    return null
  }

  return (
    <Box
      bg="white"
      borderColor="gray.200"
      borderRadius={{ base: '0', md: '12px' }}
      borderWidth="1px"
      bottom={{ base: 0, md: 4 }}
      boxShadow="0 18px 50px rgba(15, 23, 42, 0.18)"
      left={{ base: 0, md: 4 }}
      maxW={{ base: 'none', md: '560px' }}
      p={{ base: 4, md: 5 }}
      position="fixed"
      right={{ base: 0, md: 'auto' }}
      zIndex="2100"
    >
      <Text color="gray.900" fontSize="md" fontWeight="900">
        Küpsiste nõusolek
      </Text>
      <Text color="gray.700" fontSize="sm" lineHeight="1.55" mt="2">
        Kasutame Google Analyticsit, et mõista lehe kasutust ja parandada kinokava kogemust.
        Analytics käivitub ainult sinu nõusolekul.
      </Text>
      <Box display="flex" flexDirection={{ base: 'column', sm: 'row' }} gap="2.5" justifyContent="flex-end" mt="4">
        <Button
          bg="white"
          borderColor="gray.300"
          borderRadius="12px"
          borderWidth="1px"
          color="gray.800"
          fontWeight="800"
          onClick={() => chooseConsent('declined')}
          variant="ghost"
          _hover={{ bg: '#f5fbf8' }}
        >
          Keeldun
        </Button>
        <Button
          bg="#087553"
          borderColor="#087553"
          borderRadius="12px"
          borderWidth="1px"
          color="white"
          fontWeight="800"
          onClick={() => chooseConsent('accepted')}
          variant="ghost"
          _hover={{ bg: '#064e3b' }}
        >
          Nõustun
        </Button>
      </Box>
    </Box>
  )
}

function InfoIcon() {
  return (
    <Box
      aria-hidden="true"
      as="svg"
      boxSize="5"
      color="currentColor"
      fill="none"
      viewBox="0 0 20 20"
    >
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="2" />
      <path d="M10 9v5" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
      <circle cx="10" cy="6" fill="currentColor" r="1" />
    </Box>
  )
}

function sourceStatusLabel(status) {
  if (status === 'error') {
    return 'viga'
  }

  if (status === 'stale') {
    return 'vana'
  }

  return 'ok'
}

function sourceStatusColor(status) {
  if (status === 'error') {
    return 'red'
  }

  if (status === 'stale') {
    return 'orange'
  }

  return 'green'
}

function formatMovieCount(count) {
  return `${count} ${count === 1 ? 'film' : 'filmi'}`
}

function scrapeSourceLabel(sourceName) {
  if (sourceName === 'apollo') {
    return 'Apollo kinod'
  }

  return officialCinemaDetailsForSource(sourceName).officialName
}

function ScrapeProgressBar({ progress }) {
  if (!progress?.active || !progress.total) {
    return null
  }

  const percent = Math.max(4, Math.min(100, Math.round((progress.completed / progress.total) * 100)))
  const currentSources = progress.currentSources ?? []
  const primarySource = currentSources[0]
    ? scrapeSourceLabel(currentSources[0])
    : progress.completed >= progress.total
      ? 'filmiandmeid'
      : 'kinosid'
  const extraCount = Math.max(0, currentSources.length - 1)

  return (
    <Box
      bg="rgba(245, 251, 248, 0.96)"
      borderBottomColor="gray.200"
      borderBottomWidth="1px"
      left="0"
      position="fixed"
      right="0"
      top="0"
      zIndex="2000"
    >
      <Box bg="#d7eee7" h="3px" overflow="hidden">
        <Box
          bg="#0d9488"
          h="100%"
          transition="width 180ms ease"
          w={`${percent}%`}
        />
      </Box>
      <Box
        alignItems="center"
        color="#064e3b"
        display="flex"
        fontSize="xs"
        fontWeight="700"
        gap="2"
        justifyContent="center"
        minH="26px"
        px="3"
      >
        <Box as="span">Uuendan kinokava</Box>
        <Box as="span" color="gray.600">
          {progress.completed}/{progress.total}
        </Box>
        <Box as="span" color="gray.700">
          {primarySource}{extraCount ? ` +${extraCount}` : ''}
        </Box>
      </Box>
    </Box>
  )
}

function initialVisibleCount() {
  if (typeof window === 'undefined') {
    return initialMobileVisibleCount
  }

  return window.matchMedia('(min-width: 55em)').matches
    ? initialDesktopVisibleCount
    : initialMobileVisibleCount
}

function LoadingCardSkeleton() {
  return (
    <Grid
      alignItems="center"
      bg="white"
      borderColor="gray.300"
      borderRadius="lg"
      borderWidth="1px"
      columnGap={{ base: 4, lg: 3 }}
      overflow="hidden"
      templateColumns={{
        base: '118px minmax(0, 1fr) minmax(0, 1fr)',
        md: 'minmax(300px, 36vw) minmax(0, 1fr) auto',
        lg: '180px 8px 72px minmax(220px, 1fr) 340px 210px 14px',
      }}
      templateRows={{ base: 'auto auto auto', md: 'auto auto', lg: 'auto' }}
    >
      <Skeleton
        alignSelf="stretch"
        aspectRatio="16 / 9"
        gridColumn={{ base: '1', md: '1', lg: 'auto' }}
        gridRow={{ base: '2 / 4', md: '1 / 3', lg: 'auto' }}
        h={{ base: '100%', md: '100%', lg: 'auto' }}
        minH={{ lg: '90px' }}
        w="100%"
      />
      <Box
        gridColumn={{ base: '1', md: '2', lg: '3' }}
        gridRow={{ base: '1', md: '1', lg: 'auto' }}
        pb={{ base: 3, md: 3, lg: 2.5 }}
        pl={{ base: 0, md: 8, lg: 0 }}
        pr={{ base: 0, md: 8, lg: 6 }}
        pt={{ base: 4, md: 8, lg: 2.5 }}
      >
        <Skeleton h="26px" mx={{ base: 'auto', md: 0 }} w="58px" />
        <Skeleton h="15px" mt="1" mx={{ base: 'auto', md: 0 }} w="64px" />
      </Box>
      <Box
        gridColumn={{ base: '2 / -1', md: '2', lg: '4' }}
        gridRow={{ base: '1', md: '1', lg: 'auto' }}
        minW="0"
        pb={{ base: 3, md: 3, lg: 2.5 }}
        pl={{ base: 0, md: '132px', lg: 0 }}
        pr={{ base: 4, md: 8, lg: 0 }}
        pt={{ base: 4, md: 8, lg: 2.5 }}
      >
        <Skeleton h="22px" w="80%" />
        <Skeleton h="16px" mt="2" w="48%" />
      </Box>
      <Grid
        gap={{ base: 4, md: 6, lg: 7 }}
        gridColumn={{ base: '2 / -1', md: '2', lg: '5' }}
        gridRow={{ base: '2', md: '2', lg: 'auto' }}
        pb={{ base: 2, md: 8, lg: 2.5 }}
        pl={{ base: 0, md: 8, lg: 0 }}
        pr={{ base: 4, md: 8, lg: 0 }}
        pt={{ base: 2, md: 3, lg: 2.5 }}
        templateColumns={{ base: '1fr 1fr', md: 'minmax(170px, 1.2fr) minmax(0, 1fr)' }}
      >
        <SkeletonText noOfLines={2} gap="2" />
        <SkeletonText noOfLines={2} gap="2" />
      </Grid>
      <Box
        display={{ base: 'grid', md: 'grid', lg: 'flex' }}
        gap={{ base: 5, md: 4, lg: 5 }}
        gridColumn={{ base: '2 / -1', md: '3', lg: '6' }}
        gridRow={{ base: '3', md: '1 / 3', lg: 'auto' }}
        justifyContent={{ base: 'stretch', lg: 'flex-end' }}
        pb={{ base: 4, md: 8, lg: 2.5 }}
        pl={{ base: 0, md: 8, lg: 0 }}
        pr={{ base: 4, md: 8, lg: 0 }}
        pt={{ base: 4, md: 8, lg: 2.5 }}
        templateColumns={{ base: '1fr 1fr', md: 'auto', lg: 'none' }}
      >
        <Skeleton borderRadius="full" h="24px" w="44px" />
        <Skeleton borderRadius="12px" h="38px" justifySelf="end" w="92px" />
      </Box>
    </Grid>
  )
}

function LoadingScheduleSkeleton() {
  return (
    <Box aria-label="Seansse laaditakse" as="section" display="flex" flexDirection="column" gap="2.5" minH="70vh">
      <Box alignItems="center" display="flex" justifyContent="space-between" mb="1">
        <Skeleton h="20px" w="120px" />
        <Skeleton h="20px" w="150px" />
      </Box>
      {Array.from({ length: 5 }, (_, index) => (
        <LoadingCardSkeleton key={index} />
      ))}
    </Box>
  )
}

function App() {
  const [selectedDate, setSelectedDate] = useState(() => getUrlFilters().date)
  const [search, setSearch] = useState(() => getUrlFilters().search)
  const [exactMovieKey, setExactMovieKey] = useState(() => getUrlFilters().exactMovieKey)
  const [city, setCity] = useState(() => getUrlFilters().city)
  const [cinema, setCinema] = useState(() => getUrlFilters().cinema)
  const [language, setLanguage] = useState(() => normalizeLanguageFilter(getUrlFilters().language))
  const [ageRating, setAgeRating] = useState(() => normalizeAgeRatingFilter(getUrlFilters().ageRating))
  const [imdbRating, setImdbRating] = useState(() => normalizeImdbRatingFilter(getUrlFilters().imdbRating))
  const [viewMode, setViewMode] = useState(() => getUrlFilters().viewMode)
  const [expandedMovieKeys, setExpandedMovieKeys] = useState(() => new Set())
  const [selectedImage, setSelectedImage] = useState(null)
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false)
  const [isAboutOpen, setIsAboutOpen] = useState(false)
  const [data, setData] = useState(null)
  const [scrapeFailures, setScrapeFailures] = useState([])
  const [scrapeProgress, setScrapeProgress] = useState(undefined)
  const [loadError, setLoadError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isFetching, setIsFetching] = useState(false)
  const [movieDescriptions, setMovieDescriptions] = useState(() => new Map())
  const [loadingDescriptionKey, setLoadingDescriptionKey] = useState(null)
  const [visibleMovieCount, setVisibleMovieCount] = useState(() => initialVisibleCount())
  const [visibleShowingCount, setVisibleShowingCount] = useState(() => initialVisibleCount())
  const searchInputRef = useRef(null)
  const backgroundRefreshTimeoutRef = useRef(null)
  const didSyncInitialUrlRef = useRef(false)
  const shouldUseLocationCityRef = useRef(isDefaultUrl())
  const locationRequestPendingRef = useRef(false)
  const requestIdRef = useRef(0)

  const loadShowings = useCallback(async (date, options = {}) => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setIsFetching(true)
    setLoadError(null)

    if (options.replaceImmediately) {
      setIsLoading(true)
    }

    try {
      const freshData = await getShowings({ date, refresh: options.refresh })

      if (requestIdRef.current === requestId) {
        setData(freshData)
        setScrapeFailures(freshData.failureLog ?? [])
        setScrapeProgress(freshData.scrapeProgress ?? null)

        if (options.backgroundAfterHit && freshData.cache === 'hit' && !freshData.refreshing) {
          window.clearTimeout(backgroundRefreshTimeoutRef.current)
          backgroundRefreshTimeoutRef.current = window.setTimeout(() => {
            getShowings({ date, refresh: true })
              .then((refreshData) => {
                if (requestIdRef.current === requestId) {
                  setData(refreshData)
                  setScrapeFailures(refreshData.failureLog ?? [])
                  setScrapeProgress(refreshData.scrapeProgress ?? null)
                }
              })
              .catch(() => {})
          }, backgroundRefreshDelayMs)
        }
      }
    } catch (error) {
      if (requestIdRef.current === requestId) {
        setLoadError(error)
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setIsFetching(false)
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    queueMicrotask(() => {
      loadShowings(selectedDate, { backgroundAfterHit: true, replaceImmediately: true })
    })

    return () => {
      window.clearTimeout(backgroundRefreshTimeoutRef.current)
    }
  }, [loadShowings, selectedDate])

  useEffect(() => {
    if (!data?.refreshing) {
      return undefined
    }

    const timeoutId = window.setTimeout(() => {
      loadShowings(selectedDate)
    }, 1500)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [data?.cacheUpdatedAt, data?.refreshing, loadShowings, selectedDate])

  useEffect(() => {
    if (!isFetching && !data?.refreshing) {
      setScrapeProgress(null)
      return undefined
    }

    let isCancelled = false

    async function loadProgress() {
      try {
        const progressData = await getScrapeProgress({ date: selectedDate })

        if (!isCancelled) {
          setScrapeProgress(progressData.scrapeProgress ?? null)
        }
      } catch {
        if (!isCancelled) {
          setScrapeProgress(null)
        }
      }
    }

    let intervalId = null
    const timeoutId = window.setTimeout(
      () => {
        loadProgress()
        intervalId = window.setInterval(loadProgress, 1000)
      },
      data?.refreshing ? 0 : progressPollingDelayMs,
    )

    return () => {
      isCancelled = true
      window.clearTimeout(timeoutId)

      if (intervalId) {
        window.clearInterval(intervalId)
      }
    }
  }, [data?.refreshing, isFetching, selectedDate])

  useEffect(() => {
    if (window.matchMedia('(min-width: 55em)').matches) {
      searchInputRef.current?.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const skipReasons = [
      !shouldUseLocationCityRef.current ? 'not-default-url' : null,
      !navigator.geolocation ? 'geolocation-unavailable' : null,
      sessionStorage.getItem(locationCitySessionKey) ? 'already-attempted-this-session' : null,
      locationRequestPendingRef.current ? 'request-pending' : null,
      city !== defaultCity ? 'city-already-selected' : null,
      cinema !== 'all' ? 'cinema-selected' : null,
      search.trim() ? 'search-active' : null,
      exactMovieKey ? 'exact-movie-active' : null,
      selectedDate !== 'today' ? 'not-today' : null,
      viewMode !== 'showings' ? 'not-showings-view' : null,
    ].filter(Boolean)

    if (skipReasons.length > 0) {
      if (
        !(
          skipReasons.length === 1 &&
          ['already-attempted-this-session', 'request-pending'].includes(skipReasons[0]) &&
          window.__amiskinosonLocationDebug?.status !== 'skipped'
        )
      ) {
        setLocationDebug({
          status: 'skipped',
          reasons: skipReasons,
          city,
          path: window.location.pathname,
          search: window.location.search,
        })
      }
      return undefined
    }

    locationRequestPendingRef.current = true
    setLocationDebug({
      status: 'requesting',
      city,
      path: window.location.pathname,
      search: window.location.search,
    })

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nearestCity = nearestKnownCity(position)

        locationRequestPendingRef.current = false
        sessionStorage.setItem(locationCitySessionKey, '1')
        setLocationDebug({
          status: 'resolved',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          nearestCity,
          previousCity: city,
        })

        if (nearestCity && nearestCity !== city) {
          setCity(nearestCity)
          setCinema('all')
        }
      },
      (error) => {
        locationRequestPendingRef.current = false
        sessionStorage.setItem(locationCitySessionKey, '1')
        setLocationDebug({
          status: 'error',
          code: error.code,
          message: error.message,
          city,
          path: window.location.pathname,
          search: window.location.search,
        })
      },
      {
        enableHighAccuracy: false,
        maximumAge: 0,
        timeout: 5000,
      },
    )
  }, [cinema, city, exactMovieKey, search, selectedDate, viewMode])

  useEffect(() => {
    const nextUrl = buildFilterUrl({
      selectedDate,
      viewMode,
      search,
      exactMovieKey,
      city,
      cinema,
      language,
      ageRating,
      imdbRating,
    })
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

    if (nextUrl !== currentUrl) {
      if (didSyncInitialUrlRef.current) {
        window.history.pushState(null, '', nextUrl)
      } else {
        window.history.replaceState(null, '', nextUrl)
      }
    }

    didSyncInitialUrlRef.current = true
  }, [ageRating, cinema, city, exactMovieKey, imdbRating, language, search, selectedDate, viewMode])

  useEffect(() => {
    function handlePopState() {
      const filters = getUrlFilters()

      setSelectedDate(filters.date)
      setSearch(filters.search)
      setExactMovieKey(filters.exactMovieKey)
      setCity(filters.city)
      setCinema(filters.cinema)
      setLanguage(normalizeLanguageFilter(filters.language))
      setAgeRating(normalizeAgeRatingFilter(filters.ageRating))
      setImdbRating(normalizeImdbRatingFilter(filters.imdbRating))
      setViewMode(filters.viewMode)
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const showings = data?.showings ?? emptyShowings
  const visibleSourceCounts = useMemo(() => {
    const counts = new Map()

    showings.forEach((showing) => {
      if (showing.provider) {
        counts.set(sourceCountKey(showing.provider), (counts.get(sourceCountKey(showing.provider)) ?? 0) + 1)

        if (showing.provider === 'apollo' && showing.cinema) {
          const key = sourceCountKey(showing.provider, showing.cinema)

          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
    })

    return counts
  }, [showings])
  const ageRatingByMovieKey = useMemo(() => {
    const ratings = new Map()

    showings.forEach((showing) => {
      const normalizedRating = normalizeAgeRatingFilter(showing.ageRating)

      if (!normalizedRating || normalizedRating === 'all') {
        return
      }

      const key = movieKey(showing)
      const existing = ratings.get(key)

      if (!existing || showing.provider === 'apollo') {
        ratings.set(key, normalizedRating)
      }
    })

    return ratings
  }, [showings])
  const showingsWithFallbackAgeRatings = useMemo(
    () =>
      showings.map((showing) => {
        if (showing.ageRating) {
          return showing
        }

        const fallbackAgeRating = ageRatingByMovieKey.get(movieKey(showing))

        return fallbackAgeRating ? { ...showing, ageRating: fallbackAgeRating } : showing
      }),
    [ageRatingByMovieKey, showings],
  )
  const cities = useMemo(
    () => sortedUnique([
      ...knownCinemaLocations.map((location) => location.city),
      ...showings.map((showing) => showing.city),
    ]),
    [showings],
  )
  const cinemas = useMemo(
    () =>
      sortedUnique([
        ...knownCinemaLocations
          .filter((location) => matchesSelectedCity(location.city, city))
          .map((location) => location.cinema),
        ...showings
          .filter((showing) => matchesSelectedCity(showing.city, city))
          .map((showing) => showing.cinema),
      ]),
    [city, showings],
  )
  const languages = useMemo(
    () => sortedUnique(showings.map((showing) => showing.language)),
    [showings],
  )
  const ageRatings = useMemo(
    () => sortedUnique(showingsWithFallbackAgeRatings.map((showing) => showing.ageRating)),
    [showingsWithFallbackAgeRatings],
  )

  useEffect(() => {
    if (cinema !== 'all' && cinemas.length > 0 && !cinemas.includes(cinema)) {
      setCinema('all')
    }
  }, [cinema, cinemas])

  const hasActiveFilters =
    selectedDate !== 'today' ||
    search.trim() ||
    city !== defaultCity ||
    cinema !== 'all' ||
    language !== 'all' ||
    ageRating !== 'all' ||
    imdbRating !== 'all'
  function clearFilters() {
    setSelectedDate('today')
    setSearch('')
    setExactMovieKey(null)
    setCity(defaultCity)
    setCinema('all')
    setLanguage('all')
    setAgeRating('all')
    setImdbRating('all')
  }

  const filteredShowings = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const minimumImdbRating = Number.parseFloat(imdbRating)

    return showingsWithFallbackAgeRatings.filter((showing) => {
      const matchesCity = matchesSelectedCity(showing.city, city)
      const matchesCinema = cinema === 'all' || showing.cinema === cinema
      const matchesLanguage =
        language === 'all' || showing.language?.toLocaleLowerCase('et-EE') === language
      const matchesAgeRating =
        ageRating === 'all' || normalizeAgeRatingFilter(showing.ageRating) === ageRating
      const showingImdbRating = Number.parseFloat(showing.imdbRating)
      const matchesImdbRating =
        imdbRating === 'all' ||
        (Number.isFinite(showingImdbRating) && showingImdbRating >= minimumImdbRating)
      const matchesSearch =
        exactMovieKey
          ? movieKey(showing) === exactMovieKey
          : !normalizedSearch ||
            showing.title.toLowerCase().includes(normalizedSearch) ||
            showing.originalTitle?.toLowerCase().includes(normalizedSearch)

      return (
        matchesCity &&
        matchesCinema &&
        matchesLanguage &&
        matchesAgeRating &&
        matchesImdbRating &&
        matchesSearch
      )
    })
  }, [ageRating, cinema, city, exactMovieKey, imdbRating, language, search, showingsWithFallbackAgeRatings])

  const filteredSourceCounts = useMemo(() => {
    const counts = new Map()

    filteredShowings.forEach((showing) => {
      if (showing.provider) {
        counts.set(sourceCountKey(showing.provider), (counts.get(sourceCountKey(showing.provider)) ?? 0) + 1)

        if (showing.provider === 'apollo' && showing.cinema) {
          const key = sourceCountKey(showing.provider, showing.cinema)

          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
    })

    return counts
  }, [filteredShowings])
  const sourceDiagnostics = useMemo(() => {
    if (!data?.sources?.length) {
      return []
    }

    return data.sources.flatMap((source) => {
      if (source.name !== 'apollo') {
        const details = officialCinemaDetailsForSource(source.name, null, data.dateKey)

        return [
          {
            key: sourceCountKey(source.name),
            label: details.officialName,
            url: details.scheduleUrl,
            sourceName: source.name,
            status: source.status,
            error: source.error,
            count: source.count,
          },
        ]
      }

      const apolloCounts = new Map((source.cinemas ?? []).map((cinema) => [cinema.name, cinema.count]))
      const cinemaNames = sortedUnique([...apolloCinemaNames, ...apolloCounts.keys()])

      return cinemaNames.map((cinemaName) => ({
        key: sourceCountKey(source.name, cinemaName),
        label: officialCinemaDetailsForSource(source.name, cinemaName, data.dateKey).officialName,
        url: officialCinemaDetailsForSource(source.name, cinemaName, data.dateKey).scheduleUrl,
        sourceName: source.name,
        cinemaName,
        status: source.status,
        error: source.error,
        count: apolloCounts.get(cinemaName) ?? 0,
      }))
    })
  }, [data?.dateKey, data?.sources])
  const diagnosticsSummary = useMemo(() => {
    const okCount = sourceDiagnostics.filter((source) => source.status === 'ok').length
    const staleCount = sourceDiagnostics.filter((source) => source.status === 'stale').length
    const errorCount = sourceDiagnostics.filter((source) => source.status === 'error').length
    const rawShowingCount = sourceDiagnostics.reduce((total, source) => total + source.count, 0)

    return {
      errorCount,
      okCount,
      rawShowingCount,
      staleCount,
      totalSources: sourceDiagnostics.length,
    }
  }, [sourceDiagnostics])
  const recentScrapeFailures = scrapeFailures

  async function updateDiagnosticsOpen(open) {
    setIsDiagnosticsOpen(open)

    if (!open) {
      return
    }

    try {
      const result = await getScrapeFailures()
      const nextFailureLog = result.failureLog ?? []

      setScrapeFailures(nextFailureLog)
      setData((current) => (current ? { ...current, failureLog: nextFailureLog } : current))
    } catch {
      // Keep the existing diagnostics data if the failure log refresh fails.
    }
  }

  const includedCinemaGroups = useMemo(() => {
    const groups = new Map()

    knownCinemaLocations.forEach((location) => {
      const details = officialCinemaDetails[location.cinema]
      const cinemaDetails = {
        name: details?.officialName ?? location.cinema,
        url: details?.scheduleUrl(data?.dateKey) ?? null,
      }
      const existing = groups.get(location.city) ?? []

      groups.set(location.city, [...existing, cinemaDetails])
    })

    return [...groups.entries()].map(([cityName, cinemaDetails]) => ({
      cityName,
      cinemas: cinemaDetails.sort((left, right) => left.name.localeCompare(right.name, 'et-EE')),
    }))
  }, [data?.dateKey])
  const seoCityLinks = useMemo(
    () => [
      { cityName: 'all', label: 'Kõik' },
      ...sortedUnique(knownCinemaLocations.map((location) => location.city)).map((cityName) => ({
        cityName,
        label: cityName,
      })),
    ],
    [],
  )
  const seoCinemaLinks = useMemo(
    () =>
      [...knownCinemaLocations]
        .sort((left, right) => left.cinema.localeCompare(right.cinema, 'et-EE'))
        .map((location) => ({
          cityName: location.city,
          cinemaName: location.cinema,
          label: officialCinemaDetails[location.cinema]?.officialName ?? location.cinema,
        })),
    [],
  )

  const groupedMovies = useMemo(() => {
    const groups = new Map()

    filteredShowings.forEach((showing) => {
      const key = movieKey(showing)
      const existing = groups.get(key)

      if (existing) {
        existing.showings.push(showing)
      } else {
        groups.set(key, {
          key,
          movie: showing,
          showings: [showing],
        })
      }
    })

    return [...groups.values()]
      .map((group) => {
        const sortedShowings = group.showings.sort((left, right) => new Date(left.startsAt) - new Date(right.startsAt))
        const apolloShowing = sortedShowings.find((showing) => showing.provider === 'apollo')

        return {
          ...group,
          movie: apolloShowing ?? sortedShowings[0],
          showings: sortedShowings,
          cinemas: sortedUnique(group.showings.map((showing) => showing.cinema)),
          languages: sortedUnique(group.showings.map((showing) => showing.language)),
        }
      })
      .sort((left, right) => new Date(left.showings[0].startsAt) - new Date(right.showings[0].startsAt))
  }, [filteredShowings])
  const visibleShowings = useMemo(
    () => filteredShowings.slice(0, visibleShowingCount),
    [filteredShowings, visibleShowingCount],
  )
  const visibleMovieGroups = useMemo(
    () => groupedMovies.slice(0, visibleMovieCount),
    [groupedMovies, visibleMovieCount],
  )
  const filteredSourceMovieCounts = useMemo(() => {
    const counts = new Map()

    groupedMovies.forEach((group) => {
      const sourceKeys = new Set()

      group.showings.forEach((showing) => {
        if (!showing.provider) {
          return
        }

        sourceKeys.add(sourceCountKey(showing.provider))

        if (showing.provider === 'apollo' && showing.cinema) {
          sourceKeys.add(sourceCountKey(showing.provider, showing.cinema))
        }
      })

      sourceKeys.forEach((key) => {
        counts.set(key, (counts.get(key) ?? 0) + 1)
      })
    })

    return counts
  }, [groupedMovies])

  useEffect(() => {
    const nextInitialVisibleCount = initialVisibleCount()

    setVisibleMovieCount(nextInitialVisibleCount)
    setVisibleShowingCount(nextInitialVisibleCount)
  }, [ageRating, cinema, city, exactMovieKey, imdbRating, language, search, selectedDate, viewMode])

  useEffect(() => {
    const useHomepageSeo =
      shouldUseLocationCityRef.current &&
      selectedDate === 'today' &&
      viewMode === 'showings' &&
      !search.trim() &&
      city === defaultCity &&
      cinema === 'all' &&
      language === 'all' &&
      ageRating === 'all' &&
      imdbRating === 'all'

    applyPageSeo(
      buildPageSeo({
        city: useHomepageSeo ? 'all' : city,
        cinema,
        filteredShowingCount: isLoading ? undefined : filteredShowings.length,
        movieCount: groupedMovies.length,
        search,
        selectedDate,
        viewMode,
      }),
    )
  }, [
    ageRating,
    cinema,
    city,
    filteredShowings.length,
    groupedMovies.length,
    imdbRating,
    isLoading,
    language,
    search,
    selectedDate,
    viewMode,
  ])

  const preferredMovieMetadata = useMemo(() => {
    const metadata = new Map()

    filteredShowings.forEach((showing) => {
      if (showing.provider !== 'apollo') {
        return
      }

      metadata.set(movieKey(showing), {
        title: showing.title,
        originalTitle: showing.originalTitle,
        imdbId: showing.imdbId,
        imdbRating: showing.imdbRating,
        imdbUrl: showing.imdbUrl,
        posterUrl: showing.posterUrl,
        largePosterUrl: showing.largePosterUrl,
        trailerUrl: showing.trailerUrl,
      })
    })

    return metadata
  }, [filteredShowings])

  useEffect(() => {
    if (viewMode !== 'movies' || groupedMovies.length !== 1) {
      return
    }

    const group = groupedMovies[0]

    const existingDescription = movieDescriptions.get(group.key)

    if (existingDescription?.version === descriptionLookupVersion && existingDescription.translationStatus !== 'pending') {
      return
    }

    let cancelled = false
    const movie = group.movie

    function setDescriptionResult(result) {
      setMovieDescriptions((current) => {
        const next = new Map(current)

        next.set(group.key, {
          description: result.description ?? null,
          source: result.source ?? null,
          translationStatus: result.translationStatus ?? null,
          version: descriptionLookupVersion,
        })

        return next
      })
    }

    function pollTranslatedDescription(attempt = 1) {
      if (cancelled) {
        return
      }

      if (attempt > 30) {
        setMovieDescriptions((current) => {
          const next = new Map(current)
          const currentDescription = next.get(group.key)

          if (currentDescription?.translationStatus === 'pending') {
            next.set(group.key, {
              ...currentDescription,
              translationStatus: 'failed',
            })
          }

          return next
        })
        return
      }

      window.setTimeout(() => {
        if (cancelled) {
          return
        }

        getMovieDescription({
          title: movie.title,
          originalTitle: movie.originalTitle,
          imdbId: movie.imdbId,
          imdbUrl: movie.imdbUrl,
          translate: 'status',
        })
          .then((result) => {
            if (cancelled) {
              return
            }

            if (result.translationStatus === 'failed' && attempt < 4) {
              pollTranslatedDescription(attempt + 1)
              return
            }

            setDescriptionResult(result)

            if (!result.translatedDescription && result.translationStatus !== 'ready') {
              pollTranslatedDescription(attempt + 1)
            }
          })
          .catch(() => {
            if (!cancelled) {
              pollTranslatedDescription(attempt + 1)
            }
          })
      }, 2000)
    }

    setLoadingDescriptionKey(group.key)
    getMovieDescription({
      title: movie.title,
      originalTitle: movie.originalTitle,
      imdbId: movie.imdbId,
      imdbUrl: movie.imdbUrl,
      translate: 'background',
    })
      .then((result) => {
        if (cancelled) {
          return
        }

        setDescriptionResult(result)

        if (result.translationStatus === 'pending') {
          pollTranslatedDescription()
        }
      })
      .catch(() => {
        if (cancelled) {
          return
        }

        setMovieDescriptions((current) => {
          const next = new Map(current)

          next.set(group.key, {
            description: null,
            source: null,
            version: descriptionLookupVersion,
          })

          return next
        })
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDescriptionKey(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [groupedMovies, viewMode])

  function toggleMovieGroup(key) {
    setExpandedMovieKeys((current) => {
      const next = new Set(current)

      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }

      return next
    })
  }

  function filterMovieFromShowing(title) {
    setExactMovieKey(null)
    setSearch(title)
    setViewMode('movies')
  }

  function filterMovieGroup(title, key) {
    setExactMovieKey(key)
    setSearch(title)
  }

  function updateSearch(value) {
    setExactMovieKey(null)
    setSearch(value)
  }

  return (
    <Box as="main" bg="#f5fbf8" color="gray.900" minH="100vh" py={{ base: 3, md: 5 }}>
      <ScrapeProgressBar progress={scrapeProgress === undefined ? data?.scrapeProgress : scrapeProgress} />
      <Box maxW="1180px" mx="auto" px={{ base: 2.5, md: 4 }}>
        <Box
          alignItems={{ base: 'stretch', md: 'center' }}
          display="flex"
          flexDirection={{ base: 'column', md: 'row' }}
          gap={{ base: 3, md: 5 }}
          justifyContent="space-between"
          pb={{ base: 3, md: 4 }}
        >
          <Box alignItems="center" display="flex" gap={{ base: 3, md: 4 }} minW="0">
            <Link
              aria-label="A mis kinos on?"
              flex="0 0 auto"
              href="/"
              textDecoration="none"
              _focusVisible={{ outline: '3px solid', outlineColor: '#0d9488', outlineOffset: '3px' }}
              _hover={{ textDecoration: 'none' }}
            >
              <Image
                alt=""
                display="block"
                h={{ base: '96px', md: '116px' }}
                maxW={{ base: '130px', md: '156px' }}
                objectFit="contain"
                src="/amiskinoson_logo.png"
                w="auto"
              />
            </Link>
            <Box minW="0">
              <Text
                as="h1"
                color="#087553"
                fontSize="sm"
                fontWeight="800"
                letterSpacing="0.08em"
                mb="1"
                textTransform="uppercase"
              >
                {buildPageSeo({ city, cinema, selectedDate, viewMode, search: '', movieCount: 0 }).heading}
              </Text>
              <Heading as="p" fontSize={{ base: '34px', md: '42px' }} lineHeight="1.05">
                <Link
                  color="inherit"
                  href="/"
                  textDecoration="none"
                  _focusVisible={{ outline: '3px solid', outlineColor: '#0d9488', outlineOffset: '3px' }}
                  _hover={{ color: 'inherit', textDecoration: 'none' }}
                >
                  A mis kinos on?
                </Link>
            </Heading>
            </Box>
          </Box>
          <Box
            alignItems="center"
            aria-label="Põhimenüü"
            display="flex"
            gap="1.5"
            justifyContent="flex-end"
          >
            <IconButton
              aria-label="Mis sait see on?"
              bg="transparent"
              borderColor="transparent"
              borderRadius="12px"
              borderWidth="1px"
              color="#064e3b"
              h={{ base: '38px', md: '42px' }}
              minW={{ base: '38px', md: '42px' }}
              onClick={() => setIsAboutOpen(true)}
              variant="ghost"
              w={{ base: '38px', md: '42px' }}
              _focusVisible={{ borderColor: '#0d9488', boxShadow: '0 0 0 3px rgba(13, 148, 136, 0.3)' }}
              _hover={{ bg: '#dffcf2', borderColor: '#0d9488' }}
            >
              <InfoIcon />
            </IconButton>
            {[
              ['showings', 'Seansid'],
              ['movies', 'Filmid'],
            ].map(([value, label]) => (
              <Button
                bg={viewMode === value ? '#087553' : 'white'}
                borderColor={viewMode === value ? '#087553' : 'gray.300'}
                borderRadius="12px"
                borderWidth="1px"
                color={viewMode === value ? 'white' : 'gray.700'}
                fontSize={{ base: 'sm', md: 'md' }}
                fontWeight="800"
                h={{ base: '38px', md: '42px' }}
                key={value}
                onClick={() => setViewMode(value)}
                px={{ base: 3, md: 4 }}
                variant="ghost"
                _hover={{ bg: viewMode === value ? '#064e3b' : '#e7f6f1' }}
              >
                {label}
              </Button>
            ))}
          </Box>
        </Box>

        <FilterControls
          ageRating={ageRating}
          ageRatings={ageRatings}
          cinema={cinema}
          cinemas={cinemas}
          cities={cities}
          city={city}
          clearFilters={clearFilters}
          hasActiveFilters={hasActiveFilters}
          imdbRating={imdbRating}
          isFetching={isFetching}
          isFilterDialogOpen={isFilterDialogOpen}
          language={language}
          languages={languages}
          search={search}
          searchInputRef={searchInputRef}
          selectedDate={selectedDate}
          setAgeRating={setAgeRating}
          setCinema={setCinema}
          setCity={setCity}
          setImdbRating={setImdbRating}
          setIsFilterDialogOpen={setIsFilterDialogOpen}
          setLanguage={setLanguage}
          setSearch={updateSearch}
          setSelectedDate={setSelectedDate}
        />

        {isLoading && <LoadingScheduleSkeleton />}
        {loadError && (
          <Box
            bg="white"
            borderColor="teal.200"
            borderRadius="lg"
            borderWidth="1px"
            color="#087553"
            p="4"
          >
            Seansside laadimine ebaõnnestus.{' '}
            {loadError?.response?.data?.message || loadError.message}
          </Box>
        )}

        {!isLoading && !loadError && (
          <>
            <Box
              alignItems="center"
              color="gray.600"
              display="flex"
              flexDirection="row"
              fontSize="sm"
              gap="3"
              justifyContent="space-between"
              mb="3.5"
            >
              <Button
                aria-label="Näita allikaid"
                color="inherit"
                fontSize="inherit"
                fontWeight="inherit"
                h="auto"
                lineHeight="inherit"
                minW="0"
                onClick={() => setIsDiagnosticsOpen(true)}
                p="0"
                textAlign="left"
                variant="plain"
                _hover={{ color: '#087553', textDecoration: 'underline' }}
              >
                {viewMode === 'movies'
                  ? `${groupedMovies.length} filmi, ${formatShowingCount(filteredShowings.length)}`
                  : formatShowingCount(filteredShowings.length)}
              </Button>
              <Button
                aria-label="Näita allikaid ja vahemälu infot"
                color="inherit"
                fontSize="inherit"
                fontWeight="inherit"
                h="auto"
                lineHeight="inherit"
                minW="0"
                onClick={() => setIsDiagnosticsOpen(true)}
                p="0"
                textAlign="right"
                variant="plain"
                _hover={{ color: '#087553', textDecoration: 'underline' }}
              >
                Vahemälu: {formatCacheTime(data.cacheUpdatedAt)}
              </Button>
            </Box>
            {filteredShowings.length === 0 ? (
              <Box
                bg="white"
                borderColor="gray.300"
                borderRadius="lg"
                borderWidth="1px"
                color="gray.700"
                p="4"
              >
                Valitud filtritega seansse ei ole.
              </Box>
            ) : viewMode === 'showings' ? (
              <Box aria-label="Seansid" as="section" display="flex" flexDirection="column" gap="2.5">
                {visibleShowings.map((showing, index) => {
                  const preferredMetadata = preferredMovieMetadata.get(movieKey(showing))

                  return (
                    <ShowingCard
                      imageFetchPriority={index === 0 ? 'high' : 'auto'}
                      imageLoading={index === 0 ? 'eager' : 'lazy'}
                      key={showingKey(showing)}
                      onAgeRating={setAgeRating}
                      onCinema={setCinema}
                      onImageSelect={setSelectedImage}
                      onLanguage={setLanguage}
                      onSearch={filterMovieFromShowing}
                      preferredMetadata={preferredMetadata}
                      showing={showing}
                    />
                  )
                })}
                {visibleShowingCount < filteredShowings.length && (
                  <Button
                    alignSelf="center"
                    bg="white"
                    borderColor="gray.300"
                    borderRadius="12px"
                    borderWidth="1px"
                    color="gray.900"
                    fontWeight="800"
                    mt="2"
                    onClick={() => setVisibleShowingCount((count) => count + visibleCountIncrement)}
                    px="5"
                    variant="ghost"
                    _hover={{ bg: '#e7f6f1' }}
                  >
                    Näita veel
                  </Button>
                )}
              </Box>
            ) : (
              <Box aria-label="Filmid" as="section" display="flex" flexDirection="column" gap="2.5">
                {visibleMovieGroups.map((group, index) => {
                  const isOnlySearchMatch = search.trim() && groupedMovies.length === 1
                  const isExpanded = isOnlySearchMatch || expandedMovieKeys.has(group.key)
                  const shouldShowDescription = viewMode === 'movies' && groupedMovies.length === 1
                  const movieDescription = shouldShowDescription ? movieDescriptions.get(group.key) : null

                  return (
                    <MovieGroupCard
                      cinemaLinksEnabled={groupedMovies.length === 1 && cinema !== 'all'}
                      dateKey={data?.dateKey}
                      description={movieDescription?.description}
                      descriptionSource={movieDescription?.source}
                      group={group}
                      imageFetchPriority={index === 0 ? 'high' : 'auto'}
                      imageLoading={index === 0 ? 'eager' : 'lazy'}
                      isDescriptionLoading={shouldShowDescription && loadingDescriptionKey === group.key}
                      translationStatus={movieDescription?.translationStatus}
                      isExpanded={isExpanded}
                      key={group.key}
                      onAgeRating={setAgeRating}
                      onCinema={setCinema}
                      onImageSelect={setSelectedImage}
                      onLanguage={setLanguage}
                      onSearch={filterMovieGroup}
                      onToggle={() => toggleMovieGroup(group.key)}
                      toggleEnabled={!isOnlySearchMatch}
                      titleLinkEnabled={groupedMovies.length > 1}
                    />
                  )
                })}
                {visibleMovieCount < groupedMovies.length && (
                  <Button
                    alignSelf="center"
                    bg="white"
                    borderColor="gray.300"
                    borderRadius="12px"
                    borderWidth="1px"
                    color="gray.900"
                    fontWeight="800"
                    mt="2"
                    onClick={() => setVisibleMovieCount((count) => count + visibleCountIncrement)}
                    px="5"
                    variant="ghost"
                    _hover={{ bg: '#e7f6f1' }}
                  >
                    Näita veel
                  </Button>
                )}
              </Box>
            )}
          </>
        )}
        <Box
          as="footer"
          color="gray.600"
          fontSize="sm"
          mt="8"
          pb="2"
        >
          <Box
            display="flex"
            flexDirection={{ base: 'column', sm: 'row' }}
            gap={{ base: 1, sm: 3 }}
            justifyContent="space-between"
          >
            <Box>
              <Text>
                A mis kinos on? v1.6.0 ©{' '}
                <Link
                  color="inherit"
                  href="https://www.kuvaja.ee"
                  rel="noreferrer"
                  target="_blank"
                  textDecoration="none"
                  _hover={{ color: '#087553', textDecoration: 'underline' }}
                >
                  OÜ Kuvaja
                </Link>
              </Text>
              <Text fontSize="xs">
                Filmiandmed ja pildid kuuluvad nende õiguste omanikele.
              </Text>
            </Box>
            <Link
              color="inherit"
              href="mailto:info@kuvaja.ee"
              textDecoration="none"
              _hover={{ color: '#087553', textDecoration: 'underline' }}
            >
              info@kuvaja.ee
            </Link>
          </Box>
          <Box display="grid" gap="1.5" mt="5">
            <Box alignItems="baseline" display="flex" flexWrap="wrap" gap="1.5">
              <Text as="span" color="gray.700" fontWeight="700">
                Linnad:
              </Text>
              {seoCityLinks.map((link) => (
                <Link
                  color="inherit"
                  href={cityPath(link.cityName, 'today', 'showings')}
                  key={link.cityName}
                  textDecoration="none"
                  _hover={{ color: '#087553', textDecoration: 'underline' }}
                >
                  {link.label}
                </Link>
              ))}
            </Box>
            <Box alignItems="baseline" display="flex" flexWrap="wrap" gap="1.5">
              <Text as="span" color="gray.700" fontWeight="700">
                Kinod:
              </Text>
              {seoCinemaLinks.map((link) => (
                <Link
                  color="inherit"
                  href={cityPath(link.cityName, 'today', 'showings', link.cinemaName)}
                  key={link.cinemaName}
                  textDecoration="none"
                  _hover={{ color: '#087553', textDecoration: 'underline' }}
                >
                  {link.label}
                </Link>
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      <DialogRoot
        lazyMount
        onOpenChange={(details) => updateDiagnosticsOpen(details.open)}
        open={isDiagnosticsOpen}
      >
        <Portal>
          <DialogBackdrop bg="blackAlpha.500" />
          <DialogPositioner p={{ base: 3, md: 6 }}>
            <DialogContent
              bg="white"
              borderRadius="16px"
              maxH="min(760px, calc(100vh - 48px))"
              maxW="1040px"
              overflowY="auto"
              p="0"
              w="100%"
            >
              <Box alignItems="center" borderBottomColor="gray.200" borderBottomWidth="1px" display="flex" justifyContent="space-between" px="4" py="3">
                <DialogTitle fontSize="lg" fontWeight="800">
                  Andmete seis
                </DialogTitle>
                <DialogCloseTrigger asChild>
                  <CloseButton aria-label="Sulge allikate info" />
                </DialogCloseTrigger>
              </Box>
              <Box bg="#f5fbf8" display="flex" flexDirection="column" gap="3" p={{ base: 3, md: 4 }}>
                <Grid gap="2" templateColumns={{ base: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr))' }}>
                  <Box bg="#e9fbf4" borderColor="#99e6c7" borderRadius="md" borderWidth="1px" p="3">
                    <Text color="#087553" fontSize="xs" fontWeight="800" textTransform="uppercase">
                      Praegu nähtaval
                    </Text>
                    <Text color="#064e3b" fontSize="lg" fontWeight="900" lineHeight="1.2" mt="1">
                      {viewMode === 'movies' ? formatMovieCount(groupedMovies.length) : formatShowingCount(filteredShowings.length)}
                    </Text>
                    {viewMode === 'movies' && (
                      <Text color="#256f5a" fontSize="xs" mt="0.5">
                        {formatShowingCount(filteredShowings.length)} valitud filtrites
                      </Text>
                    )}
                  </Box>
                  <Box bg="#e9fbf4" borderColor="#99e6c7" borderRadius="md" borderWidth="1px" p="3">
                    <Text color="#087553" fontSize="xs" fontWeight="800" textTransform="uppercase">
                      Allikad
                    </Text>
                    <Text color="#064e3b" fontSize="lg" fontWeight="900" lineHeight="1.2" mt="1">
                      {diagnosticsSummary.okCount}/{diagnosticsSummary.totalSources} ok
                    </Text>
                    {(diagnosticsSummary.staleCount > 0 || diagnosticsSummary.errorCount > 0) && (
                      <Text color="#256f5a" fontSize="xs" mt="0.5">
                        {diagnosticsSummary.staleCount > 0 ? `${diagnosticsSummary.staleCount} vana` : ''}
                        {diagnosticsSummary.staleCount > 0 && diagnosticsSummary.errorCount > 0 ? ', ' : ''}
                        {diagnosticsSummary.errorCount > 0 ? `${diagnosticsSummary.errorCount} veaga` : ''}
                      </Text>
                    )}
                  </Box>
                  <Box bg="#e9fbf4" borderColor="#99e6c7" borderRadius="md" borderWidth="1px" p="3">
                    <Text color="#087553" fontSize="xs" fontWeight="800" textTransform="uppercase">
                      Vahemälu
                    </Text>
                    <Text color="#064e3b" fontSize="lg" fontWeight="900" lineHeight="1.2" mt="1">
                      {formatCacheTime(data?.cacheUpdatedAt)}
                    </Text>
                    <Text color="#256f5a" fontSize="xs" mt="0.5">
                      {data?.refreshing ? 'värskendamine käib' : data?.cache === 'stale' ? 'kasutusel vana seis' : 'viimane salvestatud seis'}
                    </Text>
                  </Box>
                  <Box bg="#e9fbf4" borderColor="#99e6c7" borderRadius="md" borderWidth="1px" p="3">
                    <Text color="#087553" fontSize="xs" fontWeight="800" textTransform="uppercase">
                      Allikatest loetud
                    </Text>
                    <Text color="#064e3b" fontSize="lg" fontWeight="900" lineHeight="1.2" mt="1">
                      {formatShowingCount(diagnosticsSummary.rawShowingCount)}
                    </Text>
                    <Text color="#256f5a" fontSize="xs" mt="0.5">
                      enne aja- ja kasutajafiltreid
                    </Text>
                  </Box>
                </Grid>
                <Grid
                  gap="2"
                  templateColumns={{
                    base: '1fr',
                    md: 'repeat(3, minmax(0, 1fr))',
                    lg: 'repeat(4, minmax(0, 1fr))',
                  }}
                >
                  {sourceDiagnostics.map((source) => {
                    const visibleCount = visibleSourceCounts.get(source.key) ?? 0
                    const filteredCount = filteredSourceCounts.get(source.key) ?? 0
                    const filteredMovieCount = filteredSourceMovieCounts.get(source.key) ?? 0
                    const primaryCount = viewMode === 'movies' ? filteredMovieCount : filteredCount
                    const primaryLabel = viewMode === 'movies' ? formatMovieCount(primaryCount) : formatShowingCount(primaryCount)

                    return (
                      <Box
                        bg="white"
                        borderColor="gray.200"
                        borderRadius="md"
                        borderWidth="1px"
                        key={source.key}
                        minW="0"
                        p="2.5"
                      >
                        <Box alignItems="center" display="flex" gap="2" justifyContent="space-between">
                          <Link
                            color="gray.900"
                            fontSize="sm"
                            fontWeight="800"
                            href={source.url ?? undefined}
                            minW="0"
                            overflowWrap="anywhere"
                            rel="noreferrer"
                            target="_blank"
                            textDecoration="none"
                            _hover={{ color: '#087553', textDecoration: 'underline' }}
                          >
                            {source.label}
                          </Link>
                          <Badge
                            colorPalette={sourceStatusColor(source.status)}
                            flexShrink="0"
                            variant="subtle"
                          >
                            {sourceStatusLabel(source.status)}
                          </Badge>
                        </Box>
                        <Text color="gray.900" fontSize="lg" fontWeight="900" lineHeight="1.2" mt="2">
                          {primaryLabel}
                        </Text>
                        <Text color="gray.500" fontSize="xs" mt="0.5">
                          {viewMode === 'movies' ? 'nähtavat filmi valitud filtrites' : 'nähtavat seanssi valitud filtrites'}
                        </Text>
                        {viewMode === 'movies' && filteredCount > 0 && (
                          <Text color="gray.500" fontSize="xs">
                            {formatShowingCount(filteredCount)} nende filmide seanssi
                          </Text>
                        )}
                        {visibleCount !== filteredCount && (
                          <Text color="gray.500" fontSize="xs">
                            {formatShowingCount(visibleCount)} pärast ajafiltrit
                          </Text>
                        )}
                        {source.count !== visibleCount && (
                          <Text color="gray.500" fontSize="xs">
                            {formatShowingCount(source.count)} allikast kokku
                          </Text>
                        )}
                        {source.error && (
                          <Text color="red.600" fontSize="xs" mt="1" overflowWrap="anywhere">
                            {source.error}
                          </Text>
                        )}
                      </Box>
                    )
                  })}
                </Grid>
                {recentScrapeFailures.length > 0 && (
                  <Box bg="white" borderColor="gray.200" borderRadius="md" borderWidth="1px" overflow="hidden">
                    <Box
                      alignItems="center"
                      borderBottomColor="gray.100"
                      borderBottomWidth="1px"
                      display="flex"
                      justifyContent="space-between"
                      px="3"
                      py="2.5"
                    >
                      <Text color="gray.900" fontSize="sm" fontWeight="900">
                        Viimased vead
                      </Text>
                      <Badge colorPalette="red" variant="subtle">
                        {recentScrapeFailures.length}
                      </Badge>
                    </Box>
                    <Box display="flex" flexDirection="column">
                      {recentScrapeFailures.map((failure, index) => (
                        <Box
                          borderTopColor={index === 0 ? 'transparent' : 'gray.100'}
                          borderTopWidth="1px"
                          display="grid"
                          gap={{ base: 1, md: 3 }}
                          gridTemplateColumns={{ base: '1fr', md: '160px 120px minmax(0, 1fr)' }}
                          key={`${failure.at}-${failure.name}-${failure.dateKey}-${index}`}
                          px="3"
                          py="2.5"
                        >
                          <Text color="gray.600" fontSize="xs" fontWeight="700">
                            {formatCacheTime(failure.at)}
                          </Text>
                          <Text color="gray.900" fontSize="xs" fontWeight="900">
                            {scrapeSourceLabel(failure.name)}
                          </Text>
                          <Text color="red.600" fontSize="xs" overflowWrap="anywhere">
                            {failure.message}
                          </Text>
                          <Text color="gray.500" display={{ base: 'block', md: 'none' }} fontSize="xs">
                            {failure.dateKey}
                            {failure.refresh ? ' · käsitsi värskendus' : ''}
                          </Text>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                )}
              </Box>
            </DialogContent>
          </DialogPositioner>
        </Portal>
      </DialogRoot>

      <DialogRoot
        lazyMount
        onOpenChange={(details) => setIsAboutOpen(details.open)}
        open={isAboutOpen}
      >
        <Portal>
          <DialogBackdrop bg="blackAlpha.500" />
          <DialogPositioner p={{ base: 3, md: 6 }}>
            <DialogContent bg="white" borderRadius="16px" maxW="560px" overflow="hidden" p="0" w="100%">
              <Box alignItems="center" borderBottomColor="gray.200" borderBottomWidth="1px" display="flex" justifyContent="space-between" px="4" py="3">
                <DialogTitle fontSize="lg" fontWeight="800">
                  Mis sait see on?
                </DialogTitle>
                <DialogCloseTrigger asChild>
                  <CloseButton aria-label="Sulge kirjeldus" />
                </DialogCloseTrigger>
              </Box>
              <Box bg="#f5fbf8" color="gray.700" display="flex" flexDirection="column" gap="3" p={{ base: 4, md: 5 }}>
                <Text>
                  <Box as="strong" fontWeight="800">
                    A mis kinos on?
                  </Box>{' '}
                  koondab Eesti kinode tänased ja homsed seansid ühte mugavasse ja otsitavasse vaatesse.
                </Text>
                <Text>
                  Saad filtreerida seansse linna, kino, keele, vanusepiirangu ja IMDb hinnangu järgi. Võimalusel täiendatakse filmide infot Apollo, OMDb ja IMDb andmetega, et kogu oluline teave oleks ühest kohast leitav.
                </Text>
                <Text>
                  Kui soovid näha andmete värskust, vajuta seansside arvule või vahemälu kellaajale – sealt leiad ülevaate andmeallikate hetkeseisust ja vahemälu aegumisest.
                </Text>
                <Text>
                  See projekt sai alguse{' '}
                  <Link
                    color="#087553"
                    href="https://westsiim.com/"
                    rel="noreferrer"
                    target="_blank"
                    textDecoration="none"
                    _hover={{ textDecoration: 'underline' }}
                  >
                    Siim Westi
                  </Link>{' '}
                  isiklikust vajadusest. Tahtsin lihtsat viisi, kuidas näha Eesti kinode koondkava, sest olemasolevad veebilehed ei pakkunud sellist kasutuskogemust, nagu soovisin. Nii valmis esmalt lahendus enda tarbeks, kuid nüüd on see kättesaadav kõigile kinofännidele, kes soovivad saada kiire ja mugava ülevaate Eesti kinodes toimuvatest seanssidest.
                </Text>
                <Box>
                  <Text color="gray.900" fontWeight="800" mb="2">
                    Kaasatud kinod
                  </Text>
                  <Box
                    css={{
                      columnCount: 1,
                      columnGap: '32px',
                      '@media (min-width: 30rem)': {
                        columnCount: 2,
                      },
                    }}
                  >
                    {includedCinemaGroups.map((group) => (
                      <Box
                        breakInside="avoid"
                        display="inline-block"
                        key={group.cityName}
                        mb="4"
                        minW="0"
                        w="100%"
                      >
                        <Text color="gray.900" fontSize="sm" fontWeight="800">
                          {group.cityName}
                        </Text>
                        <Box display="flex" flexDirection="column" gap="0.5" mt="1">
                          {group.cinemas.map((cinemaDetails) => (
                            <Link
                              color="#087553"
                              fontSize="sm"
                              href={cinemaDetails.url ?? undefined}
                              key={cinemaDetails.name}
                              minW="0"
                              overflowWrap="anywhere"
                              rel="noreferrer"
                              target="_blank"
                              textDecoration="none"
                              _hover={{ textDecoration: 'underline' }}
                            >
                              {cinemaDetails.name}
                            </Link>
                          ))}
                        </Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            </DialogContent>
          </DialogPositioner>
        </Portal>
      </DialogRoot>

      <ImageLightbox image={selectedImage} onClose={() => setSelectedImage(null)} />
      <AnalyticsConsentBanner />
    </Box>
  )
}

export default App
