import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PROPOSAL_KINDS, proposalKindOf } from '../../src/features/journey/proposalKind.ts'

test('a proposal kind is one of the choices', () => {
  for (const kind of PROPOSAL_KINDS) assert.equal(proposalKindOf(kind), kind)
  assert.equal(proposalKindOf('castle'), null)
  assert.equal(proposalKindOf(''), null)
  assert.equal(proposalKindOf(null), null)
})
