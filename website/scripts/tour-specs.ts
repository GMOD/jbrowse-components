// The tours with no clip: a page embeds one with `<Tour name="..." />`, and the
// reader takes it in the app. video-specs.ts holds the filmed ones, which get
// the same in-app tour from their own steps.
import { genomesBasicsVideoFixtures } from './specs/genomes_basics.ts'
import { rnaseqTourFixtures } from './specs/rnaseq.ts'
import { soybeanTourFixtures } from './specs/soybean_rhg1.ts'
import { svCallsetReviewTourFixtures } from './specs/sv_callset_review.ts'
import { variantInterpretationTourFixtures } from './specs/variant_interpretation.ts'
import { cascade, trackMenu } from './videos/shared.ts'

import type { TourSpec } from './video-spec-types.ts'

const { sortColumn, sortItem, unsortedDepth } = soybeanTourFixtures
const { clinvarTrackId, lastExon, nonsenseFilter } =
  variantInterpretationTourFixtures
const { filterText } = genomesBasicsVideoFixtures
const { liverName, liverTrackId, muscleTrackId } = rnaseqTourFixtures

// A checkbox or radio row leaves its menu standing, one level per Escape.
const leaveSubmenu: TourSpec['steps'] = [
  { type: 'press', key: 'Escape' },
  { type: 'press', key: 'Escape' },
]

export const tourSpecs: TourSpec[] = [
  {
    name: 'rnaseq/share_coverage_axis',
    url: rnaseqTourFixtures.start,
    goal: 'Compare the exon that muscle skips with the same exon in liver',
    steps: [
      {
        type: 'click',
        selector: trackMenu(muscleTrackId),
        say: 'Hide the muscle reads, leaving their coverage and splice arcs',
      },
      { type: 'click', selector: cascade('submenu', 'Show') },
      { type: 'click', text: 'Show pileup' },
      {
        type: 'click',
        text: 'Advanced',
        say: 'Put both tissues on one coverage axis',
      },
      { type: 'click', text: 'Coverage axis...' },
      { type: 'click', selector: `label::-p-text(${liverName})` },
      { type: 'click', selector: 'button[aria-label="Close drawer"]' },
      {
        type: 'click',
        selector: trackMenu(liverTrackId),
        say: 'Hide the liver reads too',
      },
      { type: 'click', selector: cascade('submenu', 'Show') },
      { type: 'click', text: 'Show pileup' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'In muscle, 365 reads skip the 37-base exon; in liver, 12 do',
      },
    ],
  },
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
    name: 'sv_callset_review/supporting_reads_first',
    url: svCallsetReviewTourFixtures.start,
    goal: 'Bring the tumor reads that support a chr7 to chr15 call to the top',
    steps: [
      {
        type: 'click',
        selector: trackMenu(svCallsetReviewTourFixtures.tumorTrackId),
        say: 'Put the pieces of each tumor read on one row',
      },
      { type: 'click', text: 'Read connections' },
      { type: 'click', text: 'View as pairs/link supplementary alignments' },
      {
        type: 'click',
        text: 'Sort by',
        say: 'Then move the reads that cross the junction to the top',
      },
      { type: 'click', text: 'SV evidence first' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'Tumor reads stop at one breakpoint and go on at the other; the normal reads below run straight through',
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
