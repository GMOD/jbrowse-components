import { displayPainted } from '@jbrowse/browser-test-utils'

import {
  DEMO_CONFIG,
  sessionSpec,
  trackMenuIcon,
} from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The Alu BED names its columns in a header, which makes `milliDiv` a field
const CONFIG = 'https://jbrowse.org/demos/gene_density/config.json'
const ALU_BED = 'https://jbrowse.org/demos/gene_density/Alu.bed.gz'

const ALU_MARKS_TRACK = {
  type: 'FeatureTrack',
  trackId: 'alu_marks',
  name: 'Alu elements',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BedTabixAdapter',
    bedGzLocation: { uri: ALU_BED, locationType: 'UriLocation' },
    index: {
      location: { uri: `${ALU_BED}.csi`, locationType: 'UriLocation' },
    },
  },
  displays: [
    {
      type: 'LinearMarkDisplay',
      displayId: 'alu_marks-LinearMarkDisplay',
      marks: [
        { mark: 'bar', encoding: { y: 'milliDiv' }, maxBpPerPx: 100 },
        {
          mark: 'bar',
          transform: [
            { type: 'bin', step: 10000 },
            {
              type: 'aggregate',
              groupby: ['start', 'end'],
              ops: [{ op: 'count' }],
            },
          ],
          encoding: { y: 'count' },
          minBpPerPx: 100,
        },
      ],
    },
  ],
}

const ALU_EDIT_PLOT_TRACK = {
  ...ALU_MARKS_TRACK,
  trackId: 'alu_edit_plot',
  displays: [
    {
      type: 'LinearMarkDisplay',
      displayId: 'alu_edit_plot-LinearMarkDisplay',
      marks: [
        { mark: 'bar', encoding: { y: 'milliDiv' }, maxBpPerPx: 100 },
        {
          mark: 'bar',
          transform: [
            { type: 'bin', step: 'auto' },
            { type: 'aggregate', ops: [{ op: 'count' }] },
          ],
          encoding: { y: 'count' },
          minBpPerPx: 100,
        },
      ],
    },
  ],
}

const SNRPN_FACET_TRACK = {
  type: 'AlignmentsTrack',
  trackId: 'snrpn_facet',
  name: 'HG002 ONT reads faceted by HP',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BamAdapter',
    uri: 'https://jbrowse.org/demos/methylation/HG002_SNRPN_5mC_haplotagged.bam',
  },
  displays: [
    {
      type: 'LinearMarkDisplay',
      displayId: 'snrpn_facet-LinearMarkDisplay',
      transform: [
        { type: 'formula', expr: "jexl:getTag(feature,'HP')", as: 'HP' },
      ],
      facet: 'HP',
      marks: [
        {
          mark: 'rect',
          transform: [{ type: 'pileup' }],
          encoding: {
            row: 'row',
            color: {
              field: 'HP',
              scale: { type: 'ordinal' },
              legend: { title: 'Haplotype' },
            },
          },
        },
      ],
    },
  ],
}

function aluMarksUrl(loc: string) {
  return sessionSpec(CONFIG, {
    sessionTracks: [ALU_MARKS_TRACK],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc,
        tracks: [{ trackId: 'alu_marks', height: 160 }],
      },
    ],
  })
}

export const marksSpecs: ScreenshotSpec[] = [
  // the two frames must straddle the marks' 100 bp/px switch
  {
    mode: 'url',
    name: 'mark_display/multiscale',
    url: aluMarksUrl('chr1:150,000,000-153,000,000'),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 90000,
    viewportHeight: 370,
    stages: [
      {},
      {
        url: aluMarksUrl('chr1:151,000,000-151,030,000'),
        readySelector: displayPainted('mark-display'),
      },
    ],
  },

  {
    mode: 'url',
    name: 'mark_display/facet',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [SNRPN_FACET_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr15:24,900,000-25,000,000',
          tracks: [
            {
              trackId: 'snrpn_facet',
              height: 400,
              forceLoad: true,
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 150000,
    viewportHeight: 610,
  },

  {
    mode: 'url',
    name: 'mark_display/edit_plot',
    url: sessionSpec(CONFIG, {
      sessionTracks: [ALU_EDIT_PLOT_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr1:151,000,000-151,030,000',
          tracks: [
            {
              trackId: 'alu_edit_plot',
              height: 160,
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 90000,
    viewportHeight: 1000,
    hideSelectors: ['.MuiTooltip-popper'],
    tooltip: 'hide',
    actions: [
      trackMenuIcon('alu_edit_plot'),
      { type: 'waitForText', text: 'Edit marks...' },
      { type: 'click', text: 'Edit marks...' },
      { type: 'waitForText', text: 'Edit marks' },
      { type: 'waitForText', text: 'Marks draw in order' },
      { type: 'delay', ms: 500 },
    ],
  },
]
