import assert from 'node:assert/strict'
import { test } from 'node:test'

import { pointAt, pointOnSketch } from '../../src/features/community/components/sketchProjection.ts'

const box = { left: 20, top: 40, width: 100, height: 50 }

function tap(clientX, clientY, svg = box) {
  return {
    clientX,
    clientY,
    currentTarget: { querySelector: () => (svg ? { getBoundingClientRect: () => svg } : null) },
  }
}

test('a tap is read from the drawing, and a tap in the padding stays on the edge', () => {
  assert.deepEqual(pointOnSketch(tap(20, 40)), pointAt(0, 0))
  assert.deepEqual(pointOnSketch(tap(120, 90)), pointAt(1, 1))
  assert.deepEqual(pointOnSketch(tap(70, 65)), pointAt(0.5, 0.5))
  assert.deepEqual(pointOnSketch(tap(8, 30)), pointAt(0, 0))
  assert.deepEqual(pointOnSketch(tap(140, 110)), pointAt(1, 1))
  assert.equal(pointOnSketch(tap(70, 65, null)), null)
})
