# A mis kinos on?

Estonian cinema schedule aggregator with a React/Vite frontend and a small Node/Express scraping backend.

The app collects current schedules from:

- Apollo Kino regional cinemas
- Artis
- Cinamon Kosmos
- Elektriteater
- Haapsalu Kultuurikeskus
- Hiiumaa Kino
- Kino Kannel
- Kino Koit
- Kino Sõprus
- Rakvere Teatrikino
- Thule Kino
- Viimsi Kino

It normalizes showings into one list with title, time, city, cinema, hall, language, subtitles, age rating, poster, trailer, ticket link, and optional IMDb rating. Missing language is treated as English/foreign, and age ratings are normalized so variants like `MS12` and `MS-12` behave as one value.

## Stack

- Frontend: React, Vite, TypeScript, Chakra UI
- Backend: Node.js, Express, TypeScript, Cheerio
- Metadata: OMDb API for IMDb ratings
- Caching: local JSON files under `backend/.cache/`

## Setup

Install dependencies:

```bash
cd backend
npm install

cd ../frontend
npm install
```

Create `backend/.env` if you want IMDb/OMDb enrichment:

```bash
touch backend/.env
```

Add your OMDb key:

```env
OMDB_API_KEY=your_omdb_key_here
OPENAI_API_KEY=your_openai_api_key_here
```

The app still works without these keys. Without `OMDB_API_KEY`, IMDb ratings and OMDb descriptions are disabled. Without `OPENAI_API_KEY`, movie descriptions are shown in their original language instead of being translated to Estonian. You can override the translation model with `OPENAI_TRANSLATION_MODEL`; otherwise the backend uses `gpt-4.1-mini`.

## Run

Start backend from the repository root:

```bash
npm run start
```

Start frontend:

```bash
npm run dev --prefix frontend
```

Local URLs:

- Frontend dev server: `http://localhost:5173`
- Backend API and production frontend server: `http://localhost:3000`

The frontend proxies `/api` requests to the backend during Vite development.

## Build

Backend:

```bash
cd backend
npm run build
```

Frontend:

```bash
cd frontend
npm run build
```

The backend compiles TypeScript into `backend/dist/`. The frontend build runs `tsc -b` before Vite. Some legacy Chakra-heavy UI files are marked for gradual strict typing while the shared cinema utilities and backend build are TypeScript-enabled.

From the repository root you can also run:

```bash
npm run install:all
npm run build
npm run verify
npm run smoke:seo
npm run smoke:showings
```

`npm run verify` builds the frontend, typechecks the backend, and builds the backend. `npm run smoke:seo` expects the backend to be running and checks server-rendered SEO metadata, robots, sitemap, and crawl fallback links. `npm run smoke:showings` expects the backend to be running and checks `/api/showings?date=today` and `date=tomorrow`.

## Zone.ee Deployment

The backend also serves the built frontend from `frontend/dist`, so Zone can proxy one Node process.

First deploy on the server:

```bash
git clone git@github-amiskinoson:lsklm/amiskinoson.git
cd amiskinoson
npm run install:all
npm run build
```

Create `backend/.env`:

```env
OMDB_API_KEY=your_omdb_key_here
PORT=8080
HOST=your_zone_loopback_ip
```

Find the loopback IP in Zone control panel under `Webhosting -> System information -> Loopback IP`.

In Zone control panel:

- Set the domain or subdomain `mod_proxy backend port` to the same `PORT`.
- Add a PM2 app under `Webhosting -> PM2 and Node.js`.
- Point PM2 to `pm2.json`.

For later deployments:

```bash
npm run deploy:zone
```

The deploy script pulls the latest code, installs dependencies with `npm ci` when lockfiles are present, builds the frontend and backend, and reloads the PM2 app.

After PM2 starts, the domain should serve the React app and `/api/*` from the same Node process.

## API

Health:

```http
GET /api/health
```

Showings:

```http
GET /api/showings?date=today
GET /api/showings?date=tomorrow
GET /api/showings?date=today&refresh=1
```

