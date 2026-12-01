import assert from 'node:assert/strict'
import { test } from 'node:test'

import { memoryCanSave } from '../../src/features/memories/canSave.ts'

test('a note or a mood enables save', () => {
  assert.equal(memoryCanSave({ note: 'the gate', mood: null }), true)
  assert.equal(memoryCanSave({ note: '   ', mood: 'calm' }), true)
})

test('an empty form does not enable save', () => {
  assert.equal(memoryCanSave({ note: '', mood: null }), false)
  assert.equal(memoryCanSave({ note: '   ', mood: null }), false)
})
