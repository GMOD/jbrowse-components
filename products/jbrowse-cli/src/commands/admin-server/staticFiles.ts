import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

import type http from 'node:http'

// what a JBrowse web build is made of; a data file the app reads by byte range
// needs no type
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

/**
 * The bytes a `Range` header asks for, `undefined` for the whole file (no
 * header, or one this does not serve, such as several ranges, which a server
 * may answer in full), or `'unsatisfiable'` when it starts past the end.
 */
export function parseRange(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '')
  const [, first = '', last = ''] = match ?? []
  if (!match || (first === '' && last === '')) {
    return undefined
  }
  if (first === '') {
    const suffix = Number(last)
    return suffix === 0 || size === 0
      ? ('unsatisfiable' as const)
      : { start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(first)
  const end = last === '' ? size - 1 : Math.min(Number(last), size - 1)
  return start >= size || end < start
    ? ('unsatisfiable' as const)
    : { start, end }
}

export function sendText(
  res: http.ServerResponse,
  status: number,
  body: string,
) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end(body)
}

// `stat` before `open`, so a FIFO or a device is refused without being opened,
// which would block
async function statOf(file: string) {
  try {
    return await fs.promises.stat(file)
  } catch {
    return undefined
  }
}

/**
 * Serves a file under `baseDir` for a GET or HEAD, with single byte ranges: the
 * same directory holds the BAM and CRAM files the app fetches by range, where a
 * 200 with the whole file or a 206 with the wrong slice is a corrupt read.
 *
 * A path is contained by its spelling, not by where links lead, so the links
 * `--load symlink` makes are served as what they point to. A directory answers
 * with its index.html and is never listed. A redirect to the directory keeps
 * the query, and with it the `adminKey` of `/sub?adminKey=…`.
 */
export async function serveStatic({
  req,
  res,
  url,
  baseDir,
}: {
  req: http.IncomingMessage
  res: http.ServerResponse
  url: URL
  baseDir: string
}) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    sendText(res, 405, 'Method Not Allowed')
    return
  }
  let pathname: string
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    sendText(res, 400, 'Bad Request')
    return
  }
  const root = path.resolve(baseDir)
  const target = path.join(root, pathname)
  // joined, so a root that already ends in a separator gains no second one
  if (!`${target}${path.sep}`.startsWith(path.join(root, path.sep))) {
    sendText(res, 400, 'Bad Request')
    return
  }

  let file = target
  let stats = await statOf(file)
  if (stats?.isDirectory()) {
    if (!url.pathname.endsWith('/')) {
      // one leading slash, or the browser reads `//host` as another site
      const here = url.pathname.replace(/^\/+/, '/')
      res.writeHead(301, { Location: `${here}/${url.search}` })
      res.end()
      return
    }
    file = path.join(target, 'index.html')
    stats = await statOf(file)
  }
  if (!stats?.isFile()) {
    sendText(res, 404, 'Not Found')
    return
  }
  let handle: fs.promises.FileHandle
  try {
    handle = await fs.promises.open(file, 'r')
  } catch (error) {
    const denied = (error as NodeJS.ErrnoException).code === 'EACCES'
    sendText(res, denied ? 403 : 404, denied ? 'Forbidden' : 'Not Found')
    return
  }

  try {
    const { size } = stats
    const lastModified = stats.mtime.toUTCString()
    // a range is a GET's, and one conditional on a version this file no longer
    // is gets the whole file, not a slice of the new one
    const ifRange = req.headers['if-range']
    const range =
      req.method === 'GET' && (!ifRange || ifRange === lastModified)
        ? parseRange(req.headers.range, size)
        : undefined
    res.setHeader('Accept-Ranges', 'bytes')
    if (range === 'unsatisfiable') {
      res.setHeader('Content-Range', `bytes */${size}`)
      sendText(res, 416, 'Range Not Satisfiable')
      return
    }
    const { start, end } = range ?? { start: 0, end: size - 1 }
    res.writeHead(range ? 206 : 200, {
      'Content-Type':
        contentTypes[path.extname(file).toLowerCase()] ??
        'application/octet-stream',
      'Content-Length': end - start + 1,
      'Last-Modified': lastModified,
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
    })
    if (req.method === 'HEAD' || size === 0) {
      res.end()
      return
    }
    try {
      await pipeline(
        handle.createReadStream({ start, end, autoClose: false }),
        res,
      )
    } catch {
      // the client went away mid-file, or the read failed after the headers
      // were sent; either way the response is already destroyed
    }
  } finally {
    await handle.close()
  }
}
