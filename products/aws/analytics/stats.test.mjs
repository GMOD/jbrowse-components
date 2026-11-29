import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildStats, response } from './stats.mjs'

test('request headers are read whatever their case', () => {
  const { stats } = buildStats({
    queryStringParameters: {},
    headers: {
      'user-agent': 'Mozilla',
      referer: 'https://www.example.org/jbrowse',
      'accept-language': 'en',
      'x-forwarded-for': '1.2.3.4',
    },
  })
  assert.equal(stats.userAgent, 'Mozilla')
  assert.equal(stats.acceptLanguage, 'en')
  assert.equal(stats.remoteAddress, '1.2.3.4')
  assert.equal(stats.host, 'example.org')
})

test('title-cased request headers are read too', () => {
  const { stats } = buildStats({
    queryStringParameters: {},
    headers: { 'User-Agent': 'Mozilla', Referer: 'https://example.org/' },
  })
  assert.equal(stats.userAgent, 'Mozilla')
  assert.equal(stats.referer, 'https://example.org/')
})

test('a ping is answered with an empty 204', () => {
  const { statusCode, body } = response()
  assert.equal(statusCode, '204')
  assert.equal(body, undefined)
})

test('an error is answered with a 400 carrying the message', () => {
  const { statusCode, body } = response('bad')
  assert.equal(statusCode, '400')
  assert.equal(body, 'bad')
})
