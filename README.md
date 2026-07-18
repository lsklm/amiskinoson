# A mis kinos on?

Estonian cinema schedule aggregator with a React/Vite frontend and a small Node/Express scraping backend.

The app collects current schedules from:

- Apollo Kino regional cinemas
- Artis
- Cinamon Kosmos
- Elektriteater
- Hiiumaa Kino
- Kino Koit
- Kino Sõprus
- Rakvere Teatrikino
- Viimsi Kino

It normalizes showings into one list with title, time, city, cinema, hall, language, subtitles, age rating, seats, poster, trailer, ticket link, and optional IMDb rating. Missing language is treated as English/foreign, and age ratings are normalized so variants like `MS12` and `MS-12` behave as one value.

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

Create backend environment file:

```bash
cp backend/.env.example backend/.env
```

Add your OMDb key:

```env
OMDB_API_KEY=your_omdb_key_here
```

The app still works without the key, but IMDb ratings will be disabled.

## Run

Start backend:

```bash
cd backend
npm run start
```

Start frontend:

```bash
cd frontend
npm run dev
```

The frontend proxies `/api` requests to the backend.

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
```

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

Response includes:

- `date`
- `dateKey`
- `cache`
- `cacheUpdatedAt`
- `metadata.imdbRatings`
- `sources`
- `count`
- `showings`

## Caching

Schedule cache:

- File: `backend/.cache/schedule-cache.json`
- TTL: 1 hour
- Survives backend restarts

IMDb metadata cache:

- File: `backend/.cache/imdb-metadata.json`
- TTL: 12 hours
- Caches successful ratings and missing/N/A results

Both cache files are ignored by git.

## Frontend Filters

Current filters:

- City, default `Tallinn`
- Date: today/tomorrow
- Search
- Cinema
- Language
- Age rating
- IMDb minimum rating

Filter state is synced to the URL. Cities use path slugs such as `/tallinn`, `/tartu`, `/kardla`, and `/torva`; tomorrow appends `/homme`, for example `/tartu/homme`. The all-cities filter uses `/` for today and `/homme` for tomorrow. Other filters use Estonian query params such as `otsi`, `keel`, `vanus`, and `hinne`. Legacy `linn` query links still work.

## Views

- `Seansid`: one row per showing.
- `Filmid`: one row per movie with expandable showtimes.

The movie view groups equivalent showings together, treats empty format and `2D` as the same movie, prefers Apollo metadata/images for the same film when available, and fills missing age ratings from other cinemas showing the same movie. On small screens the cards use the larger image URL; medium and large screens use thumbnails for denser layouts.

## UI Notes

- Main UI text is Estonian.
- The default city filter is `Tallinn`.
- Cards use a green/cyan palette.
- Movie titles, cinema names, languages, and age rating badges are clickable filter shortcuts.
- Trailer links are shown as play buttons over thumbnails when available.
