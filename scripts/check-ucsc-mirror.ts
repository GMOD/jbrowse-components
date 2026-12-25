// UCSC keeps a copy of its download server in a public Amazon bucket, and the
// demos, docs, figures and scripts here name that copy. The download server is a
// research file server that stops answering a machine for hours after a burst,
// and one figure sweep is such a burst: it blocked ada and lambda in December
// 2026. The hosted genomes' configs are jb2hubs' to move.
//
//   node scripts/check-ucsc-mirror.ts --check   no file here fetches from
//       hgdownload (offline, one of `pnpm check-docs`)
//   node scripts/check-ucsc-mirror.ts           the bucket still serves us, run
//       daily by .github/workflows/ucsc-mirror-canary.yml
//
// The bucket is UCSC's to move or drop, so the canary asks for what a JBrowse
// page needs of it: each file this repo names, a byte range readable from
// another site, and a copy UCSC still refreshes.
//
// If the bucket is gone, put the hgdownload urls back in the files that name it.
// The paths match, bar hs1.chrom.sizes, which has no .txt there. Then list the
// bucket in demos/moved-files.json, which is how a saved Desktop session follows
// (agent-docs/reference/HOSTING.md).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const BUCKET = 'https://genome-browser.s3.amazonaws.com/'
const UPSTREAM = 'https://hgdownload.soe.ucsc.edu/'

const RANGE_FILE = 'goldenPath/hg38/bigZips/hg38.2bit'
// ClinVar changes at UCSC every week or so, and the bucket is refreshed monthly
const FRESH_FILE = 'gbdb/hg38/bbi/clinvar/clinvarMain.bb'
const MAX_AGE_DAYS = 75

const repoRoot = join(import.meta.dirname, '..')

// A test's fixture, a record of what was once written or run, or a generated
// copy of a source that is read here itself
const NOT_FETCHED =
  /\.test\.tsx?$|\.generated\.|^agent-docs\/|^website\/blog\/|^website\/scripts\/(figure-manifest|screenshot-review-plan)|-transcript\.txt$|^scripts\/check-ucsc-mirror\.ts$/

// every address under a host that starts this way, one inside another url's
// query included
function urlsUnder(hostStart: string) {
  const files = execFileSync('git', ['grep', '-lF', `//${hostStart}`], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  const address = new RegExp(
    `https?://${hostStart}[^\\s"'\`)>\\]|,<\\\\&]*`,
    'g',
  )
  return files
    .split('\n')
    .filter(file => file && !NOT_FETCHED.test(file))
    .flatMap(file =>
      [...readFileSync(join(repoRoot, file), 'utf8').matchAll(address)].map(
        m => ({ file, url: m[0].replace(/[.;:*]+$/, '') }),
      ),
    )
}

// What a person opens, which the bucket does not serve: a folder a page links,
// and a hub, whose description pages have other names there
const isForReading = ({ file, url }: { file: string; url: string }) =>
  /\/(hub\.txt|downloads\.html)$/.test(url) ||
  (url.endsWith('/') && file.endsWith('.md'))

function checkNothingFetchesUpstream() {
  return urlsUnder('hgdownload')
    .filter(found => !isForReading(found))
    .map(
      ({ file, url }) =>
        `${file}: ${url}\n    read it from ${BUCKET}${url.replace(/^https?:\/\/[^/]+\//, '')}`,
    )
}

// a stem a script or an adapter appends to is not an object to ask for
const IS_FILE =
  /^admin\/exe\/[^/]+\/\w+$|\.(2bit|bb|bw|bigWig|bigMaf|hic|nh|gz|tbi|txt|sizes|html|bed)$/

// One dropped request is not news, so it takes three before it counts
async function ask(path: string, init?: RequestInit) {
  for (let left = 2; ; left--) {
    const answer = await fetch(BUCKET + path, {
      ...init,
      signal: AbortSignal.timeout(30_000),
    }).catch(() => undefined)
    if ((answer && answer.status < 500) || left === 0) {
      return answer ?? new Response(null, { status: 599 })
    }
    await new Promise(resolve => setTimeout(resolve, 5000))
  }
}

async function checkBucketServes() {
  const problems: string[] = []

  const range = await ask(RANGE_FILE, {
    headers: { origin: 'https://jbrowse.org', range: 'bytes=0-15' },
  })
  const bytes = (await range.arrayBuffer()).byteLength
  if (range.status !== 206 || bytes !== 16) {
    problems.push(
      `a 16 byte range of ${RANGE_FILE} answered ${range.status} with ${bytes} bytes`,
    )
  }
  if (range.headers.get('access-control-allow-origin') !== '*') {
    problems.push('the bucket no longer lets a page on another site read it')
  }

  const fresh = await ask(FRESH_FILE, { method: 'HEAD' })
  const days =
    (Date.now() - Date.parse(fresh.headers.get('last-modified') ?? '')) / 864e5
  if (!(days < MAX_AGE_DAYS)) {
    problems.push(
      `${FRESH_FILE} is ${Math.round(days)} days old, so UCSC may have stopped refreshing the bucket`,
    )
  }

  const named = [
    ...new Set(
      urlsUnder(new URL(BUCKET).host)
        .map(({ url }) => url.slice(BUCKET.length))
        .filter(path => path && !/[${}]/.test(path)),
    ),
  ]
  const paths = named.filter(path => IS_FILE.test(path))
  const queue = [...paths]
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let path = queue.pop(); path; path = queue.pop()) {
        const { status } = await ask(path, { method: 'HEAD' })
        if (status !== 200) {
          problems.push(`${status} ${BUCKET}${path}`)
        }
      }
    }),
  )
  console.log(
    `${paths.length} files asked for; ClinVar's copy is ${Math.round(days)} days old`,
  )
  console.log(
    `not asked for, as stems: ${named.filter(path => !IS_FILE.test(path)).join(', ')}`,
  )
  return paths.length ? problems : ['no file here names the bucket']
}

const offline = process.argv.includes('--check')
const problems = offline
  ? checkNothingFetchesUpstream()
  : await checkBucketServes()
if (problems.length) {
  console.error(
    offline
      ? `These fetch from ${UPSTREAM}, which blocks a machine that asks too much:\n`
      : `UCSC's Amazon copy has a problem:\n`,
  )
  console.error(problems.map(p => `  ${p}`).join('\n'))
  process.exitCode = 1
} else {
  console.log(
    offline
      ? "Nothing here fetches from UCSC's download server."
      : "UCSC's Amazon copy serves everything this repo reads from it.",
  )
}
