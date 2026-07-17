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
const emptyShowings = []

function getUrlFilters() {
  const params = new URLSearchParams(window.location.search)
  const pathDate = window.location.pathname.replace(/^\/+|\/+$/g, '')
  const queryDate = params.get('date')
  const date = pathDate === 'homme' || queryDate === 'tomorrow' ? 'tomorrow' : 'today'

  return {
    date,
    search: params.get('otsi') ?? params.get('q') ?? '',
    cinema: params.get('cinema') ?? 'all',
    language: params.get('keel') ?? params.get('language') ?? 'all',
    ageRating: params.get('vanus') ?? params.get('rating') ?? 'all',
  }
}

function buildFilterUrl({ selectedDate, search, cinema, language, ageRating }) {
  const params = new URLSearchParams()
  const trimmedSearch = search.trim()
  const path = selectedDate === 'tomorrow' ? '/homme' : '/'

  if (trimmedSearch) {
    params.set('otsi', trimmedSearch)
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

  const query = params.toString()
  return `${path}${query ? `?${query}` : ''}${window.location.hash}`
}

function formatDate(value) {
  return dateFormatter.format(new Date(value))
}

function formatTime(value) {
  return timeFormatter.format(new Date(value))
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

function FilterSelect({ label, value, onChange, children }) {
  return (
    <FieldRoot gap="1.5" w="100%">
      <FieldLabel color="gray.600" fontSize="xs" fontWeight="800" textTransform="uppercase">
        {label}
      </FieldLabel>
      <NativeSelect.Root w="100%">
        <NativeSelect.Field
          bg="white"
          borderColor="gray.300"
          borderRadius="md"
          color="gray.900"
          minH="44px"
          onChange={onChange}
          pr="12"
          value={value}
        >
          {children}
        </NativeSelect.Field>
        <NativeSelect.Indicator insetEnd="4" />
      </NativeSelect.Root>
    </FieldRoot>
  )
}

function App() {
  const [selectedDate, setSelectedDate] = useState(() => getUrlFilters().date)
  const [search, setSearch] = useState(() => getUrlFilters().search)
  const [cinema, setCinema] = useState(() => getUrlFilters().cinema)
  const [language, setLanguage] = useState(() => getUrlFilters().language)
  const [ageRating, setAgeRating] = useState(() => getUrlFilters().ageRating)
  const [selectedImage, setSelectedImage] = useState(null)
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
      const freshData = await getShowings({ date, refresh: true })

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
    const nextUrl = buildFilterUrl({ selectedDate, search, cinema, language, ageRating })
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }, [ageRating, cinema, language, search, selectedDate])

  useEffect(() => {
    function handlePopState() {
      const filters = getUrlFilters()

      setSelectedDate(filters.date)
      setSearch(filters.search)
      setCinema(filters.cinema)
      setLanguage(filters.language)
      setAgeRating(filters.ageRating)
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const showings = data?.showings ?? emptyShowings
  const cinemas = useMemo(
    () => [...new Set(showings.map((showing) => showing.cinema).filter(Boolean))],
    [showings],
  )
  const languages = useMemo(
    () => [...new Set(showings.map((showing) => showing.language).filter(Boolean))],
    [showings],
  )
  const ageRatings = useMemo(
    () => [...new Set(showings.map((showing) => showing.ageRating).filter(Boolean))],
    [showings],
  )
  const filteredShowings = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return showings.filter((showing) => {
      const matchesCinema = cinema === 'all' || showing.cinema === cinema
      const matchesLanguage = language === 'all' || showing.language === language
      const matchesAgeRating = ageRating === 'all' || showing.ageRating === ageRating
      const matchesSearch =
        !normalizedSearch ||
        showing.title.toLowerCase().includes(normalizedSearch) ||
        showing.originalTitle?.toLowerCase().includes(normalizedSearch)

      return matchesCinema && matchesLanguage && matchesAgeRating && matchesSearch
    })
  }, [ageRating, cinema, language, search, showings])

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
            base: 'repeat(2, minmax(0, 1fr))',
            lg: 'minmax(190px, 0.9fr) minmax(280px, 2fr) repeat(3, minmax(150px, 1fr))',
          }}
        >
          <FieldRoot gap="1.5" gridColumn={{ base: '1 / -1', lg: 'auto' }} w="100%">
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
                  borderRadius="md"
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
          <FieldRoot gap="1.5" w="100%">
            <FieldLabel color="gray.600" fontSize="xs" fontWeight="800" textTransform="uppercase">
              Otsing
            </FieldLabel>
            <Box position="relative" w="100%">
              <Input
                bg="white"
                borderColor="gray.300"
                borderRadius="md"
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

          <FilterSelect
            label="Kino"
            onChange={(event) => setCinema(event.target.value)}
            value={cinema}
          >
            <option value="all">Kõik kinod</option>
            {cinemas.map((cinemaName) => (
              <option key={cinemaName} value={cinemaName}>
                {cinemaName}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            label="Keel"
            onChange={(event) => setLanguage(event.target.value)}
            value={language}
          >
            <option value="all">Kõik keeled</option>
            {languages.map((languageName) => (
              <option key={languageName} value={languageName}>
                {languageName}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            label="Vanusepiirang"
            onChange={(event) => setAgeRating(event.target.value)}
            value={ageRating}
          >
            <option value="all">Kõik piirangud</option>
            {ageRatings.map((rating) => (
              <option key={rating} value={rating}>
                {rating}
              </option>
            ))}
          </FilterSelect>
        </Grid>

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
              <Text textAlign="right">Vahemälu: {data.cache === 'hit' ? 'kasutusel' : 'uuendatud'}</Text>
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
                  templateColumns={{
                    base: '88px minmax(0, 1fr)',
                    md: 'minmax(300px, 36vw) minmax(0, 1fr) auto',
                    lg: '160px 88px minmax(220px, 1.35fr) minmax(280px, 1.65fr) auto',
                  }}
                  templateRows={{ md: 'auto auto', lg: 'auto' }}
                >
                  <Box
                    aria-label={`Ava suurem pilt: ${showing.title}`}
                    as="button"
                    cursor="zoom-in"
                    gridColumn={{ base: '1 / -1', md: '1', lg: 'auto' }}
                    gridRow={{ md: '1 / 3', lg: 'auto' }}
                    aspectRatio={{ base: '16 / 9', md: '16 / 9', lg: 'auto' }}
                    h={{ base: 'auto', md: '100%', lg: '100%' }}
                    minH={{ lg: '90px' }}
                    onClick={() =>
                      setSelectedImage({
                        src: showing.largePosterUrl || showing.posterUrl || '/favicon.svg',
                        title: showing.title,
                        originalTitle: showing.originalTitle,
                      })
                    }
                    overflow="hidden"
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
                  <Box
                    alignSelf="center"
                    as="time"
                    dateTime={showing.startsAt}
                    display="grid"
                    gap="0"
                    gridColumn={{ base: '1', md: '2', lg: 'auto' }}
                    gridRow={{ md: '1', lg: 'auto' }}
                    px={{ base: 8, md: 8, lg: 6 }}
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
                    gridColumn={{ base: '2', md: '2', lg: 'auto' }}
                    gridRow={{ md: '1', lg: 'auto' }}
                    minW="0"
                    pl={{ base: 8, md: '132px', lg: 4 }}
                    pr={{ base: 8, md: 8, lg: 4 }}
                    pb={{ base: 4, md: 3, lg: 2.5 }}
                    pt={{ base: 23, md: 8, lg: 2.5 }}
                  >
                    <Heading as="h2" fontSize="lg" lineHeight="1.18">
                      {showing.title}
                      {formatTitleSuffix(showing.format)}
                    </Heading>
                    {showing.originalTitle && (
                      <Text color="gray.600" fontSize="sm" mt="0.5">
                        {showing.originalTitle}
                      </Text>
                    )}
                  </Box>
                  <Grid
                    alignSelf="center"
                    gap={{ base: 4, md: 6, lg: 7 }}
                    gridColumn={{ base: '1 / -1', md: '2', lg: 'auto' }}
                    gridRow={{ md: '2', lg: 'auto' }}
                    px={{ base: 8, md: 8, lg: 4 }}
                    pb={{ base: 0, md: 8, lg: 2.5 }}
                    pt={{ base: 0, md: 3, lg: 2.5 }}
                    templateColumns={{ base: '1fr 1fr', md: 'minmax(170px, 1.2fr) minmax(0, 1fr)' }}
                  >
                    <Box>
                      <Text fontSize="sm">{showing.cinema}</Text>
                      {(showing.hall || hasSeatInfo(showing)) && (
                        <Text color="gray.600" fontSize="sm" mt="0">
                          {showing.hall}
                          {hasSeatInfo(showing) ? ` (${formatSeats(showing)})` : ''}
                        </Text>
                      )}
                    </Box>
                    {(showing.language || showing.subtitles?.length > 0) && (
                      <Box>
                        {showing.language && <Text fontSize="sm">Keel: {showing.language}</Text>}
                        {showing.subtitles?.length > 0 && (
                          <Text color="gray.600" fontSize="sm" mt="0">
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
                    gap={{ base: 5, md: 4, lg: 2.5 }}
                    gridColumn={{ base: '1 / -1', md: '3', lg: 'auto' }}
                    gridRow={{ md: '1 / 3', lg: 'auto' }}
                    justifyContent={{ base: 'stretch', lg: 'flex-end' }}
                    justifyItems={{ base: 'stretch', md: 'end', lg: 'end' }}
                    px={{ base: 8, md: 8, lg: 6 }}
                    pb={{ base: 23, md: 8, lg: 2.5 }}
                    pt={{ base: 4, md: 8, lg: 2.5 }}
                    templateColumns={{ base: '1fr 1fr', md: 'auto', lg: 'none' }}
                    templateRows={{ md: 'auto 1fr', lg: 'none' }}
                  >
                    {showing.ageRating && (
                      <Badge
                        borderColor="gray.300"
                        borderRadius="full"
                        borderWidth="1px"
                        color="#a5271f"
                        fontWeight="800"
                        gridColumn={{ base: '1', md: '1', lg: 'auto' }}
                        gridRow={{ md: '1', lg: 'auto' }}
                        px="2"
                        py="1"
                        justifySelf={{ base: 'start', md: 'end', lg: 'start' }}
                        variant="outline"
                      >
                        {showing.ageRating}
                      </Badge>
                    )}
                    <Button
                      asChild
                      bg="#d73c2c"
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
