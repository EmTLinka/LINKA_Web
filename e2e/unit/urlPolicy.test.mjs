import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isHttpsReferenceUrl, reasonContainsUrl } from '../../src/features/community/urlPolicy.ts'

test('a reason may be ordinary prose', () => {
  assert.equal(reasonContainsUrl('Honest words about the harbour, and the best hour to go.'), false)
  assert.equal(reasonContainsUrl('正直な言葉で、数行あれば十分です。'), false)
  assert.equal(reasonContainsUrl('the word https on its own'), false)
  assert.equal(reasonContainsUrl('www without a dot'), false)
  assert.equal(reasonContainsUrl('orbit.ly is a longer name'), false)
})

test('a reason is rejected when it carries a web address', () => {
  for (const text of [
    'See https://example.com/place',
    'See HTTP://example.com',
    'hidden https ://example.com',
    'the site is www.example.com',
    'www . example.com',
    'bit.ly/abc',
    'via t.co/xyz',
    'ｈｔｔｐ：／／example.com',
    `http${String.fromCharCode(0x200b)}://example.com`,
  ]) {
    assert.equal(reasonContainsUrl(text), true, text)
  }
})

test('reference_url is https only', () => {
  assert.equal(isHttpsReferenceUrl('https://example.com/cove'), true)
  assert.equal(isHttpsReferenceUrl('  HTTPS://Example.COM/a?q=1#here  '), true)
  assert.equal(isHttpsReferenceUrl('https://example.com:443/a'), true)

  for (const link of [
    'http://example.com',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'https://user:pass@example.com',
    'https://example.com/foo bar',
    'https://localhost',
    'https://example.com\\@evil.test',
    'not a url',
  ]) {
    assert.equal(isHttpsReferenceUrl(link), false, link)
  }
})
