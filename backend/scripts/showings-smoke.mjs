const baseUrl = process.env.SHOWINGS_SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'

const expectedSources = [
  'apollo',
  'artis',
  'cinamon',
  'elektriteater',
  'hiiumaa',
  'kannel',
  'koit',
  'kultuurimaja',
  'rakvere',
  'soprus',
  'thule',
  'viimsi',
]

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

async function getJson(path) {
  const response = await fetch(`${baseUrl}${path}`)

  assert(response.ok, `${path} returned ${response.status}`)
  assert(
    response.headers.get('cache-control')?.includes('no-store'),
    `${path} should return Cache-Control: no-store`,
  )
  assert(response.headers.get('content-type')?.includes('application/json'), `${path} did not return JSON`)

  return response.json()
}

function assertIsoDate(value, label) {
  assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), `${label} should be YYYY-MM-DD`)
}

function assertIsoTimestamp(value, label) {
  assert(typeof value === 'string' && !Number.isNaN(Date.parse(value)), `${label} should be an ISO timestamp`)
}

function assertSourceSummary(payload, path) {
  assert(Array.isArray(payload.sources), `${path} sources should be an array`)

  const sourceNames = new Set(payload.sources.map((source) => source.name))

  for (const sourceName of expectedSources) {
    assert(sourceNames.has(sourceName), `${path} missing source summary for ${sourceName}`)
  }

  for (const source of payload.sources) {
    assert(typeof source.name === 'string' && source.name.length > 0, `${path} source missing name`)
    assert(['ok', 'stale', 'error'].includes(source.status), `${path} source ${source.name} has invalid status`)
    assert(Number.isInteger(source.count) && source.count >= 0, `${path} source ${source.name} has invalid count`)

    if (source.status === 'error') {
      assert(typeof source.error === 'string' && source.error.length > 0, `${path} source ${source.name} missing error`)
    }
  }
}

function assertFailureLog(payload, path) {
  assert(Array.isArray(payload.failureLog), `${path} failureLog should be an array`)

  for (const [index, entry] of payload.failureLog.entries()) {
    const label = `${path} failureLog[${index}]`

    assertIsoTimestamp(entry.at, `${label}.at`)
    assertIsoDate(entry.dateKey, `${label}.dateKey`)
    assert(typeof entry.name === 'string' && entry.name.length > 0, `${label}.name should be a string`)
    assert(typeof entry.message === 'string' && entry.message.length > 0, `${label}.message should be a string`)
    assert(typeof entry.refresh === 'boolean', `${label}.refresh should be boolean`)
  }
}

function assertShowing(showing, path, index, expectedDateKey) {
  const label = `${path} showing[${index}]`

  assert(typeof showing.title === 'string' && showing.title.trim().length > 0, `${label} missing title`)
  assert(typeof showing.cinema === 'string' && showing.cinema.trim().length > 0, `${label} missing cinema`)
  assert(typeof showing.city === 'string' && showing.city.trim().length > 0, `${label} missing city`)
  assert(typeof showing.language === 'string' && showing.language.trim().length > 0, `${label} missing language`)
  assertIsoTimestamp(showing.startsAt, `${label}.startsAt`)
  assert(showing.startsAt.startsWith(expectedDateKey), `${label}.startsAt is outside ${expectedDateKey}`)

  if (showing.ticketUrl !== undefined && showing.ticketUrl !== null) {
    assert(typeof showing.ticketUrl === 'string', `${label}.ticketUrl should be a string when present`)
  }

  if (showing.posterUrl !== undefined && showing.posterUrl !== null) {
    assert(typeof showing.posterUrl === 'string', `${label}.posterUrl should be a string when present`)
  }
}

function assertShowingsPayload(payload, requestedDate, path) {
  assert(payload.date === requestedDate, `${path} date mismatch. Expected ${requestedDate}, got ${payload.date}`)
  assertIsoDate(payload.dateKey, `${path} dateKey`)
  assert(['hit', 'miss', 'stale'].includes(payload.cache), `${path} has invalid cache status`)
  assert(typeof payload.refreshing === 'boolean', `${path} refreshing should be boolean`)
  assertIsoTimestamp(payload.fetchedAt, `${path} fetchedAt`)
  assert(payload.cacheUpdatedAt === null || !Number.isNaN(Date.parse(payload.cacheUpdatedAt)), `${path} invalid cacheUpdatedAt`)
  assert(['enabled', 'disabled'].includes(payload.metadata?.imdbRatings), `${path} invalid metadata.imdbRatings`)
  assertSourceSummary(payload, path)
  assertFailureLog(payload, path)
  assert(Array.isArray(payload.showings), `${path} showings should be an array`)
  assert(payload.count === payload.showings.length, `${path} count should match showings.length`)

  let previousTime = 0

  payload.showings.forEach((showing, index) => {
    assertShowing(showing, path, index, payload.dateKey)

    const nextTime = Date.parse(showing.startsAt)
    assert(nextTime >= previousTime, `${path} showings should be sorted by startsAt`)
    previousTime = nextTime
  })
}

async function main() {
  const scrapeFailures = await getJson('/api/scrape-failures')

  assertFailureLog(scrapeFailures, '/api/scrape-failures')

  const payloads = []

  for (const requestedDate of ['today', 'tomorrow']) {
    const path = `/api/showings?date=${requestedDate}`
    const payload = await getJson(path)

    assertShowingsPayload(payload, requestedDate, path)
    payloads.push(payload)
  }

  assert(
    payloads.some((payload) => payload.showings.length > 0),
    '/api/showings should return at least one showing across today and tomorrow',
  )

  console.log(`Showings smoke tests passed against ${baseUrl}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
