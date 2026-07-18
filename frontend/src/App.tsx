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
  Link,
  Portal,
  Text,
} from '@chakra-ui/react'
import { getShowings } from './api/cinemaApi'
import { FilterControls } from './components/FilterControls'
import { ImageLightbox } from './components/ImageLightbox'
import { MovieGroupCard } from './components/MovieGroupCard'
import { ShowingCard } from './components/ShowingCard'
import {
  buildFilterUrl,
  defaultCity,
  emptyShowings,
  formatCacheTime,
  formatShowingCount,
  getUrlFilters,
  knownCinemaLocations,
  movieKey,
  normalizeAgeRatingFilter,
  normalizeImdbRatingFilter,
  normalizeLanguageFilter,
  showingKey,
  sortedUnique,
} from './utils/cinema'

function matchesSelectedCity(showingCity, selectedCity) {
  if (selectedCity === 'all') {
    return true
  }

  if (selectedCity === defaultCity) {
    return showingCity === defaultCity || showingCity === 'Viimsi'
  }

  return showingCity === selectedCity
}

const sourceNames = {
  apollo: 'Apollo',
  artis: 'Artis',
  cinamon: 'Cinamon',
  elektriteater: 'Elektriteater',
  hiiumaa: 'Hiiumaa',
  koit: 'Kino Koit',
  rakvere: 'Rakvere',
  soprus: 'Sõprus',
  viimsi: 'Viimsi',
}

const apolloCinemaNames = knownCinemaLocations
  .map((location) => location.cinema)
  .filter((cinema) => cinema.startsWith('Apollo Kino '))

function sourceCountKey(sourceName, cinemaName = null) {
  return cinemaName ? `${sourceName}:${cinemaName}` : sourceName
}

