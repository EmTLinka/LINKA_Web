import assert from 'node:assert/strict'
import { test } from 'node:test'

import { checkpointSequences, distancesToCheckpoints } from '../../src/features/journey/checkpointOrder.ts'

const A = { id: 'a', name: '尖閣湾', lat: 0, lng: 0 }
const B = { id: 'b', name: 'トキの森', lat: 0, lng: 0.01 }
const FAR = { id: 'c', name: '遠い場所', lat: 0, lng: 0.05 }
const checkpoints = [A, B, FAR]

test('distances are nearest first', () => {
  const rows = distancesToCheckpoints({ lat: 0, lng: 0 }, checkpoints)
  assert.deepEqual(rows.map((row) => row.checkpoint.id), ['a', 'b', 'c'])
  assert.equal(rows[0].metres, 0)
  assert.ok(rows[1].metres < 3000 && rows[2].metres > 3000)
})

test('two photos in time become the nearer order, and a far checkpoint is left out', () => {
  const sequences = checkpointSequences(
    [
      { takenAt: '2019-08-12T16:00:00', coords: { lat: 0, lng: 0.01 } },
      { takenAt: '2019-08-12T10:00:00', coords: { lat: 0, lng: 0 } },
    ],
    checkpoints,
  )
  assert.equal(sequences[0].names.join(' → '), '尖閣湾 → トキの森')
  assert.ok(sequences.every((sequence) => !sequence.names.includes('遠い場所')))
})

test('within 20 km the photo is given only its nearest checkpoint', () => {
  const sequences = checkpointSequences([{ takenAt: null, coords: { lat: 0, lng: 0.08 } }], checkpoints)
  assert.deepEqual(
    sequences.map((sequence) => sequence.names.join(' → ')),
    ['遠い場所'],
  )
  assert.ok(sequences[0].metres > 3000 && sequences[0].metres <= 20_000)
})

test('a photo more than 20 km from every checkpoint suggests nothing', () => {
  const sequences = checkpointSequences([{ takenAt: null, coords: { lat: 0, lng: 0.3 } }], checkpoints)
  assert.deepEqual(sequences, [])
})

test('two photos at the same checkpoint are one stop', () => {
  const [first] = checkpointSequences(
    [
      { takenAt: '2019-08-12T10:00:00', coords: { lat: 0, lng: 0 } },
      { takenAt: '2019-08-12T11:00:00', coords: { lat: 0, lng: 0.001 } },
    ],
    checkpoints,
  )
  assert.deepEqual(first.names, ['尖閣湾'])
})

test('photos without a clock keep the order they were given', () => {
  const [first] = checkpointSequences(
    [
      { takenAt: null, coords: { lat: 0, lng: 0.01 } },
      { takenAt: null, coords: { lat: 0, lng: 0 } },
    ],
    [A, B],
  )
  assert.equal(first.names.join(' → '), 'トキの森 → 尖閣湾')
})
