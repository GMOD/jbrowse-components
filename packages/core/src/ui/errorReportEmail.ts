import {
  SHARE_PREFIX,
  pageUrlParams,
  paramsInHash,
} from '../util/sessionParam.ts'

export const ERROR_REPORT_EMAIL = 'jbrowse2@berkeley.edu'

const errorReportUrl = 'https://api.jbrowse.org/errors/v1/report'

export async function sendErrorReport(fields: {
  report: string
  comment: string
  email: string
}) {
  const response = await fetch(errorReportUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(fields),
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
}

// a link's `&password=` is how an older one carried its share key, and a
// presigned address nested unencoded spills its own query into the page's
const KEY_PARAM = /^(password|adminKey|x-(amz|goog)-.*|sig|signature|token)$/i

/**
 * `text` with the query and the login of each address in it redacted, since a
 * presigned address carries its signature in the query
 */
export function withoutUrlSecrets(text: string) {
  // matched whole before its query is looked for, so a long run holding no `?`
  // is scanned once
  return text
    .replaceAll(/\/\/[^\s"',]*/g, address =>
      address.replace(/[?#].*/, '?redacted'),
    )
    .replaceAll(/\/\/[^/?#\s"']*@/g, '//redacted@')
}

/**
 * The page url without the secrets in it: the key at the end of a `share-`
 * value, any `KEY_PARAM`, and the query and login of an address a param
 * holds
 */
export function withoutKeys(href: string) {
  const url = new URL(href)
  const params = [...pageUrlParams(url)]
  const redacted = params.map(([key, value]) => [
    key,
    KEY_PARAM.test(key)
      ? 'redacted'
      : key === 'session' && value.startsWith(SHARE_PREFIX)
        ? `${SHARE_PREFIX}redacted`
        : withoutUrlSecrets(value),
  ])
  if (redacted.every(([, value], i) => value === params[i]![1])) {
    return href
  }
  url[paramsInHash(url) ? 'hash' : 'search'] = new URLSearchParams(
    redacted,
  ).toString()
  return url.href
}
