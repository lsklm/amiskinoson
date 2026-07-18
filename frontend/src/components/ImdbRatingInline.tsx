import { Box, Link } from '@chakra-ui/react'
import { formatImdbRating } from '../utils/cinema'

interface ImdbRatingInlineProps {
  rating?: string | number | null
  url?: string | null
}

export function ImdbRatingInline({ rating, url }: ImdbRatingInlineProps) {
  const formattedRating = formatImdbRating(rating)

  if (!formattedRating && !url) {
    return null
  }

  const content = formattedRating ? (
    <>
      <Box as="span" color="#f5b301" fontWeight="900">
        {'★'}
      </Box>{' '}
      {formattedRating}
    </>
  ) : (
    'IMDb'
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
      _hover={{ color: '#087553', textDecoration: 'underline' }}
    >
      {content}
    </Link>
  )
}
