const cors = { 'Access-Control-Allow-Origin': '*' }

// JBrowse 1 pings from an <img>, which wants an image back
const pixelGif = 'R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='

export function errorResponse(message, statusCode = 400) {
  return {
    statusCode,
    body: message,
    headers: { 'Content-Type': 'application/json', ...cors },
  }
}

export function pingResponse(product) {
  return product === 'jb1'
    ? {
        statusCode: 200,
        body: pixelGif,
        isBase64Encoded: true,
        headers: { 'Content-Type': 'image/gif', ...cors },
      }
    : { statusCode: 204, headers: cors }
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

// The page address up to its query string or fragment. A query can carry a
// config URL or a share link's password, and JBrowse keeps its own state in
// the hash, so the path is all analytics keeps.
function withoutQuery(referer) {
  if (!referer) {
    return null
  }
  const end = referer.search(/[?#]/)
  return end === -1 ? referer : referer.slice(0, end)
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
  stats.remoteAddress =
    headers['x-forwarded-for'] ||
    event.requestContext?.identity?.sourceIp ||
    null
  stats.userAgent = headers['user-agent'] || null
  stats.referer = withoutQuery(headers.referer)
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