API smoke test:

```bash
npm run smoke:showings
```

Scrape progress:

```http
GET /api/scrape-progress?date=today
GET /api/scrape-progress?date=tomorrow
```

Response includes:

- `date`
- `dateKey`
- `cache`
- `cacheUpdatedAt`
- `refreshing`
- `scrapeProgress`
- `metadata.imdbRatings`
- `sources`
- `failureLog`
- `count`
- `showings`

## Caching

Schedule cache:

- File: `backend/.cache/schedule-cache.json`
- TTL: 1 hour
- Survives backend restarts
- Stale cache is returned immediately while a background refresh updates the cache
- Individual source results are cached and stale source data is reused when a scraper temporarily fails

Scrape failure log:

- File: `backend/.cache/scrape-failures.json`
- Keeps the most recent scraper failures with source, date key, timestamp, refresh flag, and error message
- Included in `/api/showings` as `failureLog` for diagnostics

IMDb metadata cache:

- File: `backend/.cache/imdb-metadata.json`
- TTL: 12 hours
- Caches successful ratings and missing/N/A results

Movie description cache:

- File: `backend/.cache/movie-descriptions.json`
- Movie descriptions and Estonian translations are cached permanently
- Translations are lazy: only the single movie description view triggers translation, never the full schedule scrape
- Regenerate cached translations after prompt changes with `npm run descriptions:invalidate-translations --prefix backend`

Cache files are ignored by git.

## Frontend Filters

Current filters:

- City, defaults to the nearest known cinema city on the plain `/` URL when browser location is allowed; otherwise falls back to `Tallinn`
- Date: today/tomorrow
- Search
- Cinema
- Language
- Age rating
- IMDb minimum rating

Filter state is synced to the URL. View, city, cinema, and date use path slugs:

```text
/seansid/koik
/filmid/tallinn
/seansid/tallinn/apollo-kino-plaza
/seansid/tartu/elektriteater/homme
```

Other filters use Estonian query params such as `otsi`, `keel`, `vanus`, and `hinne`. Legacy `linn`, `cinema`, `date`, and view query links still work as fallbacks.

City, cinema, and SEO route definitions live in `backend/shared/seoRoutes.ts` and are imported by both the backend and frontend.

Location-based city selection only runs on the default URL. Shared, searched, filtered, city-specific, and cinema-specific URLs keep the city encoded in the URL.

## Views

- `Seansid`: one row per showing.
- `Filmid`: one row per movie with expandable showtimes.

The movie view groups equivalent showings together, treats empty format and `2D` as the same movie, prefers Apollo metadata/images for the same film when available, and fills missing age ratings from other cinemas showing the same movie. List cards use responsive thumbnails, including WebP `srcset` variants for Markus/Apollo CDN images when available; large poster URLs are kept for the lightbox.

## UI Notes

- Main UI text is Estonian.
- The default city filter is `Tallinn`.
- Cards use a green/cyan palette.
- Loading states use Chakra skeleton card placeholders.
- Large result sets are progressively rendered with `Näita veel` to keep initial rendering lighter.
- Movie titles, cinema names, languages, and age rating badges are clickable filter shortcuts.
- Trailer links are shown as play buttons over thumbnails when available.

## SEO

The backend serves the built frontend and injects route-specific SEO metadata into `index.html` for non-API routes.

SEO behavior:

- Route-specific `<title>`, description, canonical, Open Graph, Twitter card, and robots tags.
- `WebSite` structured data with a `SearchAction` in `frontend/index.html`.
- `robots.txt` is served from `frontend/public/robots.txt`.
- `/sitemap.xml` is generated by the backend from shared city/cinema route data.
- Clean browse pages use `index,follow`.
- Query-filtered pages such as `?otsi=...`, `?keel=...`, or `?hinne=...` use `noindex,follow` and canonicalize to the clean path.
- Initial HTML includes a `<noscript id="seo-content">` crawl fallback with page context and links to city/cinema pages.

SEO smoke tests:

```bash
npm run start
npm run smoke:seo
```
