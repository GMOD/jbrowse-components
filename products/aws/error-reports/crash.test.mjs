import assert from 'node:assert/strict'
import { test } from 'node:test'

import { dayBefore, digest, parseCrash, signature } from './src/crash.mjs'

const crash = {
  source: 'boundary',
  message: 'TypeError: property of undefined',
  stack: 'static/js/main.6fea6e49.js:1:2\nother script',
  version: '5.0.0',
  electron: false,
}

test('a crash keeps its known fields only', () => {
  assert.deepEqual(parseCrash(JSON.stringify({ ...crash, extra: 1 })), crash)
})

test('a build of main is named by its commit', () => {
  const version = '5.0.0-rc.3+8988a66d01'
  assert.equal(
    parseCrash(JSON.stringify({ ...crash, version })).version,
    version,
  )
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
    JSON.stringify({ ...crash, version: '5.0.0+evil.example' }),
  ]) {
    assert.equal(parseCrash(body), undefined)
  }
})

test('text a stranger posts is refused, and a free stack line dropped', () => {
  for (const message of [
    'Visit https://evil.example/login',
    'Error: go to evil.example',
    'Error: a\nb',
  ]) {
    assert.equal(parseCrash(JSON.stringify({ ...crash, message })), undefined)
  }
  const stack =
    'Dear admin\nstatic/js/a.0123abcd.js:1:2\nCaused by: go to evil.example/x\nCaused by: TypeError'
  assert.equal(
    parseCrash(JSON.stringify({ ...crash, stack })).stack,
    'static/js/a.0123abcd.js:1:2\nCaused by: TypeError',
  )
})

test('a Desktop script is kept without the folder it is installed in', () => {
  const stack =
    'app.asar/main.a0896616.js:1:2\n/home/jo/app.asar/main.a0896616.js:1:2'
  assert.equal(
    parseCrash(JSON.stringify({ ...crash, stack })).stack,
    'app.asar/main.a0896616.js:1:2',
  )
})

test('a signature ignores lower frames, not the top frame', () => {
  const at = stack => signature({ message: 'Error', stack })
  assert.equal(at('a:1:2\nx'), at('a:1:2\ny'))
  assert.notEqual(at('a:1:2'), at('a:1:3'))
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
