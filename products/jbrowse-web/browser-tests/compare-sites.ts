// Opens real sites' configs in two JBrowse versions and writes one page of
// before and after screenshots to look through ahead of a release. The configs
// are the sites' own, some written for v2, so this shows what an upgrade does
// to a picture where `jbrowse validate` shows only what it does to a key.
//
//   node browser-tests/compare-sites.ts [--old v4.3.1] [--new main]
//     [--out <dir>] [site...]
//
// `--old` and `--new` take a version hosted under jbrowse.org/code/jb2/ or the
// URL of any instance, a dev server's included. Nothing is asserted beyond a
// page opening: look at the pictures. A site that has moved its config or a
// trackId reads as a failure in both columns.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { delay, launchBrowser } from '../../jbrowse-capture/src/index.ts'

interface Site {
  config: string
  assembly: string
  loc: string
  tracks: string[]
}

const SITES: Record<string, Site> = {
  // `posColor` and `defaultRendering` on the display, a `renderer` block
  candida: {
    config: 'https://www.candidagenome.org/jbrowse2/config.json',
    assembly: 'C_albicans_SC5314',
    loc: 'Ca22chr1A_C_albicans_SC5314:1594191..1634191',
    tracks: [
      'C_albicans_SC5314_lncRNA.sorted.bed',
      'TranscribedFeatures',
      'hapA_Sacc_phyloP_scores',
      'hapA_CTG_phyloP_scores',
    ],
  },
  rice: {
    config: 'https://rice.uga.edu/jb2/config.json',
    assembly: 'Os-Nipponbare-Reference-IRGSP-1.0',
    loc: 'Chr1:21635470..21655470',
    tracks: [
      'osa1r7_loci',
      'osa1r7_gene_models',
      'ensembl_variants',
      'SRR10991573_bw',
    ],
  },
  potato: {
    config: 'https://spuddb.uga.edu/jb2/config.json',
    assembly: 'DM_v6_1',
    loc: 'chr01:80000000..80060000',
    tracks: ['dm_v6_1_loci', 'dm_v6_1_hc', 'SRR15401435_bw'],
  },
  // a v2.1 config, with a `renderer` block on its variant tracks
  kitbase: {
    config: 'https://kitbase.ucdavis.edu/JBrowse2/config.json',
    assembly: 'Nipponbare',
    loc: 'Chr1:21635470..21655470',
    tracks: ['Genes', 'SBS', 'INDEL'],
  },
  // `renderers`, `minScore` and `maxScore` on the display
  tuberculosis: {
    config: 'https://mtb.wadsworth.org/config.json',
    assembly: 'NC_000962',
    loc: 'NC_000962.3:759000..769000',
    tracks: ['putative_orfs', 'All_5_ends_1_minus', 'All_5_ends_1_plus'],
  },
  pear: {
    config: 'https://pearomics.njau.edu.cn/jbrowse/config.json',
    assembly: 'Bartlett.genome',
    loc: 'Chr15:20000000..20010000',
    tracks: ['Pco_Bartlett.sorted.gff', 'PcoBarllet_Fruit_S1'],
  },
}

const PAGES_AT_ONCE = 4
const OPEN_TIMEOUT_MS = 20_000
// v4 publishes no readiness signal, so both versions get the same fixed wait
const DRAW_MS = 12_000

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    old: { type: 'string', default: 'v4.3.1' },
    new: { type: 'string', default: 'main' },
    out: { type: 'string' },
  },
})
const unknown = positionals.filter(name => !(name in SITES))
if (unknown.length > 0) {
  throw new Error(
    `No site ${unknown.join(', ')}; there are ${Object.keys(SITES).join(', ')}`,
  )
}
const names = positionals.length > 0 ? positionals : Object.keys(SITES)
const out =
  values.out ?? fs.mkdtempSync(path.join(os.tmpdir(), 'compare-sites-'))
fs.mkdirSync(out, { recursive: true })

function instanceUrl(version: string) {
  return /^https?:/.test(version)
    ? version
    : `https://jbrowse.org/code/jb2/${version}/`
}

function siteUrl(version: string, { config, assembly, loc, tracks }: Site) {
  const url = new URL(instanceUrl(version))
  const view = { type: 'LinearGenomeView', assembly, loc, tracks }
  url.searchParams.set('config', config)
  url.searchParams.set('session', `spec-${JSON.stringify({ views: [view] })}`)
  return url.href
}

// a site need not send CORS headers for a page on its own origin
const browser = await launchBrowser({ args: ['--disable-web-security'] })

async function capture(name: string, side: 'old' | 'new') {
  const site = SITES[name]!
  const context = await browser.createBrowserContext()
  try {
    const page = await context.newPage()
    await page.setViewport({ width: 1000, height: 800 })
    await page.goto(siteUrl(values[side], site), {
      waitUntil: 'domcontentloaded',
      timeout: OPEN_TIMEOUT_MS,
    })
    await page.waitForFunction(
      count => {
        const { JBrowseSession } = window as {
          JBrowseSession?: { views: { tracks?: unknown[] }[] }
        }
        return JBrowseSession?.views[0]?.tracks?.length === count
      },
      { timeout: OPEN_TIMEOUT_MS },
      site.tracks.length,
    )
    await delay(DRAW_MS)
    await page.screenshot({ path: path.join(out, `${name}-${side}.png`) })
    return undefined
  } catch (e) {
    return `${name} in ${values[side]}: ${e}`
  } finally {
    await context.close()
  }
}

const jobs = names.flatMap(name => [
  () => capture(name, 'old'),
  () => capture(name, 'new'),
])
const failures: string[] = []
await Promise.all(
  Array.from({ length: PAGES_AT_ONCE }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const failure = await job()
      if (failure) {
        failures.push(failure)
      }
    }
  }),
)
await browser.close()

const cell = (name: string, side: 'old' | 'new') =>
  fs.existsSync(path.join(out, `${name}-${side}.png`))
    ? `<td><img src="${name}-${side}.png"></td>`
    : '<td>did not open</td>'
fs.writeFileSync(
  path.join(out, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>${values.old} and ${values.new}</title>
<style>body{font-family:sans-serif}td{vertical-align:top}img{width:48vw;border:1px solid #ccc}</style>
<table><tr><th>${values.old}</th><th>${values.new}</th></tr>
${names
  .map(
    name =>
      `<tr><th colspan="2">${name}: ${SITES[name]!.config}</th></tr>
<tr>${cell(name, 'old')}${cell(name, 'new')}</tr>`,
  )
  .join('\n')}
</table>
`,
)

for (const failure of failures) {
  console.error(failure)
}
console.log(`Wrote ${path.join(out, 'index.html')}`)
process.exitCode = failures.length > 0 ? 1 : 0
