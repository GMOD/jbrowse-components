import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { ECOLI_DEMO_BASE, ecoliPageTrack } from './demoBase.ts'
import { GRAPH_DRAWN, cutNear, graphTrack, local } from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// ECOLI_DEMO_BASE lets a rebuilt but not yet uploaded demo render these too.
const CONFIG = `${ECOLI_DEMO_BASE}/config.json`

// The graph figure loads a same-origin fixture, so no plugin-trust dialog comes
// up. After a demo redeploy, render it once with CONFIG and no session tracks to
// check the reader's path.
const GRAPH_CONFIG = local('test_data/graphgenomeview/config.json')

const CACTUS_DOC = 'tutorials/pangenome_cactus.md'
const MC_GRAPH_TRACK = 'ecoli_cactus_segments'

// Written out rather than read off the page, whose fence names the build's
// `mc/ecoli.wave.vcf.gz`.
const MC_VARIANTS_TRACK = 'ecoli_cactus_variants'
const MC_VARIANTS_SESSION_TRACK = {
  type: 'VariantTrack',
  trackId: MC_VARIANTS_TRACK,
  name: 'MC graph: variants of 50 bp and up (vs K12)',
  assemblyNames: ['K12'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: `${ECOLI_DEMO_BASE}/cactus/ecoli_cactus.wave.vcf.gz`,
    csi: true,
  },
  displayDefaults: {
    rows: 'haplotype',
    filter: ['jexl:alleleLength(feature)>=50'],
    records: { labels: { name: { show: false } } },
  },
}

const K12_GENES_SESSION_TRACK = {
  type: 'FeatureTrack',
  trackId: 'K12_genes',
  name: 'K12 genes',
  assemblyNames: ['K12'],
  adapter: {
    type: 'Gff3TabixAdapter',
    uri: `${ECOLI_DEMO_BASE}/K12.gff.gz`,
    csi: true,
  },
}

export const pangenomeCactusSpecs: ScreenshotSpec[] = [
  // The hosted config's own track, at the lac operon: CFT073 lacks cynR to cynX
  // and mhpR to mhpT, and IAI39 has the whole window inverted.
  {
    mode: 'url',
    name: 'pangenome_cactus/rows_lac',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:353,001-380,500',
          trackLabels: 'hidden',
          tracks: [
            {
              trackId: 'ecoli_cactus_ava',
              // the genes print their names, and the caption names blue
              legend: { show: false },
              axis: { show: false },
              rows: {
                labels: {
                  CFT073: 'cyn and mhp genes absent · CFT073',
                  Sakai: 'Two extra genes · Sakai',
                  IAI39: 'Every gene present, inverted · IAI39',
                },
              },
              height: 480,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 670,
    tooltip: 'hide',
  },

  // One record per strain's difference (--vcfwave), above the graph whose arc
  // and side path CFT073 takes past the genes it lacks.
  {
    mode: 'url',
    name: 'pangenome_cactus/graph_lac',
    url: sessionSpec(GRAPH_CONFIG, {
      sessionTracks: [
        K12_GENES_SESSION_TRACK,
        MC_VARIANTS_SESSION_TRACK,
        ecoliPageTrack(CACTUS_DOC, MC_GRAPH_TRACK),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:354,901-379,900',
          tracks: [
            { trackId: 'K12_genes', height: 90 },
            { trackId: MC_VARIANTS_TRACK, height: 230 },
            graphTrack(MC_GRAPH_TRACK, {
              height: 300,
              data: { limits: { bp: cutNear(25_000) } },
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 880,
    tooltip: 'hide',
  },

  // KTa004's surjected reads across K12's prophage near intD, which KTa004
  // lacks: samtools depth on the hosted BAM is ~0 over 568,000-586,000 in
  // 500 bp bins, but for short patches near 572.5, 578 and 581.5 kb.
  {
    mode: 'url',
    name: 'pangenome_cactus/reads',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:555,000-595,000',
          highlight: [
            {
              refName: 'chr',
              start: 568000,
              end: 586000,
              assemblyName: 'K12',
              label: 'KTa004 lacks this',
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            { trackId: 'K12_genes' },
            {
              trackId: 'ecoli_cactus_reads',
              height: 260,
              junctions: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 615,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },
]
