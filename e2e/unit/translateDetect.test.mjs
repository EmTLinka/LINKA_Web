import assert from 'node:assert/strict'
import { test } from 'node:test'

import { guessLanguage, offersTranslation } from '../../src/features/translate/detect.ts'

test('the language of a text, roughly', () => {
  assert.equal(guessLanguage('海が本当にきれいで、ちょっと沖縄に来たみたい！'), 'ja')
  assert.equal(guessLanguage('这里的海真的很美。'), 'zh-Hans')
  assert.equal(guessLanguage('Rice terraces running down to the sea.'), 'en')
  assert.equal(guessLanguage('🌊🌊 2025'), null)
})

test('a translation is offered only for another language', () => {
  assert.equal(offersTranslation('海がきれい', 'en'), true)
  assert.equal(offersTranslation('海がきれい', 'ja'), false)
  assert.equal(offersTranslation('The sea is lovely.', 'en'), false)
  assert.equal(offersTranslation('The sea is lovely.', 'zh-Hans'), true)
  assert.equal(offersTranslation('', 'en'), false)
  assert.equal(offersTranslation(null, 'en'), false)
})
