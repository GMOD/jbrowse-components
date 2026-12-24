import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const CONFIG = 'test_data/hbv/config.json'

export const hepatitisBSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'hepatitis_b/ring',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'CircularView',
          assembly: 'hbv',
          height: 780,
          legend: { show: true },
          tracks: ['hbv_genes'],
        },
      ],
    }),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 60000,
    viewportWidth: 1000,
    viewportHeight: 900,
  },
  {
    mode: 'url',
    name: 'hepatitis_b/across_origin',
    url: lgvSession(CONFIG, {
      assembly: 'hbv',
      loc: 'NC_003977.2:2300-3182 NC_003977.2:1-2299',
      trackLabels: 'offset',
      tracks: ['hbv_genes'],
    }),
    readyText: 'polymerase',
    readyTimeout: 60000,
    viewportHeight: 500,
  },
  {
    mode: 'url',
    name: 'hepatitis_b/origin_codon',
    url: lgvSession(CONFIG, {
      assembly: 'hbv',
      loc: 'NC_003977.2:3162-3182 NC_003977.2:1-21',
      trackLabels: 'offset',
      translation: { frame: true },
      tracks: ['hbv-ReferenceSequenceTrack', 'hbv_genes'],
    }),
    readyText: 'NCBI genes',
    readyTimeout: 60000,
    viewportHeight: 640,
  },
]
