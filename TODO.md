# TODO

## High Priority

- Show partial scraper failures in the UI using `sources` metadata.
- Add automated smoke tests for `/api/showings?date=today` and `date=tomorrow`.
- Add persistent manual IMDb overrides for tricky titles and festival/event screenings.
- Add a cache-status tooltip showing update time and next refresh time.

## Product

- Add grouped movie view: one movie row with expandable showtimes.
- Add time-of-day filters: morning, day, evening, late.
- Add sort options: time, IMDb rating, available seats, cinema.
- Add filter for available seats.
- Add movie detail modal with poster, trailer, all showtimes, IMDb link, and ticket links.
- Add favorites or pinned movies.

## Data Quality

- Improve Sõprus metadata extraction where original title, language, age rating, or trailer is available.
- Add explicit city values at scraper source if new cinema names appear.
- Add title matching diagnostics for OMDb misses.
- Keep last good scraper result per source if one cinema site is temporarily down.

## Engineering

- Move shared showing normalization into a typed schema or validator.
- Add TypeScript to backend and frontend.
- Add lint/build commands at repo root.
- Split frontend components out of `App.jsx`.
- Add tests for language normalization, age rating normalization, city mapping, and cache behavior.
- Add cache pruning for old date keys.
