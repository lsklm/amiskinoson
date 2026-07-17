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
  FieldLabel,
  FieldRoot,
  Grid,
  Heading,
  IconButton,
  Image,
  Input,
  Link,
  NativeSelect,
  Portal,
  Text,
} from '@chakra-ui/react'
import { getShowings } from './api/cinemaApi'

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
const emptyShowings = []
const defaultCity = 'Tallinn'

function getUrlFilters() {
  const params = new URLSearchParams(window.location.search)
  const pathDate = window.location.pathname.replace(/^\/+|\/+$/g, '')
  const queryDate = params.get('date')
  const date = pathDate === 'homme' || queryDate === 'tomorrow' ? 'tomorrow' : 'today'

  return {
    date,
    search: params.get('otsi') ?? params.get('q') ?? '',
    city: params.get('linn') ?? defaultCity,
    cinema: params.get('cinema') ?? 'all',
    language: params.get('keel') ?? params.get('language') ?? 'all',
    ageRating: params.get('vanus') ?? params.get('rating') ?? 'all',
    imdbRating: params.get('hinne') ?? 'all',
  }
}

function buildFilterUrl({ selectedDate, search, city, cinema, language, ageRating, imdbRating }) {
  const params = new URLSearchParams()
  const trimmedSearch = search.trim()
  const path = selectedDate === 'tomorrow' ? '/homme' : '/'

  if (trimmedSearch) {
    params.set('otsi', trimmedSearch)
  }

  if (city !== defaultCity) {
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

function formatDate(value) {
  return dateFormatter.format(new Date(value))
}

function formatTime(value) {
  return timeFormatter.format(new Date(value))
}

function formatCacheTime(value) {
  if (!value) {
    return 'teadmata'
  }

  return dateTimeFormatter.format(new Date(value))
}

function formatShowingCount(count) {
  return `${count} ${count === 1 ? 'seanss' : 'seanssi'}`
}

function formatSeats(showing) {
  if (Number.isFinite(showing.totalSeats) && Number.isFinite(showing.availableSeats)) {
    return `${showing.totalSeats}/${showing.availableSeats}`
  }

  if (Number.isFinite(showing.totalSeats)) {
    return `${showing.totalSeats} kokku`
  }

  return showing.availableSeats ?? 'Täpsustamisel'
}

function hasSeatInfo(showing) {
  return Number.isFinite(showing.totalSeats) || Number.isFinite(showing.availableSeats)
}

function formatTitleSuffix(format) {
  if (!format || format === '2D') {
    return ''
  }

  return ` (${format})`
}

function formatImdbRating(value) {
  const rating = Number.parseFloat(value)

  if (!Number.isFinite(rating)) {
    return null
  }

  return rating.toFixed(1)
}

function ImdbRatingInline({ rating, url }) {
  const formattedRating = formatImdbRating(rating)

  if (!formattedRating) {
    return null
  }

  const content = (
    <>
      <Box as="span" color="#f5b301" fontWeight="900">
        {'★'}
      </Box>{' '}
      {formattedRating}
    </>
  )

  if (!url) {
    return (
      <Box as="span" color="gray.700" fontSize="sm" fontWeight="800" whiteSpace="nowrap">
        {content}
      </Box>
    )
  }

  return (
    <Link
      color="gray.700"
      fontSize="sm"
      fontWeight="800"
      href={url}
      target="_blank"
      whiteSpace="nowrap"
      _hover={{ color: '#a5271f', textDecoration: 'underline' }}
    >
      {content}
    </Link>
  )
}

function showingKey(showing) {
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

function sortedUnique(values) {
  return [...new Set(values.filter(Boolean))].sort(estonianCollator.compare)
}

function normalizeLanguageFilter(value) {
  return value === 'all' ? value : value.toLocaleLowerCase('et-EE')
}

function normalizeAgeRatingFilter(value) {
  if (value === 'all') {
    return value
  }

  const normalized = value.replace(/\s+/g, '').toLocaleUpperCase('et-EE')
  const match = normalized.match(/^(MS|K)-?(\d+)$/)

  return match ? `${match[1]}-${match[2]}` : normalized
}

function normalizeImdbRatingFilter(value) {
  if (value === 'all') {
    return value
  }

  const rating = Number.parseFloat(value)

  if (!Number.isFinite(rating)) {
    return 'all'
  }

  return rating.toFixed(1).replace(/\.0$/, '')
}

function cityForCinema(cinema) {
  if (!cinema) {
    return ''
  }

  if (['Artis', 'Cinamon Kosmos', 'Kino Sõprus'].includes(cinema)) {
    return 'Tallinn'
  }

  if (cinema === 'Viimsi Kino') {
    return 'Viimsi'
  }

  const cinemaCityMap = [
    ['Astri', 'Narva'],
    ['Eeden', 'Tartu'],
    ['Jõhvi', 'Jõhvi'],
    ['Keila', 'Keila'],
    ['Kristiine', 'Tallinn'],
    ['Lõunakeskus', 'Tartu'],
    ['Mustamäe', 'Tallinn'],
    ['Plaza', 'Tallinn'],
    ['Pärnu', 'Pärnu'],
    ['Saaremaa', 'Kuressaare'],
    ['Solaris', 'Tallinn'],
    ['Tasku', 'Tartu'],
    ['Viljandi', 'Viljandi'],
    ['Ülemiste', 'Tallinn'],
  ]
  const match = cinemaCityMap.find(([name]) => cinema.includes(name))

  return match?.[1] ?? ''
}

function inlineFilterStyles(color = 'inherit') {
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
    _hover: { color: '#a5271f', textDecoration: 'underline' },
    _focusVisible: { outline: '2px solid', outlineColor: '#235789', outlineOffset: '2px' },
  }
}

const metadataFilterStyles = inlineFilterStyles('#235789')

function ClearIcon() {
  return (
    <Box
      aria-hidden="true"
      as="svg"
      boxSize="4"
      color="currentColor"
      fill="none"
      viewBox="0 0 20 20"
    >
      <path
        d="M5 5l10 10M15 5L5 15"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
    </Box>
  )
}

function FilterSelect({
  fieldProps,
  indicatorInsetEnd = '4',
  label,
  labelProps,
  fieldPr = '12',
  value,
  onChange,
  children,
  ...props
}) {
  return (
    <FieldRoot gap="1.5" w="100%" {...props}>
      <FieldLabel
        color="gray.600"
        fontSize="xs"
        fontWeight="800"
        textTransform="uppercase"
        {...labelProps}
      >
        {label}
      </FieldLabel>
      <NativeSelect.Root w="100%">
        <NativeSelect.Field
          bg="white"
          borderColor="gray.300"
          borderRadius="12px"
          color="gray.900"
          minH="44px"
          onChange={onChange}
          pr={fieldPr}
          value={value}
          {...fieldProps}
        >
          {children}
        </NativeSelect.Field>
        <NativeSelect.Indicator insetEnd={indicatorInsetEnd} />
      </NativeSelect.Root>
    </FieldRoot>
  )
}

function FilterChip({ children, onClear }) {
  return (
    <Button
      bg="white"
      borderColor="gray.300"
      borderRadius="full"
      borderWidth="1px"
      color="gray.800"
      fontSize="xs"
      fontWeight="700"
      h="30px"
      minW="0"
      onClick={onClear}
      px="2.5"
      variant="ghost"
      _hover={{ bg: '#ece7df' }}
    >
      {children}
      <Box as="span" color="gray.500" ml="1.5">
        x
      </Box>
    </Button>
  )
}

function App() {
  const [selectedDate, setSelectedDate] = useState(() => getUrlFilters().date)
  const [search, setSearch] = useState(() => getUrlFilters().search)
  const [city, setCity] = useState(() => getUrlFilters().city)
  const [cinema, setCinema] = useState(() => getUrlFilters().cinema)
  const [language, setLanguage] = useState(() => normalizeLanguageFilter(getUrlFilters().language))
  const [ageRating, setAgeRating] = useState(() => normalizeAgeRatingFilter(getUrlFilters().ageRating))
  const [imdbRating, setImdbRating] = useState(() => normalizeImdbRatingFilter(getUrlFilters().imdbRating))
  const [selectedImage, setSelectedImage] = useState(null)
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isFetching, setIsFetching] = useState(false)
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
    const nextUrl = buildFilterUrl({ selectedDate, search, city, cinema, language, ageRating, imdbRating })
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }, [ageRating, cinema, city, imdbRating, language, search, selectedDate])

  useEffect(() => {
    function handlePopState() {
      const filters = getUrlFilters()

      setSelectedDate(filters.date)
      setSearch(filters.search)
      setCity(filters.city)
      setCinema(filters.cinema)
      setLanguage(normalizeLanguageFilter(filters.language))
      setAgeRating(normalizeAgeRatingFilter(filters.ageRating))
      setImdbRating(normalizeImdbRatingFilter(filters.imdbRating))
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const showings = data?.showings ?? emptyShowings
  const cities = useMemo(
    () => sortedUnique(showings.map((showing) => cityForCinema(showing.cinema))),
    [showings],
  )
  const cinemas = useMemo(
    () =>
      sortedUnique(
        showings
          .filter((showing) => city === 'all' || cityForCinema(showing.cinema) === city)
          .map((showing) => showing.cinema),
      ),
    [city, showings],
  )
  const languages = useMemo(
    () => sortedUnique(showings.map((showing) => showing.language)),
    [showings],
  )
  const ageRatings = useMemo(
    () => sortedUnique(showings.map((showing) => showing.ageRating)),
    [showings],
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
  const activeFilterChips = [
    selectedDate === 'tomorrow' && {
      label: 'Homme',
      onClear: () => setSelectedDate('today'),
    },
    search.trim() && {
      label: search.trim(),
      onClear: () => setSearch(''),
    },
    city !== defaultCity && {
      label: city === 'all' ? 'Kõik linnad' : city,
      onClear: () => {
        setCity(defaultCity)
        setCinema('all')
      },
    },
    cinema !== 'all' && {
      label: cinema,
      onClear: () => setCinema('all'),
    },
    language !== 'all' && {
      label: language,
      onClear: () => setLanguage('all'),
    },
    ageRating !== 'all' && {
      label: ageRating,
      onClear: () => setAgeRating('all'),
    },
    imdbRating !== 'all' && {
      label: `IMDb ${imdbRating}+`,
      onClear: () => setImdbRating('all'),
    },
  ].filter(Boolean)

  function clearFilters() {
    setSelectedDate('today')
    setSearch('')
    setCity(defaultCity)
    setCinema('all')
    setLanguage('all')
    setAgeRating('all')
    setImdbRating('all')
  }

  const filteredShowings = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const minimumImdbRating = Number.parseFloat(imdbRating)

    return showings.filter((showing) => {
      const showingCity = cityForCinema(showing.cinema)
      const matchesCity = city === 'all' || showingCity === city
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
        !normalizedSearch ||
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
  }, [ageRating, cinema, city, imdbRating, language, search, showings])

  return (
    <Box as="main" bg="#f7f5f0" color="gray.900" minH="100vh" py={{ base: 5, md: 8 }}>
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
              color="#a5271f"
              fontSize="xs"
              fontWeight="800"
              letterSpacing="0.08em"
              mb="1"
              textTransform="uppercase"
            >
              {selectedDate === 'tomorrow' ? 'Homne kinokava' : 'Tänane kinokava'}
            </Text>
            <Heading as="h1" fontSize={{ base: '34px', md: '42px' }} lineHeight="1.05">
              A mis kinos on?
            </Heading>
          </Box>
        </Box>

        <Grid
          aria-label="Kava filtrid"
          as="section"
          gap="3"
          mb="4"
          templateColumns={{
            base: 'minmax(0, 1fr) 96px',
            md: 'minmax(220px, 2fr) repeat(3, minmax(105px, 1fr)) 74px 44px',
            lg: 'minmax(130px, 0.8fr) minmax(190px, 1fr) minmax(260px, 2fr) repeat(3, minmax(115px, 1fr)) 78px 44px',
          }}
        >
          <Grid
            gap="3"
            gridColumn={{ base: '1 / -1', lg: '1 / span 2' }}
            templateColumns={{
              base: 'minmax(105px, 0.8fr) minmax(0, 1.2fr)',
              lg: 'minmax(130px, 0.8fr) minmax(190px, 1fr)',
            }}
          >
            <FilterSelect
              fieldProps={{
                bg: '#fff3ea',
                borderColor: '#d73c2c',
                borderWidth: '2px',
                color: '#7c1d16',
                fontWeight: '900',
              }}
              label="Linn"
              labelProps={{ color: '#a5271f' }}
              onChange={(event) => {
                setCity(event.target.value)
                setCinema('all')
              }}
              value={city}
            >
              <option value="all">Kõik</option>
              {cities.map((cityName) => (
                <option key={cityName} value={cityName}>
                  {cityName}
                </option>
              ))}
            </FilterSelect>

            <FieldRoot gap="1.5" w="100%">
              <FieldLabel color="gray.600" fontSize="xs" fontWeight="800" textTransform="uppercase">
                Päev
              </FieldLabel>
              <Box
                display="grid"
                gap="2"
                gridTemplateColumns="1fr 1fr"
                minH="44px"
                w="100%"
              >
                {[
                  ['today', 'Täna'],
                  ['tomorrow', 'Homme'],
                ].map(([value, label]) => (
                  <Button
                    bg={selectedDate === value ? '#d73c2c' : 'transparent'}
                    borderColor={selectedDate === value ? '#d73c2c' : 'gray.300'}
                    borderRadius="12px"
                    borderWidth="1px"
                    color={selectedDate === value ? 'white' : 'gray.700'}
                    fontWeight="800"
                    h="44px"
                    key={value}
                    minW="0"
                    disabled={isFetching}
                    onClick={() => setSelectedDate(value)}
                    px="2"
                    variant="ghost"
                    _hover={{ bg: selectedDate === value ? '#a5271f' : '#ece7df' }}
                  >
                    {label}
                  </Button>
                ))}
              </Box>
            </FieldRoot>
          </Grid>
          <FieldRoot gap="1.5" w="100%">
            <FieldLabel color="gray.600" fontSize="xs" fontWeight="800" textTransform="uppercase">
              Otsing
            </FieldLabel>
            <Box position="relative" w="100%">
              <Input
                bg="white"
                borderColor="gray.300"
                borderRadius="12px"
                minH="44px"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filmi pealkiri"
                pr="11"
                value={search}
                w="100%"
              />
              {search && (
                <IconButton
                  aria-label="Tühjenda otsing"
                  bg="transparent"
                  color="gray.500"
                  h="30px"
                  minW="30px"
                  onClick={() => setSearch('')}
                  position="absolute"
                  right="7px"
                  top="50%"
                  transform="translateY(-50%)"
                  variant="ghost"
                  w="30px"
                  _hover={{ bg: '#ece7df', color: 'gray.900' }}
                >
                  <ClearIcon />
                </IconButton>
              )}
            </Box>
          </FieldRoot>

          <Box alignSelf="end" display={{ base: 'flex', md: 'none' }}>
            <Button
              bg="white"
              borderColor="gray.300"
              borderRadius="12px"
              borderWidth="1px"
              color="gray.900"
              fontWeight="800"
              h="44px"
              onClick={() => setIsFilterDialogOpen(true)}
              w="100%"
              variant="ghost"
              _hover={{ bg: '#ece7df' }}
            >
              Filtrid
            </Button>
          </Box>

          <FilterSelect
            display={{ base: 'none', md: 'grid' }}
            label="Kino"
            onChange={(event) => setCinema(event.target.value)}
            value={cinema}
          >
            <option value="all">Kõik</option>
            {cinemas.map((cinemaName) => (
              <option key={cinemaName} value={cinemaName}>
                {cinemaName}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            display={{ base: 'none', md: 'grid' }}
            label="Keel"
            onChange={(event) => setLanguage(normalizeLanguageFilter(event.target.value))}
            value={language}
          >
            <option value="all">Kõik</option>
            {languages.map((languageName) => (
              <option key={languageName} value={languageName}>
                {languageName}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            display={{ base: 'none', md: 'grid' }}
            label="Vanusepiirang"
            onChange={(event) => setAgeRating(normalizeAgeRatingFilter(event.target.value))}
            value={ageRating}
          >
            <option value="all">Kõik</option>
            {ageRatings.map((rating) => (
              <option key={rating} value={rating}>
                {rating}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            display={{ base: 'none', md: 'grid' }}
            fieldPr="8"
            indicatorInsetEnd="2.5"
            label="IMDb"
            onChange={(event) => setImdbRating(normalizeImdbRatingFilter(event.target.value))}
            value={imdbRating}
          >
            <option value="all">Kõik</option>
            {['9', '8', '7', '6', '5'].map((rating) => (
              <option key={rating} value={rating}>
                {rating}+
              </option>
            ))}
          </FilterSelect>

          <Box alignSelf="end" display={{ base: 'none', md: 'flex' }} justifyContent="flex-end">
            <IconButton
              aria-label="Tühjenda kõik filtrid"
              bg="white"
              borderColor="gray.300"
              borderRadius="12px"
              borderWidth="1px"
              color="gray.600"
              disabled={!hasActiveFilters}
              h="44px"
              minW="44px"
              onClick={clearFilters}
              variant="ghost"
              w="44px"
              _hover={{ bg: '#ece7df', color: 'gray.900' }}
            >
              <ClearIcon />
            </IconButton>
          </Box>
        </Grid>

        {activeFilterChips.length > 0 && (
          <Box
            display={{ base: 'flex', md: 'none' }}
            flexWrap="wrap"
            gap="2"
            mb="4"
          >
            {activeFilterChips.map((chip) => (
              <FilterChip key={chip.label} onClear={chip.onClear}>
                {chip.label}
              </FilterChip>
            ))}
            <FilterChip onClear={clearFilters}>Kõik</FilterChip>
          </Box>
        )}

        <DialogRoot
          lazyMount
          onOpenChange={(details) => setIsFilterDialogOpen(details.open)}
          open={isFilterDialogOpen}
        >
          <Portal>
            <DialogBackdrop bg="blackAlpha.500" />
            <DialogPositioner
              alignItems="flex-end"
              display={{ base: 'flex', md: 'none' }}
              justifyContent="center"
              p="0"
            >
              <DialogContent
                bg="#f7f5f0"
                borderTopRadius="16px"
                maxW="100vw"
                p="4"
                w="100vw"
              >
                <Box alignItems="center" display="flex" justifyContent="space-between" mb="4">
                  <DialogTitle fontSize="lg" fontWeight="800">
                    Filtrid
                  </DialogTitle>
                  <DialogCloseTrigger asChild>
                    <CloseButton aria-label="Sulge filtrid" />
                  </DialogCloseTrigger>
                </Box>
                <Box display="grid" gap="4">
                  <Grid gap="3" templateColumns="1fr 1fr">
                    <FilterSelect
                      fieldProps={{
                        bg: '#fff3ea',
                        borderColor: '#d73c2c',
                        borderWidth: '2px',
                        color: '#7c1d16',
                        fontWeight: '900',
                      }}
                      label="Linn"
                      labelProps={{ color: '#a5271f' }}
                      onChange={(event) => {
                        setCity(event.target.value)
                        setCinema('all')
                      }}
                      value={city}
                    >
                      <option value="all">Kõik</option>
                      {cities.map((cityName) => (
                        <option key={cityName} value={cityName}>
                          {cityName}
                        </option>
                      ))}
                    </FilterSelect>

                    <FilterSelect
                      label="Kino"
                      onChange={(event) => setCinema(event.target.value)}
                      value={cinema}
                    >
                      <option value="all">Kõik</option>
                      {cinemas.map((cinemaName) => (
                        <option key={cinemaName} value={cinemaName}>
                          {cinemaName}
                        </option>
                      ))}
                    </FilterSelect>
                  </Grid>

                  <Grid gap="3" templateColumns="1fr 1fr 74px">
                    <FilterSelect
                      label="Keel"
                      onChange={(event) => setLanguage(normalizeLanguageFilter(event.target.value))}
                      value={language}
                    >
                      <option value="all">Kõik</option>
                      {languages.map((languageName) => (
                        <option key={languageName} value={languageName}>
                          {languageName}
                        </option>
                      ))}
                    </FilterSelect>

                    <FilterSelect
                      label="Vanusepiirang"
                      onChange={(event) => setAgeRating(normalizeAgeRatingFilter(event.target.value))}
                      value={ageRating}
                    >
                      <option value="all">Kõik</option>
                      {ageRatings.map((rating) => (
                        <option key={rating} value={rating}>
                          {rating}
                        </option>
                      ))}
                    </FilterSelect>

                    <FilterSelect
                      fieldPr="8"
                      indicatorInsetEnd="2.5"
                      label="IMDb"
                      onChange={(event) => setImdbRating(normalizeImdbRatingFilter(event.target.value))}
                      value={imdbRating}
                    >
                      <option value="all">Kõik</option>
                      {['9', '8', '7', '6', '5'].map((rating) => (
                        <option key={rating} value={rating}>
                          {rating}+
                        </option>
                      ))}
                    </FilterSelect>
                  </Grid>

                  <Box display="grid" gap="2" gridTemplateColumns="1fr 1fr" mt="3">
                    <Button
                      bg="white"
                      borderColor="gray.300"
                      borderRadius="12px"
                      borderWidth="1px"
                      disabled={!hasActiveFilters}
                      onClick={clearFilters}
                      variant="ghost"
                    >
                      Tühjenda
                    </Button>
                    <Button
                      bg="#d73c2c"
                      borderRadius="12px"
                      color="white"
                      fontWeight="800"
                      onClick={() => setIsFilterDialogOpen(false)}
                      _hover={{ bg: '#a5271f' }}
                    >
                      Valmis
                    </Button>
                  </Box>
                </Box>
              </DialogContent>
            </DialogPositioner>
          </Portal>
        </DialogRoot>

        {isLoading && (
          <Box bg="white" borderColor="gray.300" borderRadius="lg" borderWidth="1px" p="4">
            Laen seansse...
          </Box>
        )}
        {loadError && (
          <Box
            bg="white"
            borderColor="red.200"
            borderRadius="lg"
            borderWidth="1px"
            color="#a5271f"
            p="4"
          >
            Seansside laadimine ebaõnnestus.{' '}
            {loadError?.response?.data?.message || loadError.message}
          </Box>
        )}

        {!isLoading && !loadError && (
          <>
            <Box
              color="gray.600"
              display="flex"
              flexDirection="row"
              fontSize="sm"
              gap="3"
              justifyContent="space-between"
              mb="3.5"
            >
              <Text>{formatShowingCount(filteredShowings.length)}</Text>
              <Text textAlign="right">Vahemälu: {formatCacheTime(data.cacheUpdatedAt)}</Text>
            </Box>
            <Box aria-label="Seansid" as="section" display="flex" flexDirection="column" gap="2.5">
              {filteredShowings.map((showing) => (
                <Grid
                  alignItems="stretch"
                  as="article"
                  bg="white"
                  borderColor="gray.300"
                  borderRadius="lg"
                  borderWidth="1px"
                  key={showingKey(showing)}
                  overflow="hidden"
                  columnGap={{ lg: 3 }}
                  templateColumns={{
                    base: '88px minmax(0, 1fr)',
                    md: 'minmax(300px, 36vw) minmax(0, 1fr) auto',
                    lg: '160px 8px 72px minmax(220px, 1fr) 340px 210px 14px',
                  }}
                  templateRows={{ md: 'auto auto', lg: 'auto' }}
                >
                  <Box
                    gridColumn={{ base: '1 / -1', md: '1', lg: 'auto' }}
                    gridRow={{ md: '1 / 3', lg: 'auto' }}
                    aspectRatio={{ base: '16 / 9', md: '16 / 9', lg: 'auto' }}
                    h={{ base: 'auto', md: '100%', lg: '100%' }}
                    minH={{ lg: '90px' }}
                    overflow="hidden"
                    position="relative"
                    w="100%"
                  >
                    <Box
                      aria-label={`Ava suurem pilt: ${showing.title}`}
                      as="button"
                      cursor="zoom-in"
                      h="100%"
                      onClick={() =>
                        setSelectedImage({
                          src: showing.largePosterUrl || showing.posterUrl || '/favicon.svg',
                          title: showing.title,
                          originalTitle: showing.originalTitle,
                        })
                      }
                      type="button"
                      w="100%"
                      _focusVisible={{ outline: '3px solid', outlineColor: '#235789', outlineOffset: '-3px' }}
                    >
                      <Image
                        alt=""
                        aspectRatio="16 / 9"
                        h={{ base: '100%', md: '100%', lg: '100%' }}
                        loading="lazy"
                        objectFit="cover"
                        src={showing.posterUrl || '/favicon.svg'}
                        transition="transform 0.16s ease"
                        w="100%"
                        _hover={{ transform: 'scale(1.03)' }}
                      />
                    </Box>
                    {showing.trailerUrl && (
                      <Link
                        alignItems="center"
                        aria-label={`Vaata treilerit: ${showing.title}`}
                        bg="blackAlpha.700"
                        borderRadius="full"
                        bottom="2"
                        color="white"
                        display="flex"
                        fontSize="md"
                        fontWeight="900"
                        h="38px"
                        href={showing.trailerUrl}
                        justifyContent="center"
                        position="absolute"
                        right="2"
                        target="_blank"
                        textDecoration="none"
                        w="38px"
                        zIndex="1"
                        _hover={{ bg: '#d73c2c', color: 'white', textDecoration: 'none' }}
                        _focusVisible={{ outline: '3px solid', outlineColor: '#235789', outlineOffset: '2px' }}
                      >
                        ▶
                      </Link>
                    )}
                  </Box>
                  <Box
                    alignSelf="center"
                    as="time"
                    dateTime={showing.startsAt}
                    display="grid"
                    gap="0"
                    gridColumn={{ base: '1', md: '2', lg: '3' }}
                    gridRow={{ md: '1', lg: 'auto' }}
                    pl={{ base: 8, md: 8, lg: 0 }}
                    pr={{ base: 8, md: 8, lg: 6 }}
                    pb={{ base: 4, md: 3, lg: 2.5 }}
                    pt={{ base: 23, md: 8, lg: 2.5 }}
                  >
                    <Text as="strong" fontSize="2xl" lineHeight="1">
                      {formatTime(showing.startsAt)}
                    </Text>
                    <Text color="gray.600" fontSize="sm">
                      {formatDate(showing.startsAt)}
                    </Text>
                  </Box>
                  <Box
                    alignSelf="center"
                    gridColumn={{ base: '2', md: '2', lg: '4' }}
                    gridRow={{ md: '1', lg: 'auto' }}
                    minW="0"
                    pl={{ base: 8, md: '132px', lg: 0 }}
                    pr={{ base: 8, md: 8, lg: 0 }}
                    pb={{ base: 4, md: 3, lg: 2.5 }}
                    pt={{ base: 23, md: 8, lg: 2.5 }}
                  >
                    <Heading as="h2" fontSize="lg" lineHeight="1.18">
                      <Box
                        aria-label={`Filtreeri filmi järgi: ${showing.title}`}
                        as="button"
                        onClick={() => setSearch(showing.title)}
                        type="button"
                        {...inlineFilterStyles()}
                      >
                        {showing.title}
                      </Box>
                      {formatTitleSuffix(showing.format)}
                      <Box as="span" display="inline-block" w="2.5" />
                      <ImdbRatingInline rating={showing.imdbRating} url={showing.imdbUrl} />
                    </Heading>
                    {showing.originalTitle && (
                      <Box
                        color="gray.600"
                        display="grid"
                        fontSize="sm"
                        gap="0.5"
                        mt="0.5"
                      >
                        <Text>{showing.originalTitle}</Text>
                      </Box>
                    )}
                  </Box>
                  <Grid
                    alignSelf="center"
                    gap={{ base: 4, md: 6, lg: 7 }}
                    gridColumn={{ base: '1 / -1', md: '2', lg: '5' }}
                    gridRow={{ md: '2', lg: 'auto' }}
                    px={{ base: 8, md: 8, lg: 0 }}
                    pb={{ base: 0, md: 8, lg: 2.5 }}
                    pt={{ base: 0, md: 3, lg: 2.5 }}
                    templateColumns={{ base: '1fr 1fr', md: 'minmax(170px, 1.2fr) minmax(0, 1fr)' }}
                  >
                    <Box>
                      <Text fontSize="sm">
                        <Box
                          aria-label={`Filtreeri kino järgi: ${showing.cinema}`}
                          as="button"
                          fontWeight="700"
                          onClick={() => setCinema(showing.cinema)}
                          type="button"
                          {...metadataFilterStyles}
                        >
                          {showing.cinema}
                        </Box>
                      </Text>
                      {(showing.hall || hasSeatInfo(showing)) && (
                        <Text color="gray.600" fontSize="sm" mt="0">
                          {showing.hall}
                          {hasSeatInfo(showing) ? ` (${formatSeats(showing)})` : ''}
                        </Text>
                      )}
                    </Box>
                    {(showing.language || showing.subtitles?.length > 0) && (
                      <Box>
                        {showing.language && (
                          <Text fontSize="sm">
                            Keel:{' '}
                            <Box
                              aria-label={`Filtreeri keele järgi: ${showing.language}`}
                              as="button"
                              onClick={() => setLanguage(normalizeLanguageFilter(showing.language))}
                              type="button"
                              {...metadataFilterStyles}
                            >
                              {showing.language}
                            </Box>
                          </Text>
                        )}
                        {showing.subtitles?.length > 0 && (
                          <Text color="gray.600" fontSize="sm" mt="0" whiteSpace="nowrap">
                            Subtiitrid: {showing.subtitles.join(', ')}
                          </Text>
                        )}
                      </Box>
                    )}
                  </Grid>
                  <Box
                    alignItems="center"
                    alignSelf={{ base: 'center', md: 'stretch', lg: 'center' }}
                    display={{ base: 'grid', md: 'grid', lg: 'flex' }}
                    gap={{ base: 5, md: 4, lg: 5 }}
                    gridColumn={{ base: '1 / -1', md: '3', lg: '6' }}
                    gridRow={{ md: '1 / 3', lg: 'auto' }}
                    justifyContent={{ base: 'stretch', lg: 'flex-end' }}
                    justifyItems={{ base: 'stretch', md: 'end', lg: 'end' }}
                    px={{ base: 8, md: 8, lg: 0 }}
                    pb={{ base: 23, md: 8, lg: 2.5 }}
                    pt={{ base: 4, md: 8, lg: 2.5 }}
                    templateColumns={{ base: '1fr 1fr', md: 'auto', lg: 'none' }}
                    templateRows={{ md: 'auto 1fr', lg: 'none' }}
                    w="100%"
                  >
                    {showing.ageRating && (
                      <Badge
                        as="button"
                        borderColor="gray.300"
                        borderRadius="full"
                        borderWidth="1px"
                        color="#a5271f"
                        cursor="pointer"
                        fontSize="xs"
                        fontWeight="800"
                        gridColumn={{ base: '1', md: '1', lg: 'auto' }}
                        gridRow={{ md: '1', lg: 'auto' }}
                        onClick={() => setAgeRating(normalizeAgeRatingFilter(showing.ageRating))}
                        px="1.5"
                        py="0.5"
                        type="button"
                        whiteSpace="nowrap"
                        justifySelf={{ base: 'start', md: 'end', lg: 'start' }}
                        variant="outline"
                        _hover={{ bg: '#f7f5f0', borderColor: '#a5271f' }}
                      >
                        {showing.ageRating}
                      </Badge>
                    )}
                    <Button
                      asChild
                      bg="#d73c2c"
                      borderRadius="12px"
                      color="white"
                      fontWeight="800"
                      alignSelf={{ md: 'end', lg: 'auto' }}
                      gridColumn={{ base: '2', md: '1', lg: 'auto' }}
                      gridRow={{ md: '2', lg: 'auto' }}
                      justifySelf="end"
                      minH="38px"
                      px="3.5"
                      _hover={{ bg: '#a5271f' }}
                    >
                      <Link href={showing.bookingUrl} target="_blank">
                        Osta pilet
                      </Link>
                    </Button>
                  </Box>
                </Grid>
              ))}
            </Box>
          </>
        )}
      </Box>

      <DialogRoot
        lazyMount
        onOpenChange={(details) => {
          if (!details.open) {
            setSelectedImage(null)
          }
        }}
        open={Boolean(selectedImage)}
      >
        <Portal>
          <DialogBackdrop bg="blackAlpha.800" />
          <DialogPositioner
            alignItems="center"
            display="flex"
            justifyContent="center"
            p="0"
          >
            <DialogContent
              bg="black"
              borderRadius={{ base: 0, md: 'lg' }}
              display="inline-block"
              maxH={{ base: '100svh', md: '94vh', lg: '90vh' }}
              maxW={{ base: '100vw', md: '94vw', lg: '96vw' }}
              overflow="hidden"
              p="0"
              w="auto"
            >
              <Box
                alignItems="flex-start"
                bg="linear-gradient(rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0))"
                color="white"
                display="flex"
                gap="4"
                justifyContent="space-between"
                left="0"
                p="4"
                pb="10"
                position="absolute"
                right="0"
                top="0"
                zIndex="1"
              >
                <Box minW="0">
                  <DialogTitle fontSize="lg" fontWeight="800">
                    {selectedImage?.title}
                  </DialogTitle>
                  {selectedImage?.originalTitle && (
                    <Text color="whiteAlpha.800" fontSize="sm" mt="1">
                      {selectedImage.originalTitle}
                    </Text>
                  )}
                </Box>
                <DialogCloseTrigger asChild>
                  <CloseButton
                    aria-label="Sulge pilt"
                    color="white"
                    flex="0 0 auto"
                    _hover={{ bg: 'whiteAlpha.300' }}
                  />
                </DialogCloseTrigger>
              </Box>
              <Image
                alt=""
                display="block"
                maxH={{ base: '100svh', md: '94vh', lg: '90vh' }}
                maxW={{ base: '100vw', md: '94vw', lg: '96vw' }}
                objectFit="contain"
                src={selectedImage?.src}
                w="auto"
              />
            </DialogContent>
          </DialogPositioner>
        </Portal>
      </DialogRoot>
    </Box>
  )
}

export default App
