// @ts-nocheck
import { Badge, Box, Button, Grid, Heading, Image, Link, Text } from '@chakra-ui/react'
import { ImdbRatingInline } from './ImdbRatingInline'
import {
  formatDate,
  formatTime,
  formatTitleSuffix,
  inlineFilterStyles,
  isSameMovieTitle,
  metadataFilterStyles,
  normalizeAgeRatingFilter,
  normalizeLanguageFilter,
  showingKey,
  thumbnailSrcSet,
} from '../utils/cinema'

export function ShowingCard({
  imageFetchPriority = 'auto',
  imageLoading = 'lazy',
  showing,
  preferredMetadata,
  onAgeRating,
  onCinema,
  onImageSelect,
  onLanguage,
  onSearch,
}) {
  const displayTitle = preferredMetadata?.title || showing.title
  const displayOriginalTitle = preferredMetadata?.originalTitle || showing.originalTitle
  const showOriginalTitle = displayOriginalTitle && !isSameMovieTitle(displayTitle, displayOriginalTitle)
  const displayImdbRating = preferredMetadata?.imdbRating ?? showing.imdbRating
  const displayImdbUrl = preferredMetadata?.imdbUrl || showing.imdbUrl
  const posterUrl = preferredMetadata?.posterUrl || showing.posterUrl
  const largePosterUrl = preferredMetadata?.largePosterUrl || showing.largePosterUrl
  const thumbnailUrl = posterUrl || largePosterUrl || '/favicon.svg'
  const trailerUrl = preferredMetadata?.trailerUrl || showing.trailerUrl

  return (
    <Grid
      alignItems="center"
      as="article"
      bg="white"
      borderColor="gray.300"
      borderRadius="lg"
      borderWidth="1px"
      columnGap={{ base: 4, lg: 3 }}
      contentVisibility="auto"
      containIntrinsicSize={{ base: '280px', md: '190px', lg: '118px' }}
      key={showingKey(showing)}
      overflow="hidden"
      rowGap={{ base: 0, lg: 0 }}
      templateColumns={{
        base: '118px minmax(0, 1fr) minmax(0, 1fr)',
        md: 'minmax(300px, 36vw) minmax(0, 1fr) auto',
        lg: '180px 8px 72px minmax(220px, 1fr) 340px 210px 14px',
      }}
      templateRows={{ base: 'auto auto auto', md: 'auto auto', lg: 'auto' }}
    >
      <Box
        aria-hidden="true"
        alignSelf="stretch"
        borderRightColor="gray.200"
        borderRightWidth="1px"
        display={{ base: 'block', md: 'none' }}
        gridColumn="1"
        gridRow="1 / -1"
        pointerEvents="none"
        zIndex="1"
      />
      <Box
        alignSelf="stretch"
        aspectRatio={{ base: '16 / 9', md: '16 / 9', lg: '16 / 9' }}
        gridColumn={{ base: '1', md: '1', lg: 'auto' }}
        gridRow={{ base: '2 / 4', md: '1 / 3', lg: 'auto' }}
        h={{ base: '100%', md: '100%', lg: 'auto' }}
        minH={{ lg: '90px' }}
        overflow="hidden"
        position="relative"
        w="100%"
      >
        <Box
          aria-label={`Ava suurem pilt: ${displayTitle}`}
          as="button"
          cursor="zoom-in"
          h="100%"
          onClick={() =>
            onImageSelect({
              src: largePosterUrl || posterUrl || '/favicon.svg',
              title: displayTitle,
              originalTitle: showOriginalTitle ? displayOriginalTitle : null,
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
              decoding="async"
              fetchPriority={imageFetchPriority}
              h="100%"
              loading={imageLoading}
              objectFit="cover"
              objectPosition="center"
              sizes="(max-width: 54.99em) 118px, (max-width: 69.99em) 36vw, 180px"
              src={thumbnailUrl}
              srcSet={thumbnailSrcSet(thumbnailUrl)}
              transition="transform 0.16s ease"
              w="100%"
              _hover={{ transform: 'scale(1.03)' }}
            />
          </Box>
        </Box>
        {trailerUrl && (
          <Link
            alignItems="center"
            aria-label={`Vaata treilerit: ${displayTitle}`}
            bg="blackAlpha.700"
            borderRadius="full"
            bottom={{ base: '2', md: '2' }}
            color="white"
            display="flex"
            fontSize={{ base: 'xs', md: 'md' }}
            fontWeight="900"
            h={{ base: '32px', md: '38px' }}
            href={trailerUrl}
            justifyContent="center"
            position="absolute"
            right={{ base: '2', md: '2' }}
            target="_blank"
            textDecoration="none"
            w={{ base: '32px', md: '38px' }}
            zIndex="1"
            _focusVisible={{ outline: '3px solid', outlineColor: '#0d9488', outlineOffset: '2px' }}
            _hover={{ bg: '#0f9f6e', color: 'white', textDecoration: 'none' }}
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
        gridRow={{ base: '1', md: '1', lg: 'auto' }}
        justifyItems={{ base: 'center', md: 'start' }}
        pb={{ base: 3, md: 3, lg: 2.5 }}
        pl={{ base: 0, md: 8, lg: 0 }}
        pr={{ base: 0, md: 8, lg: 6 }}
        pt={{ base: 4, md: 8, lg: 2.5 }}
        textAlign={{ base: 'center', md: 'left' }}
      >
        <Text as="strong" fontSize={{ base: 'xl', md: '2xl' }} lineHeight="1">
          {formatTime(showing.startsAt)}
        </Text>
        <Text color="gray.600" fontSize={{ base: 'xs', md: 'sm' }}>
          {formatDate(showing.startsAt)}
        </Text>
      </Box>

      <Box
        alignSelf="center"
        gridColumn={{ base: '2 / -1', md: '2', lg: '4' }}
        gridRow={{ base: '1', md: '1', lg: 'auto' }}
        minW="0"
        pb={{ base: 3, md: 3, lg: 2.5 }}
        pl={{ base: 0, md: '132px', lg: 0 }}
        pr={{ base: 4, md: 8, lg: 0 }}
        pt={{ base: 4, md: 8, lg: 2.5 }}
      >
        <Heading as="h2" fontSize={{ base: 'md', md: 'lg' }} lineHeight="1.18">
          <Box
            aria-label={`Filtreeri filmi järgi: ${displayTitle}`}
            as="button"
            onClick={() => onSearch(displayTitle)}
            type="button"
            {...inlineFilterStyles()}
          >
            {displayTitle}
          </Box>
          {formatTitleSuffix(showing.format)}
          <Box as="span" display="inline-block" w="2.5" />
          <ImdbRatingInline rating={displayImdbRating} url={displayImdbUrl} />
        </Heading>
        {showOriginalTitle && (
          <Box color="gray.600" display="grid" fontSize={{ base: 'xs', md: 'sm' }} gap="0.5" mt="0.5">
            <Text>{displayOriginalTitle}</Text>
          </Box>
        )}
      </Box>

      <Grid
        alignItems="center"
        alignSelf="center"
        gap={{ base: 4, md: 6, lg: 7 }}
        gridColumn={{ base: '2 / -1', md: '2', lg: '5' }}
        gridRow={{ base: '2', md: '2', lg: 'auto' }}
        pb={{ base: 2, md: 8, lg: 2.5 }}
        pt={{ base: 2, md: 3, lg: 2.5 }}
        pl={{ base: 0, md: 8, lg: 0 }}
        pr={{ base: 4, md: 8, lg: 0 }}
        templateColumns={{ base: '1fr 1fr', md: 'minmax(170px, 1.2fr) minmax(0, 1fr)' }}
      >
        <Box>
          <Text fontSize="sm">
            <Box
              aria-label={`Filtreeri kino järgi: ${showing.cinema}`}
              as="button"
              fontWeight="700"
              onClick={() => onCinema(showing.cinema)}
              type="button"
              {...metadataFilterStyles}
            >
              {showing.cinema}
            </Box>
          </Text>
          {showing.hall && (
            <Text color="gray.600" fontSize="sm" mt="0">
              {showing.hall}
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
                  onClick={() => onLanguage(normalizeLanguageFilter(showing.language))}
                  type="button"
                  {...metadataFilterStyles}
                >
                  {showing.language}
                </Box>
              </Text>
            )}
            {showing.subtitles?.length > 0 && (
              <Text color="gray.600" fontSize="sm" mt="0" overflowWrap="anywhere">
                Subtiitrid: {showing.subtitles.join(', ')}
              </Text>
            )}
          </Box>
        )}
      </Grid>

      <Box
        alignItems="center"
        alignContent="center"
        alignSelf="center"
        display={{ base: 'grid', md: 'grid', lg: 'flex' }}
        gap={{ base: 5, md: 4, lg: 5 }}
        gridColumn={{ base: '2 / -1', md: '3', lg: '6' }}
        gridRow={{ base: '3', md: '1 / 3', lg: 'auto' }}
        justifyContent={{ base: 'stretch', lg: 'flex-end' }}
        justifyItems={{ base: 'stretch', md: 'end', lg: 'end' }}
        pb={{ base: 4, md: 8, lg: 2.5 }}
        pt={{ base: 4, md: 8, lg: 2.5 }}
        pl={{ base: 0, md: 8, lg: 0 }}
        pr={{ base: 4, md: 8, lg: 0 }}
        templateColumns={{ base: '1fr 1fr', md: 'auto', lg: 'none' }}
        templateRows={{ md: 'auto auto', lg: 'none' }}
        w="100%"
      >
        {showing.ageRating && (
          <Badge
            as="button"
            borderColor="#087553"
            borderRadius="full"
            borderWidth="1px"
            color="#087553"
            cursor="pointer"
            fontSize="xs"
            fontWeight="800"
            gridColumn={{ base: '1', md: '1', lg: 'auto' }}
            gridRow={{ md: '1', lg: 'auto' }}
            justifySelf={{ base: 'start', md: 'end', lg: 'start' }}
            onClick={() => onAgeRating(normalizeAgeRatingFilter(showing.ageRating))}
            px="1.5"
            py="0.5"
            type="button"
            variant="outline"
            whiteSpace="nowrap"
            _hover={{ bg: '#f5fbf8', borderColor: '#087553' }}
          >
            {showing.ageRating}
          </Badge>
        )}
        <Button
          asChild
          alignSelf="center"
          bg="#087553"
          borderRadius="12px"
          color="white"
          fontWeight="800"
          gridColumn={{ base: '2', md: '1', lg: 'auto' }}
          gridRow={{ md: '2', lg: 'auto' }}
          justifySelf="end"
          minH="38px"
          px="3.5"
          _hover={{ bg: '#064e3b' }}
        >
          <Link href={showing.bookingUrl} target="_blank">
            Osta pilet
          </Link>
        </Button>
      </Box>
    </Grid>
  )
}