function InfoIcon() {
  return (
    <Box
      aria-hidden="true"
      as="svg"
      boxSize="4"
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
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isFetching, setIsFetching] = useState(false)
  const searchInputRef = useRef(null)
  const didSyncInitialUrlRef = useRef(false)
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
      const freshData = await getShowings({ date })

      if (requestIdRef.current === requestId) {
        setData(freshData)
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
      loadShowings(selectedDate, { replaceImmediately: true })
    })
  }, [loadShowings, selectedDate])

  useEffect(() => {
    searchInputRef.current?.focus({ preventScroll: true })
  }, [])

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
        return [
          {
            key: sourceCountKey(source.name),
            label: sourceNames[source.name] ?? source.name,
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
        label: cinemaName,
        sourceName: source.name,
        cinemaName,
        status: source.status,
        error: source.error,
        count: apolloCounts.get(cinemaName) ?? 0,
      }))
    })
  }, [data?.sources])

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

  const preferredMovieMetadata = useMemo(() => {
    const metadata = new Map()

    filteredShowings.forEach((showing) => {
      if (showing.provider !== 'apollo') {
        return
      }

      metadata.set(movieKey(showing), {
        title: showing.title,
        originalTitle: showing.originalTitle,
        imdbRating: showing.imdbRating,
        imdbUrl: showing.imdbUrl,
        posterUrl: showing.posterUrl,
        largePosterUrl: showing.largePosterUrl,
        trailerUrl: showing.trailerUrl,
      })
    })

    return metadata
  }, [filteredShowings])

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
    <Box as="main" bg="#f5fbf8" color="gray.900" minH="100vh" py={{ base: 5, md: 8 }}>
      <Box maxW="1180px" mx="auto" px={{ base: 2.5, md: 4 }}>
        <Box
          alignItems="center"
          display="flex"
          flexDirection="row"
          gap="5"
          justifyContent="space-between"
          pb="6"
        >
          <Box minW="0">
            <Text
              color="#087553"
              fontSize="xs"
              fontWeight="800"
              letterSpacing="0.08em"
              mb="1"
              textTransform="uppercase"
            >
              {selectedDate === 'tomorrow' ? 'Homne kinokava' : 'Tänane kinokava'}
            </Text>
            <Heading as="h1" fontSize={{ base: '34px', md: '42px' }} lineHeight="1.05">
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
          <Box
            alignItems="center"
            aria-label="Põhimenüü"
            display="flex"
            gap="1.5"
            justifyContent="flex-end"
          >
            <IconButton
              aria-label="Näita allikate infot"
              bg="transparent"
              borderColor="transparent"
              borderRadius="12px"
              borderWidth="1px"
              color="#064e3b"
              h={{ base: '38px', md: '42px' }}
              minW={{ base: '38px', md: '42px' }}
              onClick={() => setIsDiagnosticsOpen(true)}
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
                bg={viewMode === value ? '#0d9488' : 'white'}
                borderColor={viewMode === value ? '#0d9488' : 'gray.300'}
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
                _hover={{ bg: viewMode === value ? '#0f766e' : '#e7f6f1' }}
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

        {isLoading && (
          <Box bg="white" borderColor="gray.300" borderRadius="lg" borderWidth="1px" p="4">
            Laen seansse...
          </Box>
        )}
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
              <Text>
                {viewMode === 'movies'
                  ? `${groupedMovies.length} filmi, ${formatShowingCount(filteredShowings.length)}`
                  : formatShowingCount(filteredShowings.length)}
              </Text>
              <Text textAlign="right">Vahemälu: {formatCacheTime(data.cacheUpdatedAt)}</Text>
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
                {filteredShowings.map((showing) => {
                  const preferredMetadata = preferredMovieMetadata.get(movieKey(showing))

                  return (
                    <ShowingCard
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
              </Box>
            ) : (
              <Box aria-label="Filmid" as="section" display="flex" flexDirection="column" gap="2.5">
                {groupedMovies.map((group) => {
                  const isOnlySearchMatch = search.trim() && groupedMovies.length === 1
                  const isExpanded = isOnlySearchMatch || expandedMovieKeys.has(group.key)

                  return (
                    <MovieGroupCard
                      group={group}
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
              </Box>
            )}
          </>
        )}
      </Box>

      <DialogRoot
        lazyMount
        onOpenChange={(details) => setIsDiagnosticsOpen(details.open)}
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
              overflow="hidden"
              p="0"
              w="100%"
            >
              <Box alignItems="center" borderBottomColor="gray.200" borderBottomWidth="1px" display="flex" justifyContent="space-between" px="4" py="3">
                <DialogTitle fontSize="lg" fontWeight="800">
                  Allikad
                </DialogTitle>
                <DialogCloseTrigger asChild>
                  <CloseButton aria-label="Sulge allikate info" />
                </DialogCloseTrigger>
              </Box>
              <Box bg="#f5fbf8" overflowY="auto" p={{ base: 3, md: 4 }}>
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
                          <Text fontSize="sm" fontWeight="800" minW="0">
                            {source.label}
                          </Text>
                          <Badge
                            colorPalette={sourceStatusColor(source.status)}
                            flexShrink="0"
                            variant="subtle"
                          >
                            {sourceStatusLabel(source.status)}
                          </Badge>
                        </Box>
                        <Text color="gray.600" fontSize="sm" mt="1">
                          {formatShowingCount(filteredCount)} nähtaval
                        </Text>
                        {visibleCount !== filteredCount && (
                          <Text color="gray.500" fontSize="xs">
                            {formatShowingCount(visibleCount)} pärast ajafiltrit
                          </Text>
                        )}
                        {source.count !== visibleCount && (
                          <Text color="gray.500" fontSize="xs">
                            {formatShowingCount(source.count)} kokku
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
              </Box>
            </DialogContent>
          </DialogPositioner>
        </Portal>
      </DialogRoot>

      <ImageLightbox image={selectedImage} onClose={() => setSelectedImage(null)} />
    </Box>
  )
}

export default App
