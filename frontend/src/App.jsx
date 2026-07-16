import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getShowings } from './api/cinemaApi'
import './App.css'

const dateFormatter = new Intl.DateTimeFormat('et-EE', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
})

const timeFormatter = new Intl.DateTimeFormat('et-EE', {
  hour: '2-digit',
  minute: '2-digit',
})
const emptyShowings = []

function formatDate(value) {
  return dateFormatter.format(new Date(value))
}

function formatTime(value) {
  return timeFormatter.format(new Date(value))
}

function App() {
  const [search, setSearch] = useState('')
  const [cinema, setCinema] = useState('all')
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['showings'],
    queryFn: getShowings,
    staleTime: 60_000,
  })

  const showings = data?.showings ?? emptyShowings
  const cinemas = useMemo(
    () => [...new Set(showings.map((showing) => showing.cinema).filter(Boolean))],
    [showings],
  )
  const filteredShowings = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return showings.filter((showing) => {
      const matchesCinema = cinema === 'all' || showing.cinema === cinema
      const matchesSearch =
        !normalizedSearch ||
        showing.title.toLowerCase().includes(normalizedSearch) ||
        showing.originalTitle?.toLowerCase().includes(normalizedSearch)

      return matchesCinema && matchesSearch
    })
  }, [cinema, search, showings])

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Apollo schedule</p>
          <h1>Kinokavad</h1>
        </div>
        <button className="refresh-button" type="button" onClick={() => refetch()}>
          {isFetching ? 'Refreshing' : 'Refresh'}
        </button>
      </header>

      <section className="filters" aria-label="Schedule filters">
        <label>
          <span>Search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Movie title"
          />
        </label>
        <label>
          <span>Cinema</span>
          <select value={cinema} onChange={(event) => setCinema(event.target.value)}>
            <option value="all">All cinemas</option>
            {cinemas.map((cinemaName) => (
              <option key={cinemaName} value={cinemaName}>
                {cinemaName}
              </option>
            ))}
          </select>
        </label>
      </section>

      {isLoading && <p className="status">Loading Apollo showings...</p>}
      {isError && (
        <p className="status error">
          Could not load showings. {error?.response?.data?.message || error.message}
        </p>
      )}

      {!isLoading && !isError && (
        <>
          <div className="result-line">
            <span>{filteredShowings.length} showings</span>
            <span>Cache: {data.cache}</span>
          </div>
          <section className="showing-grid" aria-label="Showings">
            {filteredShowings.map((showing) => (
              <article className="showing-card" key={`${showing.provider}-${showing.showingId}`}>
                <img
                  src={showing.posterUrl || '/favicon.svg'}
                  alt=""
                  className="poster"
                  loading="lazy"
                />
                <div className="showing-content">
                  <div className="time-row">
                    <time dateTime={showing.startsAt}>
                      <strong>{formatTime(showing.startsAt)}</strong>
                      <span>{formatDate(showing.startsAt)}</span>
                    </time>
                    {showing.ageRating && <span className="rating">{showing.ageRating}</span>}
                  </div>
                  <h2>{showing.title}</h2>
                  {showing.originalTitle && <p className="original-title">{showing.originalTitle}</p>}
                  <dl>
                    <div>
                      <dt>Cinema</dt>
                      <dd>{showing.cinema}</dd>
                    </div>
                    <div>
                      <dt>Hall</dt>
                      <dd>{showing.hall || 'TBA'}</dd>
                    </div>
                    <div>
                      <dt>Seats</dt>
                      <dd>{showing.availableSeats ?? 'TBA'}</dd>
                    </div>
                    <div>
                      <dt>Format</dt>
                      <dd>{showing.format || 'TBA'}</dd>
                    </div>
                  </dl>
                  <div className="meta">
                    {showing.language && <span>{showing.language}</span>}
                    {showing.subtitles?.length > 0 && (
                      <span>Sub: {showing.subtitles.join(', ')}</span>
                    )}
                  </div>
                  <a className="booking-link" href={showing.bookingUrl} target="_blank">
                    Buy tickets
                  </a>
                </div>
              </article>
            ))}
          </section>
        </>
      )}
    </main>
  )
}

export default App
