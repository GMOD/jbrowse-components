export function response(error) {
  return error
    ? {
        statusCode: '400',
        body: error,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    : {
        statusCode: '204',
        headers: { 'Access-Control-Allow-Origin': '*' },
      }
}

function lowerCased(headers) {
  return Object.fromEntries(
    Object.entries(headers ?? {}).map(([name, value]) => [
      name.toLowerCase(),
      value,
    ]),
  )
}

function takeCounts(stats, prefix) {
  const counts = {}
  for (const key of Object.keys(stats)) {
    if (key.startsWith(prefix)) {
      counts[key.slice(prefix.length)] = Number.parseInt(stats[key], 10)
      delete stats[key]
    }
  }
  return counts
}

function refererHost(referer) {
  if (!referer || !URL.canParse(referer)) {
    return null
  }
  const { host } = new URL(referer)
  return host.startsWith('www.') ? host.slice(4) : host
}

export function buildStats(event, now = Date.now()) {
  const stats = { ...event.queryStringParameters }
  const headers = lowerCased(event.headers)
  const product = stats.jb2 === 'true' ? 'jb2' : 'jb1'
  delete stats.jb2

  stats.timestamp = now
  stats.remoteAddress = headers['x-forwarded-for'] || null
  stats.userAgent = headers['user-agent'] || null
  stats.referer = headers.referer || null
  stats.acceptLanguage = headers['accept-language'] || null
  stats.acceptCharset = headers['accept-charset'] || null
  stats.host = refererHost(stats.referer)
  stats.trackTypes = takeCounts(stats, 'track-types-')
  stats.sessionTrackTypes =
    stats['session-tracks-count'] > 0
      ? takeCounts(stats, 'sessionTrack-types-')
      : {}

  return { product, stats }
}
