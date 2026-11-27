import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderSeoShowings } from '../dist/services/seoShowings.js'

const options = { city: 'Keila', cinema: 'all', dateKey: '2026-11-27', minimumDateTime: '2026-11-27T15:00:00' }
const showing = { title: 'Film <&"', startsAt: '2026-11-27T18:00:00', city: 'Keila', cinema: 'Apollo Kino Keila', language: 'eesti', subtitles: ['inglise'], bookingUrl: 'https://example.com/ticket?a=1&b=2' }

test('initial HTML includes only upcoming screenings for the selected date and location', () => {
  const html = renderSeoShowings([
    showing,
    { ...showing, title: 'Expired', startsAt: '2026-11-27T14:59:59' },
    { ...showing, title: 'Tomorrow', startsAt: '2026-11-28T18:00:00' },
    { ...showing, title: 'Other city', city: 'Tartu' },
  ], options)
  assert.match(html, /18:00/)
  assert.match(html, /Film &lt;&amp;&quot;/)
  assert.match(html, /Keel: eesti. Subtiitrid: inglise/)
  assert.match(html, /https:\/\/example.com\/ticket\?a=1&amp;b=2/)
  assert.doesNotMatch(html, /Expired|Tomorrow|Other city/)
})

test('cinema selection excludes other cinemas and unsafe links are not emitted', () => {
  const html = renderSeoShowings([
    { ...showing, bookingUrl: 'javascript:alert(1)' },
    { ...showing, title: 'Other cinema', cinema: 'Other' },
  ], { ...options, cinema: 'Apollo Kino Keila' })
  assert.doesNotMatch(html, /Other cinema|javascript:|<a /)
  assert.match(html, /Apollo Kino Keila/)
})

test('Tallinn includes Viimsi consistently with the interactive view', () => {
  assert.match(renderSeoShowings([{ ...showing, city: 'Viimsi', title: 'Viimsi film' }], { ...options, city: 'Tallinn' }), /Viimsi film/)
})

test('tomorrow and all-city selections preserve the requested date', () => {
  const html = renderSeoShowings([
    showing,
    { ...showing, title: 'Tomorrow', city: 'Tartu', startsAt: '2026-11-28T09:00:00' },
  ], { ...options, city: 'all', dateKey: '2026-11-28', minimumDateTime: '2026-11-28T00:00:00' })
  assert.match(html, /Tomorrow/)
  assert.doesNotMatch(html, /Film &lt;/)
})
