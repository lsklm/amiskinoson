import axios from 'axios'

export async function getShowings({ date = 'today', refresh = false } = {}) {
  const response = await axios.get('/api/showings', {
    params: {
      theatreAreaId: '1004',
      date,
      refresh: refresh ? '1' : undefined,
    },
  })

  return response.data
}

export async function getScrapeProgress({ date = 'today' } = {}) {
  const response = await axios.get('/api/scrape-progress', {
    params: {
      date,
    },
  })

  return response.data
}

interface MovieDescriptionParams {
  title?: string | null
  originalTitle?: string | null
  imdbId?: string | null
  imdbUrl?: string | null
}

export async function getMovieDescription({ title, originalTitle, imdbId, imdbUrl }: MovieDescriptionParams) {
  const response = await axios.get('/api/movie-description', {
    params: {
      title,
      originalTitle,
      imdbId,
      imdbUrl,
    },
  })

  return response.data
}
