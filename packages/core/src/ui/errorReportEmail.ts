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

/**
 * The page url without what decrypts a shared session: the key at the end of a
 * `share-` value, and an older link's `&password=`
 */
export function withoutShareKey(href: string) {
  const url = new URL(href)
  const params = pageUrlParams(url)
  const isShare = params.get('session')?.startsWith(SHARE_PREFIX)
  if (!isShare && !params.has('password')) {
    return href
  }
  if (isShare) {
    params.set('session', `${SHARE_PREFIX}redacted`)
  }
  if (params.has('password')) {
    params.set('password', 'redacted')
  }
  url[paramsInHash(url) ? 'hash' : 'search'] = params.toString()
  return url.href
}
