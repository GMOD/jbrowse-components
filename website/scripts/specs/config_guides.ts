// One figure per config recipe whose snippet draws something, for the guides
// under website/docs/config_guides. Each spec carries the guide's own snippet
// (a session track, or the setting a spec track repeats), so a figure and its
// recipe cannot drift apart without this file saying so. Where the recipe's
// own data is not hosted, the comment on the spec says what stands in.
import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { DOTPLOT_CONFIG } from './synteny.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const GRAPE_PEACH_CACAO =
  'https://jbrowse.org/demos/grape_peach_cacao/config.json'

export const configGuideSpecs: ScreenshotSpec[] = [
  // config_guides/synteny_track.md, "Quick start: PAF from minimap2": the guide's
  // `assemblyNames` order puts the query (peach) on the top row and the target
  // (grape) on the bottom.
  {
    mode: 'url',
    name: 'config_guides/synteny_paf',
    url: sessionSpec(DOTPLOT_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['grape_peach_paf'],
          encoding: { color: 'strand', opacity: 0.7 },
          levelHeights: [300],
          views: [
            {
              assembly: 'peach',
              loc: 'Pp06:1-4,500,000',
              tracks: [{ trackId: 'peach_genes', compactness: 'compact' }],
            },
            {
              assembly: 'grape',
              loc: 'chr6:1-10,000,000',
              tracks: [{ trackId: 'grape_genes', compactness: 'compact' }],
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
  },

  // config_guides/synteny_track.md, "From an ortholog table": the `displays` entry opens the
  // blocks track as one lane per genome under the anchor genome's gene track.
  {
    mode: 'url',
    name: 'config_guides/synteny_blocks_lanes',
    url: sessionSpec(GRAPE_PEACH_CACAO, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GCF_030704535.1',
          loc: 'chr11:778,000-866,000',
          tracks: [
            {
              trackId: 'GCF_030704535.1-ncbiRefSeq',
              filter: ['geneLike'],
              compactness: 'compact',
            },
            {
              trackId: 'grape_peach_cacao_blocks',
              type: 'MultiWaySyntenyDisplay',
              rows: { kept: ['GCF_000346465.2', 'GCF_000208745.1'] },
              height: 230,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 600,
  },
]
