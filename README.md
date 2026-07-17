# A mis kinos on?

Estonian cinema schedule aggregator with a React/Vite frontend and a small Node/Express scraping backend.

The app collects current schedules from:

- Apollo Kino regional cinemas
- Artis
- Cinamon Kosmos
- Kino Sõprus
- Viimsi Kino

It normalizes showings into one list with title, time, city, cinema, hall, language, subtitles, age rating, seats, poster, trailer, ticket link, and optional IMDb rating.

## Stack

- Frontend: React, Vite, Chakra UI
- Backend: Node.js, Express, Cheerio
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

Filter state is synced to the URL using Estonian query params such as `linn`, `otsi`, `keel`, `vanus`, and `hinne`.

## Views

- `Seansid`: one row per showing.
- `Filmid`: one row per movie with expandable showtimes.
