// The tours with no clip: a page embeds one with `<Tour name="..." />`, and the
// reader takes it in the app. video-specs.ts holds the filmed ones, which get
// the same in-app tour from their own steps.
import { genomesBasicsVideoFixtures } from './specs/genomes_basics.ts'
import { soybeanTourFixtures } from './specs/soybean_rhg1.ts'
import { variantInterpretationTourFixtures } from './specs/variant_interpretation.ts'
import { trackMenu } from './videos/shared.ts'

import type { TourSpec } from './video-spec-types.ts'

const { sortColumn, sortItem, unsortedDepth } = soybeanTourFixtures
const { clinvarTrackId, lastExon, nonsenseFilter } =
  variantInterpretationTourFixtures
const { filterText } = genomesBasicsVideoFixtures

export const tourSpecs: TourSpec[] = [
  {
    name: 'soybean/sort_by_copy_number',
    url: unsortedDepth,
    goal: 'Order 123 sequencing runs by their copies of Rhg1',
    steps: [
      {
        type: 'rightclick',
        anchor: sortColumn,
        say: 'Sort the rows by their copies at this base, inside PLAC8',
      },
      { type: 'click', text: sortItem },
      {
        type: 'delay',
        ms: 0,
        say: 'Most copies on top: PI 88788 types, then Peking types, then lines with one copy',
      },
    ],
  },
  {
    name: 'variant_interpretation/rows_by_classification',
    url: lastExon,
    goal: "Give each ClinVar classification a row in BRCA2's last coding exon",
    steps: [
      {
        type: 'click',
        selector: trackMenu(clinvarTrackId),
        say: 'Switch the ClinVar track to a display that draws rows',
      },
      { type: 'click', text: 'Display types' },
      { type: 'click', text: 'Multi-row display' },
      {
        type: 'click',
        selector: trackMenu(clinvarTrackId),
        say: 'Split the rows by clinSign, the classification',
      },
      { type: 'click', text: 'One row per' },
      { type: 'click', text: 'Attribute...' },
      {
        type: 'type',
        selector: '[data-testid="rows-by-attribute"]',
        value: 'clinSign',
      },
      { type: 'click', selector: 'button::-p-text(Apply)' },
      {
        type: 'click',
        selector: trackMenu(clinvarTrackId),
        say: 'The new display starts unfiltered, so keep only the stop codons again',
      },
      { type: 'click', text: 'Filter by...' },
      { type: 'type', selector: filterText, value: nonsenseFilter },
      { type: 'click', selector: 'button::-p-text(Apply)' },
      {
        type: 'delay',
        ms: 0,
        say: 'Stops up to Tyr3308 are pathogenic or likely pathogenic; from Glu3309 on, none are',
      },
    ],
  },
]
