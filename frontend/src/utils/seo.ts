import { buildSeoMeta, shouldNoindexQuery, siteOrigin } from '../../../backend/shared/seoRoutes'
import type { ViewMode } from '../../../backend/shared/seoRoutes'

function upsertMeta(selector: string, attributes: Record<string, string>) {
  let element = document.head.querySelector<HTMLMetaElement>(selector)

  if (!element) {
    element = document.createElement('meta')
    document.head.appendChild(element)
  }

  Object.entries(attributes).forEach(([name, value]) => {
    element?.setAttribute(name, value)
  })
}

function upsertCanonical(href: string) {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')

  if (!element) {
    element = document.createElement('link')
    element.rel = 'canonical'
    document.head.appendChild(element)
  }

  element.href = href
}

export function buildPageSeo({
  city,
  cinema,
  filteredShowingCount,
  movieCount,
  search,
  selectedDate,
  viewMode,
}: {
  city: string
  cinema: string
  filteredShowingCount?: number
  movieCount: number
  search: string
  selectedDate: 'today' | 'tomorrow'
  viewMode: ViewMode
}) {
  const seo = buildSeoMeta({
    city,
    cinema,
    filteredShowingCount,
    movieCount,
    search,
    selectedDate,
    viewMode,
  })
  const canonicalUrl = new URL(window.location.pathname, siteOrigin)
  const robots = shouldNoindexQuery(new URLSearchParams(window.location.search))

  canonicalUrl.hash = ''

  return {
    heading: seo.heading,
    canonicalUrl: canonicalUrl.toString(),
    description: seo.description,
    imageUrl: seo.imageUrl,
    robots: robots ? 'noindex,follow' : 'index,follow',
    title: seo.title,
  }
}

export function applyPageSeo(seo: ReturnType<typeof buildPageSeo>) {
  document.title = seo.title
  upsertCanonical(seo.canonicalUrl)
  upsertMeta('meta[name="description"]', { name: 'description', content: seo.description })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: seo.robots })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: seo.title })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: seo.description })
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: seo.canonicalUrl })
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: seo.imageUrl })
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: seo.title })
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: seo.description })
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: seo.imageUrl })
}
