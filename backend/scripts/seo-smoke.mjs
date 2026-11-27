import http from 'node:http'
import https from 'node:https'

const baseUrl = process.env.SEO_SMOKE_BASE_URL ?? 'http://127.0.0.1:3000'

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

async function getText(path) {
  const response = await fetch(`${baseUrl}${path}`)

  assert(response.ok, `${path} returned ${response.status}`)

  return response.text()
}

async function assertRedirect(path, checks) {
  const url = new URL(path, baseUrl)
  const client = url.protocol === 'https:' ? https : http
  const response = await new Promise((resolve, reject) => {
    const request = client.request(
      url,
      {
        headers: checks.headers,
        method: 'GET',
      },
      (incomingMessage) => {
        incomingMessage.resume()
        incomingMessage.on('end', () => resolve(incomingMessage))
      },
    )

    request.on('error', reject)
    request.end()
  })

  assert(
    response.statusCode === checks.status,
    `${path} redirect status mismatch. Expected: ${checks.status}. Got: ${response.statusCode}`,
  )
  const location = Array.isArray(response.headers.location) ? response.headers.location[0] : response.headers.location

  assert(
    location === checks.location,
    `${path} redirect location mismatch. Expected: ${checks.location}. Got: ${location}`,
  )
}

function tagContent(html, selector) {
  if (selector === 'title') {
    return html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? null
  }

  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = html.match(new RegExp(`<meta\\s+${escapedSelector}\\s+content="([^"]*)"\\s*\\/>`))

  return match?.[1] ?? null
}

function canonicalHref(html) {
  return html.match(/<link\s+rel="canonical"\s+href="([^"]*)"\s*\/>/)?.[1] ?? null
}

async function assertPage(path, checks) {
  const html = await getText(path)

  if (checks.titleIncludes) {
    const title = tagContent(html, 'title')

    assert(title?.includes(checks.titleIncludes), `${path} title did not include "${checks.titleIncludes}". Got: ${title}`)
  }

  if (checks.descriptionIncludes) {
    const description = tagContent(html, 'name="description"')

    assert(
      description?.includes(checks.descriptionIncludes),
      `${path} description did not include "${checks.descriptionIncludes}". Got: ${description}`,
    )
  }

  if (checks.robots) {
    const robots = tagContent(html, 'name="robots"')

    assert(robots === checks.robots, `${path} robots mismatch. Expected: ${checks.robots}. Got: ${robots}`)
  }

  if (checks.canonical) {
    const canonical = canonicalHref(html)

    assert(canonical === checks.canonical, `${path} canonical mismatch. Expected: ${checks.canonical}. Got: ${canonical}`)
  }

  if (checks.ogUrl) {
    const ogUrl = tagContent(html, 'property="og:url"')

    assert(ogUrl === checks.ogUrl, `${path} og:url mismatch. Expected: ${checks.ogUrl}. Got: ${ogUrl}`)
  }

  for (const expectedHtml of checks.includes ?? []) {
    assert(html.includes(expectedHtml), `${path} missing expected HTML: ${expectedHtml}`)
  }
}

async function main() {
  await assertRedirect('/seansid/tallinn?otsi=Vaiana', {
    headers: { host: 'www.amiskinoson.ee' },
    location: 'https://amiskinoson.ee/seansid/tallinn?otsi=Vaiana',
    status: 301,
  })

  await assertPage('/', {
    titleIncludes: 'Tänane kinokava Eestis',
    descriptionIncludes: 'Eesti kinode tänased kinoseansid',
    canonical: 'https://amiskinoson.ee/',
    robots: 'index,follow',
    includes: [
      '<main id="seo-content"',
      '<h1>Tänane kinokava Eestis</h1>',
      '<a href="/seansid/koik">Kõik linnad</a>',
      '<a href="/seansid/tallinn/apollo-kino-plaza">Apollo Kino Plaza</a>',
      '<a href="/seansid/tartu/elektriteater">Elektriteater</a>',
    ],
  })

  await assertPage('/seansid/koik', {
    titleIncludes: 'Tänane kinokava Eestis',
    canonical: 'https://amiskinoson.ee/seansid/koik',
    robots: 'index,follow',
  })

  await assertPage('/seansid/tallinn', {
    titleIncludes: 'Tallinna kinokava täna',
    descriptionIncludes: 'Tallinna tänased kinoseansid',
    canonical: 'https://amiskinoson.ee/seansid/tallinn',
    robots: 'index,follow',
  })

  await assertPage('/seansid/tallinn/apollo-kino-plaza?otsi=Vaiana&keel=eesti', {
    titleIncludes: 'Apollo Kino Plaza kinokava täna - Vaiana',
    descriptionIncludes: 'Otsingu &quot;Vaiana&quot; tulemused Eesti kinode tänaste seansside hulgas',
    canonical: 'https://amiskinoson.ee/seansid/tallinn/apollo-kino-plaza',
    ogUrl: 'https://amiskinoson.ee/seansid/tallinn/apollo-kino-plaza',
    robots: 'noindex,follow',
  })

  await assertPage('/filmid/tartu', {
    titleIncludes: 'Filmid Tartus',
    canonical: 'https://amiskinoson.ee/filmid/tartu',
  })

  await assertPage('/seansid/koik/homme', {
    titleIncludes: 'Homne kinokava Eestis',
    canonical: 'https://amiskinoson.ee/seansid/koik/homme',
  })

  await assertPage('/seansid/keila', {
    titleIncludes: 'Keila kinokava täna',
    includes: ['<h1>Keila kinokava täna</h1>', '<a href="/seansid/keila/homme">Homme</a>'],
    canonical: 'https://amiskinoson.ee/seansid/keila',
  })
  await assertPage('/seansid/keila/apollo-kino-keila/homme', {
    titleIncludes: 'Apollo Kino Keila kinokava homme',
    includes: ['<a href="/seansid/keila/apollo-kino-keila">Täna</a>'],
    canonical: 'https://amiskinoson.ee/seansid/keila/apollo-kino-keila/homme',
  })

  const sitemap = await getText('/sitemap.xml')

  for (const expectedUrl of [
    'https://amiskinoson.ee/seansid/koik/homme',
    'https://amiskinoson.ee/filmid/tartu',
    'https://amiskinoson.ee/seansid/tallinn/apollo-kino-plaza',
    'https://amiskinoson.ee/seansid/tartu/elektriteater',
  ]) {
    assert(sitemap.includes(`<loc>${expectedUrl}</loc>`), `/sitemap.xml missing ${expectedUrl}`)
  }

  const robots = await getText('/robots.txt')

  assert(robots.includes('Sitemap: https://amiskinoson.ee/sitemap.xml'), '/robots.txt missing sitemap link')

  console.log(`SEO smoke tests passed against ${baseUrl}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
