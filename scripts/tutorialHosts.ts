// Which outside servers the tutorials' commands download from, and what the
// daily check (check-tutorial-hosts.ts) records about one that stops answering.
export interface HostUse {
  // ids in the docs collection, such as `tutorials/local_ancestry`
  pages: string[]
  // literal URLs on the host, to ask for
  urls: string[]
}

export interface HostStatus {
  checked: string
  // the hosts that did not answer at the last check
  hosts: Record<string, { since: string; misses: number; pages: string[] }>
}

// Ours, or up as long as the code itself can be fetched
const NOT_ASKED =
  /(^|\.)(jbrowse\.org|github\.com|githubusercontent\.com|openxmlformats\.org|example\.(com|org))$/

const FENCE = /^```[^\n]*\n(.*?)^```/gms
const URL_TEXT = /https?:\/\/[^\s"'`\\)<>|;,]+/g

// `${BASE}/file` names a host only where the variable is set
function urlsIn(code: string) {
  return code
    .split('\n')
    .filter(line => !/^\s*(#|\/\/)/.test(line))
    .flatMap(line => line.match(URL_TEXT) ?? [])
}

export function buildScripts(page: string) {
  return [...new Set(page.match(/\bbuild_\w+\.sh\b/g))]
}

export function tutorialHosts(
  // the code each page runs: its fences, and its build scripts
  codeByPage: Record<string, string>,
) {
  const hosts: Record<string, HostUse> = {}
  for (const [page, code] of Object.entries(codeByPage)) {
    for (const url of urlsIn(code)) {
      const host = /^https?:\/\/([\w.-]+\.[a-z]{2,})(?=[/:?#]|$)/i.exec(
        url,
      )?.[1]
      const ours = url.includes('s3.amazonaws.com/jbrowse.org/')
      if (host && !ours && !NOT_ASKED.test(host)) {
        const use = (hosts[host] ??= { pages: [], urls: [] })
        if (!use.pages.includes(page)) {
          use.pages.push(page)
        }
        if (!/[${}*]/.test(url) && !use.urls.includes(url)) {
          use.urls.push(url)
        }
      }
    }
  }
  return hosts
}

export function fences(markdown: string) {
  return [...markdown.matchAll(FENCE)].map(m => m[1]!).join('\n')
}

export function nextStatus(
  previous: HostStatus | undefined,
  // the hosts that did not answer, with the pages that need them
  down: Record<string, string[]>,
  now: string,
): HostStatus {
  return {
    checked: now,
    hosts: Object.fromEntries(
      Object.entries(down).map(([host, pages]) => {
        const last = previous?.hosts[host]
        return [
          host,
          { since: last?.since ?? now, misses: (last?.misses ?? 0) + 1, pages },
        ]
      }),
    ),
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

export function longDown(status: HostStatus, days: number) {
  return Object.entries(status.hosts).filter(
    ([, { since }]) =>
      Date.parse(status.checked) - Date.parse(since) >= days * DAY_MS,
  )
}
