import assert from 'node:assert/strict'
import { test } from 'node:test'

import { dayBefore, digest, parseCrash, signature } from './src/crash.mjs'

const crash = {
  source: 'boundary',
  message: 'TypeError: x is undefined',
  stack: 'f@static/js/main.1.js:1:2\ng@static/js/main.1.js:3:4',
  version: '5.0.0',
  electron: false,
}

test('a crash keeps its known fields only', () => {
  assert.deepEqual(parseCrash(JSON.stringify({ ...crash, extra: 1 })), crash)
})

test('a body that is not a crash is refused', () => {
  for (const body of [
    undefined,
    'not json',
    'null',
    JSON.stringify({ ...crash, source: 'other' }),
    JSON.stringify({ ...crash, message: ' ' }),
    JSON.stringify({ ...crash, version: 'latest' }),
    JSON.stringify({ ...crash, version: '5.0.0-1' }),
  ]) {
    assert.equal(parseCrash(body), undefined)
  }
})

test('text a stranger posts cannot carry a link or a free stack', () => {
  const parsed = parseCrash(
    JSON.stringify({
      ...crash,
      message: 'visit\r\nhttps://evil.example/login or www.evil.example now',
      stack:
        'Dear admin\nf@static/js/a.js:1:2\nCaused by: go to evil.example/x',
    }),
  )
  assert.equal(parsed.message, 'visit <path> or <path> now')
  assert.equal(parsed.stack, 'f@static/js/a.js:1:2\nCaused by: go to <path>')
})

test('a signature ignores numbers and lower frames, not the top frame', () => {
  const at = (message, stack) => signature({ message, stack })
  assert.equal(at('row 5 of 9', 'f@a:1:2\nx'), at('row 77 of 80', 'f@a:1:2\ny'))
  assert.notEqual(at('row 5', 'f@a:1:2'), at('row 5', 'f@a:1:3'))
})

test('the digest covers the day before it runs', () => {
  assert.equal(dayBefore(new Date('2027-01-01T13:00:00Z')), '2026-12-31')
})

test('the digest puts new crashes first, then the most frequent', () => {
  const row = fields => ({
    ...crash,
    versions: ['5.0.0'],
    desktop: 0,
    ...fields,
  })
  const { subject, text } = digest('2026-12-31', [
    row({ message: 'rare', count: 2, isNew: false }),
    row({ message: 'common', count: 900, isNew: false }),
    row({ message: 'fresh', count: 1, isNew: true }),
  ])
  assert.equal(
    subject,
    'JBrowse crashes 2026-12-31: 3 distinct crashes, 1 new, 903 reports',
  )
  assert.ok(text.indexOf('fresh') < text.indexOf('common'))
  assert.ok(text.indexOf('common') < text.indexOf('rare'))
})

test('a long day says how many crashes it left out', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({
    ...crash,
    message: `m${i}`,
    count: 1,
    isNew: false,
    versions: ['5.0.0'],
    desktop: 0,
  }))
  assert.match(digest('2026-12-31', many).text, /and 10 more in the table/)
  assert.match(digest('2026-12-31', many, true).text, /more distinct crashes/)
})
