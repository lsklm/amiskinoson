# Repository Guidelines

## Project Structure

- `backend/` contains the Express API, scraper implementations, cache logic, and movie metadata lookup.
- `frontend/` contains the React/Chakra UI.
- `scripts/` contains operational helpers.
- `pm2.json` is used for server process management.

## Local Development

- Backend API: `npm run start --prefix backend`
- Frontend dev server: `npm run dev --prefix frontend`
- Frontend URL: `http://localhost:5173`
- Backend URL: `http://localhost:3000`

The frontend dev server hot-reloads UI changes. Restart the backend only after backend code changes or when the in-memory cache/process state needs to be reset.

## Validation

- Backend typecheck: `npm run typecheck --prefix backend`
- Frontend build: `npm run build --prefix frontend`

Run the relevant validation before handing work back. Frontend builds may warn about chunk size; that warning is not a failure.

## Scraper And Cache Notes

- Main showings endpoint: `http://localhost:3000/api/showings?date=today`
- Force refresh cache: `http://localhost:3000/api/showings?date=today&refresh=1`
- The backend keeps in-memory cache, so deployed data can differ from local data until cache expires or is refreshed.
- Timed-out screenings should be filtered at render/API response time as well as during refresh so stale cached data does not remain visible.
- When changing scraper output shape or cache-sensitive behavior, bump the showings cache key version in `backend/server.ts`.

## Movie Metadata

- Prefer structured cinema details, OMDb, IMDb suggestion data, and IMDb pages over manual overrides.
- Avoid broad fallbacks that can link to the wrong movie.
- Use title, original title, production year, and director when available to validate IMDb/OMDb matches.
- If a candidate conflicts on year or director, reject it rather than showing a likely-wrong rating/link.
- Do not display an IMDb link when there is no rating.
- Movie descriptions are loaded only for a single visible movie in the `Filmid` view and should be cached once found.

## UI Conventions

- Keep `Seansid` and `Filmid` state in the pretty URL so refresh and sharing preserve the view.
- Filter changes and UI actions that change filters should push browser history so Back returns to previous states.
- City and cinema selectors should always show full option lists.
- `Kõik` means all cities/cinemas and must be shareable through the pretty URL.
- On mobile, use compact two-column screening rows with 16:9 thumbnails.
- Movie descriptions should not appear in multi-movie `Filmid` lists.
- Avoid showing duplicate title/original-title text when they are effectively the same.

## Git Workflow

- Do not revert user changes.
- If asked to amend the last release commit, stage only relevant files, run `git commit --amend --no-edit`, and force-update the current version tag.
- The latest release tag in this repo is currently `v1.2`.
