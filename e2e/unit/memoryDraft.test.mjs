import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MEMORY_DRAFT_TTL_MS, memoryDraftExpired, memoryDraftHasContent, parseMemoryDraft } from '../../src/features/memories/draft.ts'

const empty = {
  placeId: null,
  label: '',
  date: '',
  mood: null,
  note: '',
  idea: '',
  sendAnon: false,
  photoCount: 0,
}

test('a draft needs a place, a date, a mood, words, or a photo', () => {
  assert.equal(memoryDraftHasContent(empty), false)
  assert.equal(memoryDraftHasContent({ ...empty, note: '  the gate  ' }), true)
  assert.equal(memoryDraftHasContent({ ...empty, label: '   ' }), false)
  assert.equal(memoryDraftHasContent({ ...empty, photoCount: 1 }), true)
  assert.equal(memoryDraftHasContent({ ...empty, sendAnon: true }), true)
  assert.equal(memoryDraftHasContent({ ...empty, proposalKind: 'lake' }), true)
})

test('a draft lasts 30 days from the last change', () => {
  const updatedAt = 1_000
  assert.equal(memoryDraftExpired(updatedAt, updatedAt + MEMORY_DRAFT_TTL_MS - 1), false)
  assert.equal(memoryDraftExpired(updatedAt, updatedAt + MEMORY_DRAFT_TTL_MS), true)
})

test('a stored draft keeps the words and drops an unknown mood or an old date', () => {
  const now = 1_700_000_000_000
  const fresh = {
    updatedAt: now - 1_000,
    placeId: 'place-1',
    label: '',
    precision: 'day',
    date: '2020-05-01',
    mood: 'nope',
    note: 'the gate',
    idea: '',
    sendAnon: false,
    photoCount: 2,
  }
  const parsed = parseMemoryDraft(JSON.stringify(fresh), now)
  assert.equal(parsed?.note, 'the gate')
  assert.equal(parsed?.mood, null)
  assert.equal(parsed?.placeId, 'place-1')
  assert.equal(parsed?.proposalKind, null)
  const withKind = parseMemoryDraft(JSON.stringify({ ...fresh, proposalKind: 'onsen' }), now)
  assert.equal(withKind?.proposalKind, 'onsen')
  // A draft from before lake / mountain / sea folded into nature reads as nature.
  assert.equal(parseMemoryDraft(JSON.stringify({ ...fresh, proposalKind: 'mountain' }), now)?.proposalKind, 'nature')
  assert.equal(parseMemoryDraft(JSON.stringify({ ...fresh, proposalKind: 'castle' }), now)?.proposalKind, null)
  assert.equal(parsed?.photoCount, 2)
  assert.equal(parseMemoryDraft(JSON.stringify({ ...fresh, updatedAt: now - MEMORY_DRAFT_TTL_MS }), now), null)
  assert.equal(parseMemoryDraft('{', now), null)
  assert.equal(parseMemoryDraft(JSON.stringify({ ...fresh, note: '   ', placeId: null, date: '', photoCount: 0 }), now), null)
})
