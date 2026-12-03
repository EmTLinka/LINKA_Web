import assert from 'node:assert/strict'
import { test } from 'node:test'

import { highlightsFor, KAMO_LAKE_SLUG, SHOW_AREA_BUSINESS_MARKERS, visibleDetails } from '../../src/features/places/highlights.ts'

const kamo = highlightsFor(KAMO_LAKE_SLUG)

test('Kamo Lake has its four categories, in order', () => {
  assert.equal(kamo.title.ja, '湖のまわりで')
  assert.equal(kamo.title.en, 'Around the lake')
  assert.deepEqual(kamo.items.map((i) => i.category), ['oysters', 'sake', 'farms', 'food'])
})

test('every entry carries source, updatedAt and verified', () => {
  for (const item of kamo.items) {
    assert.ok('source' in item && 'verified' in item, item.id)
    assert.match(item.updatedAt, /^\d{4}-\d{2}-\d{2}$/, item.id)
  }
})

test('nothing unconfirmed is invented: unverified entries have no link, source or point', () => {
  for (const item of kamo.items.filter((i) => !i.verified)) {
    assert.equal(item.url, null, item.id)
    assert.equal(item.source, null, item.id)
    assert.equal(item.point, null, item.id)
    assert.equal(visibleDetails({ ...item, url: 'https://example.com' }).url, null, 'an unverified link is never shown')
  }
})

test('a verified entry names its source', () => {
  for (const item of kamo.items.filter((i) => i.verified)) {
    assert.ok(item.source && item.source.includes('https://'), item.id)
    assert.match(item.url, /^https:\/\//, item.id)
  }
  const sake = kamo.items.find((i) => i.category === 'sake')
  assert.equal(sake.operator, '佐渡潜水株式会社')
  assert.ok(!sake.summary.ja.includes('加茂湖'), 'the company ages it on the seabed, not in the lake')
})

test('every photograph is credited, with its licence and source page', () => {
  for (const item of kamo.items.filter((i) => i.photo)) {
    const { photo } = item
    assert.match(photo.base, /^\/places\/around\//, item.id)
    assert.match(photo.credit, /^(Photo: |写真：)/, item.id)
    assert.match(photo.sourceUrl, /^https:\/\//, item.id)
    assert.ok(photo.license && photo.alt.ja && photo.alt.en, item.id)
    assert.ok(['licensed', 'permitted'].includes(photo.permission), item.id)
    if (photo.permission === 'licensed') assert.match(photo.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, item.id)
    assert.ok(visibleDetails(item).photo, item.id)
  }
  assert.equal(visibleDetails({ ...kamo.items[0], photo: { ...kamo.items[2].photo, credit: '' } }).photo, null, 'an uncredited photo is not shown')
})

test("the owners' photographs are used with their permission, credited to them", () => {
  const permitted = kamo.items.filter((i) => i.photo?.permission === 'permitted')
  assert.deepEqual(permitted.map((i) => i.id), ['kamo-oysters', 'kamo-sake', 'kamo-food'])
  for (const item of permitted) assert.match(item.photo.credit, /^写真：/, item.id)
})

test('business markers stay off the map', () => {
  assert.equal(SHOW_AREA_BUSINESS_MARKERS, false)
})

test('other places have no section', () => {
  for (const slug of ['toki-no-mori', 'sado-kinzan', 'shukunegi', 'onogame', 'donden-kogen']) assert.equal(highlightsFor(slug), null)
})
