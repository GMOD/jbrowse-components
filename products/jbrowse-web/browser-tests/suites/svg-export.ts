/* eslint-disable no-console */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  PORT,
  delay,
  findByTestId,
  findByText,
  findDisplayPainted,
  navigateWithSessionSpec,
  waitForDataLoaded,
  waitForDisplayPaint,
  waitForLoadingToComplete,
} from '../helpers.ts'
import { snapshotConfig } from '../snapshot.ts'

import type { TestSuite } from '../types.ts'
import type { Page } from 'puppeteer'

// Returns a fresh per-test temp directory so concurrent tests never share a
// download path and overwrite each other's jbrowse.svg.
async function setupDownloadInterception(page: Page) {
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-svg-dl-'))
  const client = await page.createCDPSession()
  await client.send('Page.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloadDir,
  })
  return downloadDir
}

function waitForDownload(
  downloadDir: string,
  filename: string,
  timeout = 30000,
) {
  const filePath = path.join(downloadDir, filename)
  return new Promise<string>((resolve, reject) => {
    const start = Date.now()
    const check = () => {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf-8')
        fs.rmSync(downloadDir, { recursive: true, force: true })
        resolve(content)
      } else if (Date.now() - start > timeout) {
        fs.rmSync(downloadDir, { recursive: true, force: true })
        reject(new Error(`Download timeout: ${filename}`))
      } else {
        setTimeout(check, 200)
      }
    }
    check()
  })
}

async function triggerSvgExport(page: Page, { vector = false } = {}) {
  const viewMenu = await findByTestId(page, 'view_menu_icon', 10000)
  await viewMenu.click()
  await delay(300)
  const exportSvg = await findByText(page, 'Export image...', 10000)
  await exportSvg.click()
  await delay(500)
  if (vector) {
    const rasterize = await findByText(page, 'Rasterize canvas tracks', 10000)
    await rasterize.click()
  }
  const submitBtn = await findByText(page, 'Submit', 10000)
  await submitBtn.click()
}

// Every MST view/display gets a fresh `ElementId` (a 10-char nanoid) per
// session, and the SVG bakes it into clip-path and gradient ids
// (`ruler-clip-<id>`, `sequence-clip-<id>`, `reflabel-<id>-<key>`, …). Written
// raw, every golden differs from the last run in exactly those tokens, so the
// files show up modified after any run and a real change is invisible under
// the noise.
//
// The ids are read off the live session rather than pattern-matched out of the
// markup: nanoid's alphabet includes '-', so an id containing one is
// indistinguishable from the '-' joining it to its prefix, and roughly half the
// goldens stayed volatile when this guessed at token shapes.
async function collectElementIds(page: Page) {
  return page.evaluate(() => {
    const ids: string[] = []
    const seen = new Set<unknown>()
    // Walk the session's views/tracks/displays rather than assuming a depth:
    // a synteny export nests views, and each level carries its own id.
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object' || seen.has(node)) {
        return
      }
      seen.add(node)
      if (Array.isArray(node)) {
        for (const v of node) {
          walk(v)
        }
        return
      }
      const rec = node as Record<string, unknown>
      if (typeof rec.id === 'string') {
        ids.push(rec.id)
      }
      for (const key of ['views', 'tracks', 'displays', 'level', 'levels']) {
        walk(rec[key])
      }
    }
    walk((window as { JBrowseSession?: unknown }).JBrowseSession)
    return ids
  })
}

function stripVolatileIds(svg: string, elementIds: string[]) {
  let out = svg
  // Longest first so one id that is a prefix of another can't half-replace it.
  const sorted = [...new Set(elementIds)].sort((a, b) => b.length - a.length)
  sorted.forEach((id, i) => {
    out = out.replaceAll(id, `elementid${i}`)
  })
  return out
}

async function exportSvgAndSave(
  page: Page,
  downloadDir: string,
  name: string,
  opts: { vector?: boolean } = {},
) {
  // Before the export dialog replaces the DOM, while the session is live.
  const elementIds = await collectElementIds(page)
  await triggerSvgExport(page, opts)
  const svg = await waitForDownload(downloadDir, 'jbrowse.svg')
  if (!svg.includes('<svg')) {
    throw new Error('Downloaded file is not valid SVG')
  }
  // Write into the active backend's subfolder (canvas2d/ webgl/ webgpu/), same
  // as the PNG snapshots — not the bare __snapshots__ root. Skipped in gate-only
  // mode (CI) so the run leaves no golden churn; the caller's assertions use the
  // returned SVG regardless.
  if (!snapshotConfig.gateOnly) {
    const dir = snapshotConfig.snapshotsDir
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    fs.writeFileSync(
      path.join(dir, `${name}.svg`),
      stripVolatileIds(svg, elementIds),
    )
    console.log(
      `    SVG saved: ${name}.svg (${(svg.length / 1024).toFixed(1)}KB)`,
    )
  }
  return svg
}

