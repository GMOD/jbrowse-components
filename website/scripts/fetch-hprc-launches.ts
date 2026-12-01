#!/usr/bin/env node
/**
 * fetch-hprc-launches.ts — save the session genomes.jbrowse.org's HPRC page
 * launches, so the pangenome figures draw what a reader's click opens.
 *
 *   node scripts/fetch-hprc-launches.ts
 *
 * The page orders the matrix rows from the window's walks in the browser, so
 * the session can only be read off the rendered page. Each launch becomes
 * `specs/hprc_<locus>_graph.session.json`. Rerun after the page changes which
 * rows a launch opens, then reshoot the figures that read the files. The
 * `_haplotypes` sessions are from a launch the page has dropped.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { launch } from 'puppeteer'

const HPRC_PAGE = 'https://genomes.jbrowse.org/pangenomes/hprc/'

const LAUNCHES = [{ locus: 'cfh', region: 'chr1:196,740,001-196,850,000' }]

interface LaunchTrack {
  type?: string
  [key: string]: unknown
}

// A feature track opens as LinearBasicDisplay anyway, and check-specs asks
// that a spec not name it.
function dropDefaultType(track: LaunchTrack | string) {
  if (typeof track !== 'string' && track.type === 'LinearBasicDisplay') {
    const { type, ...rest } = track
    return rest
  } else {
    return track
  }
}

function sessionOf(href: string) {
  const url = new URL(href)
  const params = new URLSearchParams(
    url.searchParams.has('session') ? url.search : url.hash.slice(1),
  )
  const session: {
    views: { tracks: (LaunchTrack | string)[] }[]
  } = JSON.parse(params.get('session')!.replace(/^spec-/, ''))
  return {
    ...session,
    views: session.views.map(view => ({
      ...view,
      tracks: view.tracks.map(dropDefaultType),
    })),
  }
}

const browser = await launch({ args: ['--no-sandbox'] })
const page = await browser.newPage()
for (const { locus, region } of LAUNCHES) {
  await page.goto(`${HPRC_PAGE}?region=${encodeURIComponent(region)}`, {
    waitUntil: 'networkidle2',
    timeout: 180_000,
  })
  await page.waitForSelector('.ui-lanes', { timeout: 180_000 })
  const href = await page.evaluate(
    () =>
      document.querySelector<HTMLAnchorElement>('.ui-actions a.ui-btn')?.href,
  )
  if (href) {
    const file = `specs/hprc_${locus}_graph.session.json`
    writeFileSync(
      fileURLToPath(new URL(file, import.meta.url)),
      `${JSON.stringify(sessionOf(href), null, 2)}\n`,
    )
    console.log(`${file}: ${region}`)
  } else {
    console.error(`no launch at ${region}`)
    process.exitCode = 1
  }
}
await browser.close()
