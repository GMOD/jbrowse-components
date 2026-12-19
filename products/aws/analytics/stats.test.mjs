import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildStats, errorResponse, pingResponse } from './stats.mjs'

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

test('the referer keeps its path and drops its query and fragment', () => {
  const referer = value =>
    buildStats({ queryStringParameters: {}, headers: { referer: value } }).stats
      .referer
  assert.equal(
    referer('https://jbrowse.org/code/jb2/?session=share-abc&password=xyz'),
    'https://jbrowse.org/code/jb2/',
  )
  assert.equal(
    referer('https://example.org/jb#loc=chr1'),
    'https://example.org/jb',
  )
  assert.equal(referer('https://example.org/jb/'), 'https://example.org/jb/')
  assert.equal(referer('not a url?config=x'), 'not a url')
  assert.equal(
    buildStats({ queryStringParameters: {}, headers: {} }).stats.referer,
    null,
  )
})

test('without X-Forwarded-For the client address comes from the request context', () => {
  const { stats } = buildStats({
    queryStringParameters: {},
    headers: {},
    requestContext: { identity: { sourceIp: '5.6.7.8' } },
  })
  assert.equal(stats.remoteAddress, '5.6.7.8')
})

test('a JBrowse 2 ping is answered with an empty 204', () => {
  const { statusCode, body } = pingResponse('jb2')
  assert.equal(statusCode, 204)
  assert.equal(body, undefined)
})

test('a JBrowse 1 ping, sent from an <img>, is answered with a 1x1 GIF', () => {
  const { statusCode, body, isBase64Encoded, headers } = pingResponse('jb1')
  assert.equal(statusCode, 200)
  assert.equal(headers['Content-Type'], 'image/gif')
  assert.equal(isBase64Encoded, true)
  const gif = Buffer.from(body, 'base64')
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a')
  assert.deepEqual([gif.readUInt16LE(6), gif.readUInt16LE(8)], [1, 1])
  assert.equal(gif.at(-1), 0x3b)
})

test('an error carries its status, a 400 unless given', () => {
  assert.equal(errorResponse('down', 502).statusCode, 502)
  const { statusCode, body } = errorResponse('bad')
  assert.equal(statusCode, 400)
  assert.equal(body, 'bad')
})
