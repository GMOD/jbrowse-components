// what URL parsing drops before it reads a scheme: control characters and
// spaces at either end, and a tab or line break anywhere
const DROPPED_BY_URL = /^[\0- ]+|[\0- ]+$|[\t\n\r]/g

function isRootedPath(uri: string) {
  return /^([\\/]|[a-z]:[\\/])/i.test(uri)
}

function decoded(pathname: string) {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

/**
 * The local path a `file:` URI or a bare absolute path names, or undefined for
 * anything else, reading the URI as URL parsing does. A Windows URL parses as
 * `/C:/data/x.bam`, whose leading slash is part of the URL grammar rather than
 * the path, and a host is a network share: `\\server\share\x.bam` is
 * `file://server/share/x.bam`.
 */
export function uriToLocalPath(uri: string) {
  const url = uri.replaceAll(DROPPED_BY_URL, '')
  const rooted = [uri, url].find(isRootedPath)
  if (rooted !== undefined) {
    return rooted
  }
  if (!/^file:/i.test(url) || !URL.canParse(url)) {
    return undefined
  }
  const { host, pathname } = new URL(url)
  const path = decoded(pathname)
  return host && host !== 'localhost'
    ? `//${host}${path}`
    : /^\/[a-z]:/i.test(path)
      ? path.slice(1)
      : path
}
