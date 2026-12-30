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

// every line a stored stack holds has passed framePattern, since stackLines
// dropped the rest before it was stored
test('a signature ignores lower frames, not the top frame', () => {
  const at = stack => signature({ message: 'Error', stack })
  const top = 'static/js/a.0123abcd.js:1:2'
  assert.equal(at(`${top}\nother script`), at(`${top}\nlocal script`))
  assert.notEqual(at(top), at('static/js/a.0123abcd.js:1:3'))
})

test('a signature is the topmost script the app could name', () => {
  const at = stack => signature({ message: 'Error', stack })
  const named = 'static/js/a.0123abcd.js:1:2'
  assert.equal(at(`other script\n${named}\nx`), at(`local script\n${named}\ny`))
  // nothing named: the kinds of script are all there is to go on
  assert.notEqual(at('other script'), at('local script'))
  assert.notEqual(at('app script'), at('local script'))
})

// A wrapper's own machinery sits above the cause it threw, so reading a cause
// label as the top of the stack collapsed every crash wrapped alike into one row
test('a cause label is not the place a crash happened', () => {
  const at = stack => signature({ message: 'Error', stack })
  const wrapped = where =>
    `other script\nCaused by: TypeError\nstatic/js/a.0123abcd.js:1:${where}`
  assert.notEqual(at(wrapped(2)), at(wrapped(9)))
  assert.notEqual(at(wrapped(2)), at('other script\nCaused by: TypeError'))
})

test('a script the app could not name is kept, and its kind with it', () => {
  const stack =
    'plugin script:1:2\napp script\nblob script\nlocal script\nother script'
  assert.equal(parseCrash(JSON.stringify({ ...crash, stack })).stack, stack)
  for (const line of [
    'plugin script',
    'local script:1:2',
    'other script:1:2',
  ]) {
    assert.equal(
      parseCrash(JSON.stringify({ ...crash, stack: line })).stack,
      '',
    )
  }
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
