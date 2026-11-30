// Pure rules of adding a memory: visit dates (no time zone conversion),
// locations suggested from photos, file limits, pin layout, the CSV export and
// who may see a draft.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ideasCsv } from '../../src/features/admin/ideasCsv.ts'
import { localDateOf, storedDateOf } from '../../src/features/memories/dates.ts'
import { draftVisibleTo, DRAFT_DAYS } from '../../src/features/memories/draft.ts'
import { fileProblem, MAX_SOURCE_BYTES } from '../../src/features/memories/limits.ts'
import { locationGroups, metresBetween, nearest } from '../../src/features/memories/location.ts'
import { layoutPins, PIN } from '../../src/features/world/pinLayout.ts'

test('today is the device’s own day, not UTC’s', () => {
  // 00:30 local time is still "yesterday" in UTC east of Greenwich.
  assert.equal(localDateOf(new Date(2026, 7, 5, 0, 30)), '2026-08-05')
  assert.equal(localDateOf(new Date(2026, 0, 1, 23, 59)), '2026-01-01')
})

test('a visit date is stored as written, as precisely as known, never in the future', () => {
  const today = '2026-11-29'
  assert.equal(storedDateOf('2019-08-12', 'day', today), '2019-08-12')
  assert.equal(storedDateOf('2019-08', 'month', today), '2019-08-01')
  assert.equal(storedDateOf('2019-08-12', 'month', today), '2019-08-01')
  assert.equal(storedDateOf('2018', 'year', today), '2018-01-01')
  assert.equal(storedDateOf('', 'day', today), null)
  assert.equal(storedDateOf('2026-11-30', 'day', today), null)
  assert.equal(storedDateOf('2019-02-31', 'day', today), null)
  assert.equal(storedDateOf('1850', 'year', today), null)
})

const shukunegi = { lat: 37.8106, lng: 138.2405 }
const kamo = { lat: 38.0715, lng: 138.4335 }

test('photos taken far apart are separate groups; those without a position are in none', () => {
  const photos = [
    { key: 'a', coords: shukunegi },
    { key: 'b', coords: { lat: shukunegi.lat + 0.002, lng: shukunegi.lng } },
    { key: 'c', coords: kamo },
    { key: 'd', coords: null },
  ]
  const groups = locationGroups(photos)
  assert.deepEqual(groups.map((g) => g.photos.map((p) => p.key)), [['a', 'b'], ['c']])
  assert.deepEqual(locationGroups([{ key: 'd', coords: null }]), [])
})

test('nearby places are offered nearest first, only within reach', () => {
  const places = [{ id: 'kamo', ...kamo }, { id: 'shukunegi', ...shukunegi }]
  assert.deepEqual(nearest(shukunegi, places, 3000).map((c) => c.place.id), ['shukunegi'])
  assert.ok(metresBetween(shukunegi, kamo) > 30000)
})

test('only phone photo formats, within size', () => {
  assert.equal(fileProblem({ type: 'image/jpeg', name: 'a.jpg', size: 1000 }), null)
  assert.equal(fileProblem({ type: '', name: 'IMG_1.HEIC', size: 1000 }), null)
  assert.equal(fileProblem({ type: 'video/quicktime', name: 'a.mov', size: 1000 }), 'type')
  assert.equal(fileProblem({ type: 'image/gif', name: 'a.gif', size: 1000 }), 'type')
  assert.equal(fileProblem({ type: 'image/svg+xml', name: 'a.svg', size: 10 }), 'type')
  assert.equal(fileProblem({ type: 'image/jpeg', name: 'a.jpg', size: MAX_SOURCE_BYTES + 1 }), 'size')
})

test('pins never cover one another; places too close to show apart become one group', () => {
  const placed = layoutPins([
    { key: 'a', x: 200, y: 400 },
    { key: 'b', x: 210, y: 405 },
    { key: 'c', x: 204, y: 398 },
    { key: 'd', x: 205, y: 402 },
    { key: 'e', x: 202, y: 401 },
    { key: 'f', x: 207, y: 399 },
    { key: 'g', x: 203, y: 404 },
    { key: 'h', x: 60, y: 100 },
  ])
  for (const a of placed) for (const b of placed) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= PIN, 'no overlap')
  assert.deepEqual(placed.flatMap((p) => p.keys).sort(), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 'every place is reachable')
  assert.ok(placed.some((p) => p.keys.length > 1))
  assert.deepEqual(placed.find((p) => p.keys.includes('h')).keys, ['h'])
})

test('the ideas export has no author and runs no formula', () => {
  const csv = ideasCsv([{ place_id: 'x', place_name: '宿根木', place_slug: 'shukunegi', latitude: 37.8, longitude: 138.2, idea: '=HYPERLINK("http://evil")', consented_on: '2026-11-29' }])
  assert.match(csv, /^﻿place_name,place_slug,latitude,longitude,consented_on,idea\r\n/)
  assert.match(csv, /"'=HYPERLINK\(""http:\/\/evil""\)"/)
  assert.ok(!csv.includes('place_id') && !csv.includes('user'))
})

test('a draft is a guest’s or its owner’s, and expires', () => {
  const now = Date.now()
  assert.equal(draftVisibleTo({ owner: null, savedAt: now }, null, now), true)
  assert.equal(draftVisibleTo({ owner: null, savedAt: now }, 'u1', now), true)
  assert.equal(draftVisibleTo({ owner: 'u1', savedAt: now }, 'u1', now), true)
  assert.equal(draftVisibleTo({ owner: 'u1', savedAt: now }, 'u2', now), false)
  assert.equal(draftVisibleTo({ owner: 'u1', savedAt: now }, null, now), false)
  assert.equal(draftVisibleTo({ owner: null, savedAt: now - (DRAFT_DAYS + 1) * 86400000 }, null, now), false)
})
