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

// a link's `&password=` is how an older one carried its share key
const KEY_PARAMS = ['password', 'adminKey']

/**
 * The page url without the keys in it: the one at the end of a `share-` value,
 * and any of `KEY_PARAMS`
 */
export function withoutKeys(href: string) {
  const url = new URL(href)
  const params = pageUrlParams(url)
  const isShare = params.get('session')?.startsWith(SHARE_PREFIX)
  const keys = KEY_PARAMS.filter(key => params.has(key))
  if (!isShare && !keys.length) {
    return href
  }
  if (isShare) {
    params.set('session', `${SHARE_PREFIX}redacted`)
  }
  for (const key of keys) {
    params.set(key, 'redacted')
  }
  url[paramsInHash(url) ? 'hash' : 'search'] = params.toString()
  return url.href
}
