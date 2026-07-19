# TODO

## High Priority

- Show partial scraper failures in the UI using `sources` metadata.
- Add automated smoke tests for `/api/showings?date=today` and `date=tomorrow`.
- Add persistent manual IMDb overrides for tricky titles and festival/event screenings.
- Add a cache-status tooltip showing update time and next refresh time.
- Add diagnostics for grouped movie duplicates, including title, original title, provider, format, and chosen grouping key.

## Product

- Add time-of-day filters: morning, day, evening, late.
- Add sort options: time, IMDb rating, available seats, cinema.
- Add filter for available seats.
- Add movie detail modal with large poster, trailer, all showtimes, IMDb link, and ticket links.
- Add favorites or pinned movies.
- Add a compact "now/soonest today" shortcut.

## SEO

- Add a concise default `<title>` and `<meta name="description">` for the app.
- Generate route-specific titles and descriptions for `Seansid` and `Filmid`, including selected city, cinema, day, and movie search when present.
- Add canonical URLs for pretty routes such as `/seansid/koik`, `/filmid/tallinn`, and selected city pages.
- Add Open Graph and Twitter card metadata with a stable preview image, site name, title, description, and canonical URL.
- Add structured data for the site using `WebSite` and `SearchAction`.
- Add sitemap generation for static route combinations: all cities, `Seansid`, `Filmid`, today, and tomorrow.
- Add `robots.txt` that points to the sitemap and allows indexing of public pages.
- Make the app title, selected city, movie count, and screening count available in server-rendered or prerendered HTML if crawler support requires it.
- Add internal links for all city pages and major cinema pages so crawlers can discover pretty URLs without interacting with filters.
- Review image tags for meaningful `alt`, stable dimensions, and preview image fallbacks.
- Add SEO smoke tests that verify metadata for the home page, a city page, `Seansid`, and `Filmid`.

## Data Quality

- Improve Sõprus metadata extraction where original title, language, age rating, or trailer is available.
- Add explicit city values at scraper source if new cinema names appear.
- Add title matching diagnostics for OMDb misses.
- Keep last good scraper result per source if one cinema site is temporarily down.
- Add cross-provider canonical movie IDs or overrides for cases where local titles match but metadata differs.
- Improve poster selection rules beyond the current Apollo preference, especially for non-Apollo-only films.

## Engineering

- Move shared showing normalization into a typed schema or validator.
- Remove temporary frontend `@ts-nocheck` markers by typing Chakra card components incrementally.
- Add lint/build commands at repo root.
- Add tests for language normalization, age rating normalization, city mapping, and cache behavior.
- Add cache pruning for old date keys.
- Add responsive visual regression checks for `Seansid`, `Filmid`, expanded showtimes, and the lightbox.