const suite: TestSuite = {
  name: 'SVG Export',
  tests: [
    {
      name: 'exports SVG with wiggle track',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:39,433..39,804',
              tracks: ['volvox_gc'],
            },
          ],
        })
        await findDisplayPainted(page, 'wiggle-display', 60000)
        await waitForLoadingToComplete(page)

        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-wiggle',
        )
        if (!svg.includes('</svg>')) {
          throw new Error('SVG file appears truncated')
        }
      },
    },
    {
      name: 'exports SVG with alignments track',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:1-4000',
              tracks: ['volvox_alignments_pileup_coverage'],
            },
          ],
        })
        await findDisplayPainted(page, 'pileup-display', 60000)
        await waitForLoadingToComplete(page)

        await exportSvgAndSave(page, downloadDir, 'svg-export-alignments')
      },
    },
    {
      name: 'exports SVG with multiple tracks',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:1-4000',
              tracks: ['volvox_gc', 'volvox_filtered_vcf_assembly_alias'],
            },
          ],
        })
        await findDisplayPainted(page, 'wiggle-display', 60000)
        await waitForLoadingToComplete(page)

        await exportSvgAndSave(page, downloadDir, 'svg-export-multiple-tracks')
      },
    },
    {
      name: 'exports SVG with sequence track',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:100-200',
              tracks: ['volvox_refseq'],
            },
          ],
        })
        await waitForLoadingToComplete(page)
        await delay(2000)

        // The sequence layer (marks and letters) is routed through
        // paintLayer, so the default SVG export rasterizes it into an <image>
        // (the old monospace <text> path no longer exists).
        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-sequence',
        )
        if (!svg.includes('<image')) {
          throw new Error(
            'Sequence track SVG missing rasterized sequence image',
          )
        }
      },
    },
    {
      name: 'exports SVG with multi-wiggle track',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:1-50000',
              tracks: ['volvox_microarray_multi_multirowxy'],
            },
          ],
        })
        await findDisplayPainted(page, 'wiggle-display', 60000)
        await waitForLoadingToComplete(page)

        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-multi-wiggle',
        )
        // multirowxy renders as lines, not rects
        const lineCount = (svg.match(/<line/g) ?? []).length
        if (lineCount < 10) {
          throw new Error(
            `Multi-wiggle SVG has too few lines (${lineCount}), expected rendered data`,
          )
        }
      },
    },
    {
      name: 'exports SVG with gene track (peptide labels)',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        // Navigate to app first to establish origin, then pin translation.aminoAcids
        // on (its default) so the export carries the amino acid overlay even if
        // a stale profile turned it off
        await page.goto(`http://localhost:${PORT}/`)
        await page.evaluate(() => {
          localStorage.setItem('lgv-showAminoAcids', 'true')
        })
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:1201-1350',
              // tall enough that every gene's row holds a letter
              tracks: [{ trackId: 'gff3tabix_genes', height: 400 }],
            },
          ],
        })
        await waitForDisplayPaint(page, '[data-display-drawn="true"]', 60000)
        await waitForLoadingToComplete(page)

        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-genes-peptides',
        )
        const textCount = (svg.match(/<text/g) ?? []).length
        console.log(`    ${textCount} text elements`)
        if (textCount > 0 && !svg.includes('font-family="monospace"')) {
          throw new Error('Peptide text missing monospace font-family')
        }
      },
    },
    {
      // The contigA gene track names its features 'contigA' (a volvox alias for
      // ctgA), while the sequence adapter (volvox.2bit) uses 'ctgA'. So the
      // renamed region has refName 'contigA' (gene adapter) but originalRefName
      // 'ctgA' (FASTA). Peptide translation must fetch sequence by
      // originalRefName, or the FASTA lookup misses and no amino-acid text is
      // emitted — making this the discriminating test for the originalRefName
      // (formerly seqAdapterRefName) sequence-fetch path.
      name: 'exports SVG gene track peptides across a refName alias',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await page.goto(`http://localhost:${PORT}/`)
        await page.evaluate(() => {
          localStorage.setItem('lgv-showAminoAcids', 'true')
        })
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:1201-1350',
              // tall enough that every gene's row holds a letter
              tracks: [
                { trackId: 'gff3tabix_genes_contigA_alias', height: 400 },
              ],
            },
          ],
        })
        await waitForDisplayPaint(page, '[data-display-drawn="true"]', 60000)
        await waitForLoadingToComplete(page)

        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-genes-peptides-alias',
        )
        const textCount = (svg.match(/<text/g) ?? []).length
        console.log(`    ${textCount} text elements`)
        if (!svg.includes('font-family="monospace"')) {
          throw new Error(
            'Peptide text missing across alias: sequence fetch did not use originalRefName',
          )
        }
      },
    },
    {
      name: 'exports SVG with alignments including junction arcs',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        // 'spliced' is the volvox-rnaseq BAM — spliced reads (N CIGAR) are what
        // produce junction arcs; the plain DNA alignment track has none.
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:1-10000',
              tracks: ['spliced'],
            },
          ],
        })
        await findDisplayPainted(page, 'pileup-display', 60000)
        await waitForLoadingToComplete(page)

        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-junction-arcs',
        )
        const pathCount = (svg.match(/<path/g) ?? []).length
        console.log(`    ${pathCount} path elements (includes junction arcs)`)
        if (pathCount === 0) {
          throw new Error(
            'junctions SVG export has no <path> elements (no arcs)',
          )
        }
      },
    },
    {
      // A cross-region arc is drawn by no block: the link mark places its far
      // foot through the view's region table, and the export draws it through
      // the same painter the canvas does.
      name: 'exports SVG with cross-region read-connection arcs',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        // Two contigs either side of the volvox-translocation junction: 1
        // coalesced split-read arc plus 8 mate arcs.
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'volvox',
              loc: 'ctgA:19,000-21,000 ctgB:2,500-3,500',
              tracks: [
                {
                  trackId: 'volvox_translocation',
                  displaySnapshot: {
                    type: 'LinearAlignmentsDisplay',
                    readConnections: { show: true },
                  },
                },
              ],
            },
          ],
        })
        await findDisplayPainted(page, 'pileup-display', 60000)
        await waitForLoadingToComplete(page)

        // Unrasterized, or the band lands inside one embedded PNG. The dialog
        // persists the choice, so it is cleared for the tests after this one.
        const svg = await exportSvgAndSave(
          page,
          downloadDir,
          'svg-export-cross-region-arcs',
          { vector: true },
        ).finally(() =>
          page.evaluate(() => {
            localStorage.removeItem('svg-rasterize')
          }),
        )
        // `colorInterchrom` (#af4d19), the one color an interchromosomal
        // connection takes, so no other stroke in the export is counted.
        const arcCount = (
          svg.match(/<path [^>]*stroke="rgb\(175,77,25\)"/g) ?? []
        ).length
        console.log(`    ${arcCount} interchromosomal arc paths`)
        if (arcCount < 9) {
          throw new Error(
            `SVG export has ${arcCount} interchromosomal arc paths, expected at least 9`,
          )
        }
      },
    },
    {
      name: 'exports SVG from 2-way synteny view',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(
          page,
          {
            views: [
              {
                type: 'LinearSyntenyView',
                tracks: ['subset'],
                // subset.paf has a single 394bp alignment
                // (Pp01:28,845,209-28,845,603 <-> chr1:315,959-316,369); zoom
                // tight around it so the ribbon is visible rather than a
                // sub-pixel sliver in a 100kb window.
                views: [
                  { loc: 'Pp01:28,845,000..28,845,800', assembly: 'peach' },
                  { loc: 'chr1:315,800..316,500', assembly: 'grape' },
                ],
              },
            ],
          },
          'test_data/grape_peach_synteny/config.json',
        )

        await findDisplayPainted(page, 'synteny_canvas', 60000)
        await waitForDataLoaded(page)

        await exportSvgAndSave(page, downloadDir, 'svg-export-synteny-2way')
      },
    },
    {
      name: 'exports SVG from 3-way multi-level synteny view',
      fn: async page => {
        const downloadDir = await setupDownloadInterception(page)
        await navigateWithSessionSpec(page, {
          views: [
            {
              type: 'LinearSyntenyView',
              tracks: [['volvox_ins.paf'], ['volvox_del.paf']],
              views: [
                { loc: 'ctgA:1-50000', assembly: 'volvox_ins' },
                { loc: 'ctgA:1-50000', assembly: 'volvox' },
                { loc: 'ctgA:1-50000', assembly: 'volvox_del' },
              ],
            },
          ],
        })

        await findDisplayPainted(page, 'synteny_canvas', 60000)
        await waitForDataLoaded(page)

        await exportSvgAndSave(page, downloadDir, 'svg-export-synteny-3way')
      },
    },
  ],
}

export default suite
