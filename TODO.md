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

- Add richer structured data if useful, such as `Organization`, `MovieTheater`, or selected `Event` pages.
- Add a smoke command that starts the backend on a temporary port, runs SEO smoke tests, and stops it automatically.
- Review image tags for meaningful `alt`, stable dimensions, and preview image fallbacks.
- Submit `/sitemap.xml` in Google Search Console after deployment.
- Monitor indexed query/filter pages and adjust `noindex,follow` rules if search engines still index noisy URLs.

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
