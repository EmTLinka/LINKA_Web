import assert from 'node:assert/strict'
import { test } from 'node:test'

import { proposalAnchor } from '../../src/features/journey/proposalPin.ts'

const ON = { lat: 38.05, lng: 138.35 }
const OFF = { lat: 35.68, lng: 139.76 }

test('a photo on the island places the mark there', () => {
  assert.deepEqual(proposalAnchor([{ coords: null }, { coords: ON }, { coords: OFF }]), { lng: ON.lng, lat: ON.lat })
})

test('no photo, no position, or a photo off the island leaves the map empty', () => {
  assert.equal(proposalAnchor([]), null)
  assert.equal(proposalAnchor([{ coords: null }]), null)
  assert.equal(proposalAnchor([{ coords: OFF }]), null)
})
