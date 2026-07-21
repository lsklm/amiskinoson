// @ts-nocheck
import { useEffect, useState } from 'react'
import { Badge, Box, Button, Grid, Heading, Image, Link, Text } from '@chakra-ui/react'
import { ImdbRatingInline } from './ImdbRatingInline'
import {
  formatDate,
  formatShowingCount,
  formatTime,
  formatTitleSuffix,
  inlineFilterStyles,
  isSameMovieTitle,
  metadataFilterStyles,
  normalizeAgeRatingFilter,
  normalizeLanguageFilter,
  officialCinemaDetails,
  showingKey,
  thumbnailSrcSet,
} from '../utils/cinema'

export function MovieGroupCard({
  group,
  dateKey,
  description,
  descriptionSource,
  translationStatus,
  imageFetchPriority = 'auto',
  imageLoading = 'lazy',
  cinemaLinksEnabled = false,
  isDescriptionLoading = false,
  isExpanded,
  onAgeRating,
  onCinema,
  onImageSelect,
  onLanguage,
  onSearch,
  onToggle,
  toggleEnabled = true,
  titleLinkEnabled = true,
}) {
  const movie = group.movie
  const usesDescriptionLayout = Boolean(description || isDescriptionLoading)
  const [translationDotCount, setTranslationDotCount] = useState(1)
  const showOriginalTitle = movie.originalTitle && !isSameMovieTitle(movie.title, movie.originalTitle)
  const thumbnailUrl = movie.posterUrl || movie.largePosterUrl || '/favicon.svg'

  useEffect(() => {
    if (translationStatus !== 'pending') {
      setTranslationDotCount(1)
      return undefined
    }

    const intervalId = window.setInterval(() => {
      setTranslationDotCount((current) => (current >= 3 ? 1 : current + 1))
    }, 500)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [translationStatus])

  function renderCinemaName(showing) {
    const cinemaUrl = officialCinemaDetails[showing.cinema]?.scheduleUrl(dateKey)

    if (cinemaLinksEnabled && cinemaUrl) {
      return (
        <Link
          aria-label={`Ava kino ametlik kava: ${showing.cinema}`}
          href={cinemaUrl}
          target="_blank"
          {...metadataFilterStyles}
        >
          {showing.cinema}{' '}
          <Box as="span" aria-hidden="true">
            ↗
          </Box>
        </Link>
      )
    }

    return (
      <Box
        aria-label={`Filtreeri kino järgi: ${showing.cinema}`}
        as="button"
        onClick={() => onCinema(showing.cinema)}
        type="button"
        {...metadataFilterStyles}
      >
        {showing.cinema}
      </Box>
    )
  }

  return (
    <Box
      as="article"
      bg="white"
      borderColor="gray.300"
      borderRadius="lg"
      borderWidth="1px"
      contentVisibility="auto"
      containIntrinsicSize={{ base: '360px', md: '190px', lg: '128px' }}
      overflow="hidden"
    >
      <Grid
        alignItems="stretch"
        templateColumns={{
          base: '1fr',
          md: '220px minmax(0, 1fr)',
          lg: '180px minmax(0, 1fr) 250px',
        }}
      >
        <Box
          aspectRatio="16 / 9"
          gridColumn={{ md: '1', lg: 'auto' }}
          gridRow={{ md: '1 / span 2', lg: 'auto' }}
          overflow="hidden"
          position="relative"
          w="100%"
        >
          <Box
            aria-label={`Ava suurem pilt: ${movie.title}`}
            as="button"
            cursor="zoom-in"
            h="100%"
            onClick={() =>
              onImageSelect({
                src: movie.largePosterUrl || movie.posterUrl || '/favicon.svg',
                title: movie.title,
                originalTitle: showOriginalTitle ? movie.originalTitle : null,
              })
            }
            overflow="hidden"
            position="relative"
            type="button"
            w="100%"
            _focusVisible={{ outline: '3px solid', outlineColor: '#0d9488', outlineOffset: '-3px' }}
          >
            <Box as="picture" display="block" h="100%" inset="0" position="absolute" w="100%">
              <Image
                alt=""
                aspectRatio="16 / 9"
                decoding="async"
                fetchPriority={imageFetchPriority}
                h="100%"
                loading={imageLoading}
                objectFit="cover"
                objectPosition="center"
                sizes="(max-width: 54.99em) 100vw, (max-width: 69.99em) 220px, 180px"
                src={thumbnailUrl}
                srcSet={thumbnailSrcSet(thumbnailUrl)}
                transition="transform 0.16s ease"
                w="100%"
                _hover={{ transform: 'scale(1.03)' }}
              />
            </Box>
          </Box>
          {movie.trailerUrl && (
            <Link
              alignItems="center"
              aria-label={`Vaata treilerit: ${movie.title}`}
              bg="blackAlpha.700"
              borderRadius="full"
              bottom="2"
              color="white"
              display="flex"
              fontSize="md"
              fontWeight="900"
              h="38px"
              href={movie.trailerUrl}
              justifyContent="center"
              position="absolute"
              right="2"
              target="_blank"
              textDecoration="none"
              w="38px"
              zIndex="1"
              _hover={{ bg: '#0f9f6e', color: 'white', textDecoration: 'none' }}
            >
              ▶
            </Link>
          )}
        </Box>

        <Box
          alignSelf="center"
          gridColumn={{ md: '2', lg: usesDescriptionLayout && !toggleEnabled ? '2 / -1' : 'auto' }}
          minW="0"
          py={{ base: 3.5, md: 6 }}
          px={{ base: 5, md: 6 }}
        >
          <Grid
            alignItems="center"
            columnGap={{ base: 3, md: usesDescriptionLayout ? 8 : 5, lg: usesDescriptionLayout ? 10 : 5 }}
            rowGap={{ base: usesDescriptionLayout ? 3 : 1, md: 5 }}
            templateColumns={{
              base: toggleEnabled
                ? 'minmax(0, 1fr) max-content'
                : 'minmax(0, 1fr) max-content',
              md: usesDescriptionLayout
                ? {
                    md: 'minmax(0, 1fr) max-content',
                    xl: 'minmax(220px, max-content) minmax(0, 1fr) max-content',
                  }
                : 'minmax(0, 1.5fr) minmax(120px, 0.65fr) minmax(130px, 0.8fr)',
            }}
          >
            <Box
              gridColumn={{ base: '1', md: '1', xl: 'auto' }}
              gridRow={{ base: usesDescriptionLayout ? '1' : 'auto', md: usesDescriptionLayout ? '1' : 'auto', xl: 'auto' }}
              minW="0"
            >
              <Heading as="h2" fontSize="lg" lineHeight="1.18">
                {titleLinkEnabled ? (
                  <Box
                    aria-label={`Filtreeri filmi järgi: ${movie.title}`}
                    as="button"
                    onClick={() => onSearch(movie.title, group.key)}
                    type="button"
                    {...inlineFilterStyles()}
                  >
                    {movie.title}
                  </Box>
                ) : (
                  movie.title
                )}
                {formatTitleSuffix(movie.format)}
                <Box as="span" display="inline-block" w="2.5" />
                <ImdbRatingInline rating={movie.imdbRating} url={movie.imdbUrl} />
              </Heading>
              {showOriginalTitle && (
                <Text color="gray.600" fontSize="sm" mt="0.5">
                  {movie.originalTitle}
                </Text>
              )}
            </Box>
            <Box
              color="gray.700"
              display={usesDescriptionLayout ? 'block' : 'none'}
              fontSize="sm"
              gridColumn={{ base: '1 / -1', md: '1 / -1', xl: 'auto' }}
              gridRow={{ base: '2', md: '2', xl: 'auto' }}
              lineHeight="1.45"
              minW="0"
            >
              <Text>
                {isDescriptionLoading ? 'Laen kirjeldust...' : description}
                {description && descriptionSource && (
                  <Box as="span" color="gray.500">
                    {' '}
                    ({descriptionSource})
                  </Box>
                )}
                {description && translationStatus === 'pending' && (
                  <Box color="gray.500" mt="1">
                    Tõlgin eesti keelde{'.'.repeat(translationDotCount)}
                  </Box>
                )}
                {description && translationStatus === 'failed' && (
                  <Box color="gray.500" mt="1">
                    Tõlge eesti keelde ebaõnnestus.
                  </Box>
                )}
              </Text>
            </Box>
            {!usesDescriptionLayout && (
              <Box
                color="gray.600"
                display={{ base: 'none', md: 'block' }}
                fontSize="sm"
                lineHeight="1.35"
                minW="0"
                textAlign={toggleEnabled ? 'right' : 'left'}
                whiteSpace={{ base: 'nowrap', md: 'normal' }}
              >
                <Text>
                  {formatShowingCount(group.showings.length)}, {group.cinemas.length} kino
                </Text>
              </Box>
            )}
            <Box
              color="gray.600"
              fontSize="sm"
              gridColumn={{ base: '2', md: usesDescriptionLayout ? '2' : 'auto', xl: 'auto' }}
              gridRow={{ base: usesDescriptionLayout ? '1' : 'auto', md: usesDescriptionLayout ? '1' : 'auto', xl: 'auto' }}
              lineHeight="1.35"
              minW="0"
              overflowWrap="anywhere"
              textAlign={{ base: 'right', md: usesDescriptionLayout || toggleEnabled ? 'right' : 'left' }}
              whiteSpace={{ base: 'nowrap', md: 'normal' }}
            >
              {group.languages.length > 0 && (
                <Text>
                  Keel:{' '}
                  {group.languages.map((movieLanguage, index) => (
                    <Box as="span" key={movieLanguage}>
                      {index > 0 && ', '}
                      <Box
                        aria-label={`Filtreeri keele järgi: ${movieLanguage}`}
                        as="button"
                        onClick={() => onLanguage(normalizeLanguageFilter(movieLanguage))}
                        type="button"
                        {...metadataFilterStyles}
                      >
                        {movieLanguage}
                      </Box>
                    </Box>
                  ))}
                </Text>
              )}
              <Text display={{ base: 'block', md: usesDescriptionLayout ? 'block' : 'none' }}>
                {formatShowingCount(group.showings.length)}, {group.cinemas.length} kino
              </Text>
              {movie.ageRating && (
                <Badge
                  as="button"
                  borderColor="#087553"
                  borderRadius="full"
                  borderWidth="1px"
                  color="#087553"
                  cursor="pointer"
                  display={{ base: toggleEnabled ? 'none' : 'inline-flex', md: 'none' }}
                  fontSize="xs"
                  fontWeight="800"
                  mt="1"
                  onClick={() => onAgeRating(normalizeAgeRatingFilter(movie.ageRating))}
                  px="1.5"
                  py="0.5"
                  type="button"
                  variant="outline"
                  whiteSpace="nowrap"
                  _hover={{ bg: '#f5fbf8', borderColor: '#087553' }}
                >
                  {movie.ageRating}
                </Badge>
              )}
              {movie.ageRating && usesDescriptionLayout && (
                <Badge
                  as="button"
                  borderColor="#087553"
                  borderRadius="full"
                  borderWidth="1px"
                  color="#087553"
                  cursor="pointer"
                  display={{ base: 'none', md: 'inline-flex' }}
                  fontSize="xs"
                  fontWeight="800"
                  mt="1.5"
                  onClick={() => onAgeRating(normalizeAgeRatingFilter(movie.ageRating))}
                  px="1.5"
                  py="0.5"
                  type="button"
                  variant="outline"
                  whiteSpace="nowrap"
                  _hover={{ bg: '#f5fbf8', borderColor: '#087553' }}
                >
                  {movie.ageRating}
                </Badge>
              )}
            </Box>
          </Grid>
        </Box>

        <Box
          alignItems="center"
          alignSelf="center"
          columnGap={{ base: 3, md: 3, lg: 6 }}
          display={{
            base: toggleEnabled ? 'grid' : 'none',
            md: usesDescriptionLayout && !toggleEnabled ? 'none' : 'grid',
          }}
          gridColumn={{ md: '2', lg: 'auto' }}
          gridTemplateColumns={{ base: 'auto 1fr', md: 'auto 1fr', lg: 'max-content max-content' }}
          justifyContent={{ lg: 'end' }}
          justifyItems={{ base: 'stretch', md: 'stretch', lg: 'end' }}
          p={{ base: 5, md: 6 }}
          pt={{ base: 0, md: 0, lg: 6 }}
          rowGap="3"
        >
          {movie.ageRating && toggleEnabled && (
            <Badge
              as="button"
              borderColor="#087553"
              borderRadius="full"
              borderWidth="1px"
              color="#087553"
              cursor="pointer"
              display={{ base: 'inline-flex', md: 'none' }}
              fontSize="xs"
              fontWeight="800"
              gridColumn="1"
              justifySelf="start"
              onClick={() => onAgeRating(normalizeAgeRatingFilter(movie.ageRating))}
              px="1.5"
              py="0.5"
              type="button"
              variant="outline"
              whiteSpace="nowrap"
              _hover={{ bg: '#f5fbf8', borderColor: '#087553' }}
            >
              {movie.ageRating}
            </Badge>
          )}
          {movie.ageRating && !usesDescriptionLayout && (
            <Badge
              as="button"
              borderColor="#087553"
              borderRadius="full"
              borderWidth="1px"
              color="#087553"
              cursor="pointer"
              display={{ base: 'none', md: 'inline-flex' }}
              fontSize="xs"
              fontWeight="800"
              justifySelf={{ base: 'start', md: 'start', lg: 'end' }}
              onClick={() => onAgeRating(normalizeAgeRatingFilter(movie.ageRating))}
              px="1.5"
              py="0.5"
              type="button"
              variant="outline"
              whiteSpace="nowrap"
              _hover={{ bg: '#f5fbf8', borderColor: '#087553' }}
            >
              {movie.ageRating}
            </Badge>
          )}
          {toggleEnabled && (
            <Button
              bg={isExpanded ? '#0f766e' : '#087553'}
              borderRadius="12px"
              color="white"
              fontWeight="800"
              gridColumn={{
                base: movie.ageRating ? '2' : '1 / -1',
                md: movie.ageRating && !usesDescriptionLayout ? '2' : '1 / -1',
                lg: movie.ageRating && !usesDescriptionLayout ? '2' : '1 / -1',
              }}
              justifySelf="end"
              onClick={onToggle}
              px="3.5"
              _hover={{ bg: '#064e3b' }}
            >
              {isExpanded ? 'Peida seansid' : 'Näita seansse'}
            </Button>
          )}
        </Box>
      </Grid>

      {isExpanded && (
        <Box borderTopColor="gray.200" borderTopWidth="1px" p={{ base: 4, md: 5 }}>
          <Grid gap="2">
            {group.showings.map((showing) => (
              <Grid
                alignItems="center"
                bg="#f4fffb"
                borderColor="gray.200"
                borderRadius="12px"
                borderWidth="1px"
                gap="3"
                key={showingKey(showing)}
                p="3"
                templateColumns={{
                  base: '74px minmax(0, 1fr) auto',
                  md: '82px minmax(180px, 1.2fr) minmax(180px, 1fr) auto',
                  lg: '82px minmax(180px, 1.2fr) minmax(110px, 0.55fr) minmax(190px, 1fr) auto',
                }}
              >
                <Box as="time" dateTime={showing.startsAt}>
                  <Text as="strong" fontSize="lg" lineHeight="1">
                    {formatTime(showing.startsAt)}
                  </Text>
                  <Text color="gray.600" fontSize="xs">
                    {formatDate(showing.startsAt)}
                  </Text>
                </Box>
                <Box minW="0">
                  <Text fontSize="sm">
                    {renderCinemaName(showing)}
                  </Text>
                  {showing.hall && (
                    <Text color="gray.600" fontSize="sm">
                      {showing.hall}
                    </Text>
                  )}
                  <Box display={{ base: 'block', md: 'none' }} mt="1">
                    {showing.language && (
                      <Text color="gray.600" fontSize="sm">
                        Keel:{' '}
                        <Box
                          aria-label={`Filtreeri keele järgi: ${showing.language}`}
                          as="button"
                          onClick={() => onLanguage(normalizeLanguageFilter(showing.language))}
                          type="button"
                          {...metadataFilterStyles}
                        >
                          {showing.language}
                        </Box>
                      </Text>
                    )}
                    {showing.subtitles?.length > 0 && (
                      <Text color="gray.600" fontSize="sm">
                        Subtiitrid: {showing.subtitles.join(', ')}
                      </Text>
                    )}
                  </Box>
                </Box>
                <Box display={{ base: 'none', md: 'block' }} minW="0">
                  {showing.language && (
                    <Text fontSize="sm">
                      Keel:{' '}
                      <Box
                        aria-label={`Filtreeri keele järgi: ${showing.language}`}
                        as="button"
                        onClick={() => onLanguage(normalizeLanguageFilter(showing.language))}
                        type="button"
                        {...metadataFilterStyles}
                      >
                        {showing.language}
                      </Box>
                    </Text>
                  )}
                  {showing.subtitles?.length > 0 && (
                    <Text color="gray.600" display={{ lg: 'none' }} fontSize="sm" whiteSpace="nowrap">
                      Subtiitrid: {showing.subtitles.join(', ')}
                    </Text>
                  )}
                </Box>
                <Box display={{ base: 'none', lg: 'block' }} minW="0">
                  {showing.subtitles?.length > 0 && (
                    <Text color="gray.600" fontSize="sm" whiteSpace="nowrap">
                      Subtiitrid: {showing.subtitles.join(', ')}
                    </Text>
                  )}
                </Box>
                <Button
                  asChild
                  bg="#087553"
                  borderRadius="12px"
                  color="white"
                  fontWeight="800"
                  justifySelf="end"
                  minH="36px"
                  px="3"
                  _hover={{ bg: '#064e3b' }}
                >
                  <Link href={showing.bookingUrl} target="_blank">
                    Osta pilet
                  </Link>
                </Button>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
    </Box>
  )
}
