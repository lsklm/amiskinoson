async function getJson(path: string, params: Record<string, string | undefined>) {
  const url = new URL(path, window.location.origin)

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) {
      url.searchParams.set(key, value)
    }
  })

  const response = await fetch(url, { cache: 'no-store' })

  if (!response.ok) {
    let message = response.statusText

    try {
      message = (await response.json())?.message || message
    } catch {
      // Keep the HTTP status text when the server does not return JSON.
    }

    throw new Error(message)
  }

  return response.json()
}

export async function getShowings({ date = 'today', refresh = false } = {}) {
  return getJson('/api/showings', {
    theatreAreaId: '1004',
    date,
    refresh: refresh ? '1' : undefined,
  })
}

export async function getScrapeProgress({ date = 'today' } = {}) {
  return getJson('/api/scrape-progress', {
    date,
  })
}

export async function getScrapeFailures() {
  return getJson('/api/scrape-failures', {})
}

interface MovieDescriptionParams {
  title?: string | null
  originalTitle?: string | null
  imdbId?: string | null
  imdbUrl?: string | null
  translate?: 'background' | 'status' | 'sync'
}

export async function getMovieDescription({ title, originalTitle, imdbId, imdbUrl, translate }: MovieDescriptionParams) {
  return getJson('/api/movie-description', {
    title: title ?? undefined,
    originalTitle: originalTitle ?? undefined,
    imdbId: imdbId ?? undefined,
    imdbUrl: imdbUrl ?? undefined,
    translate,
  })
}
