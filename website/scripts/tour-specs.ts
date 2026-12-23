// The tours with no clip: a page embeds one with `<Tour name="..." />`, and the
// reader takes it in the app. video-specs.ts holds the filmed ones, which get
// the same in-app tour from their own steps.
import { cnvTourFixtures } from './specs/cnv1000g.ts'
import { genomesBasicsVideoFixtures } from './specs/genomes_basics.ts'
import { lctTourFixtures } from './specs/ld.ts'
import { sickleTourFixtures } from './specs/protein_variants.ts'
import { qcTourFixtures } from './specs/qc.ts'
import { rnaseqTourFixtures } from './specs/rnaseq.ts'
import { soybeanTourFixtures } from './specs/soybean_rhg1.ts'
import { svCallsetReviewTourFixtures } from './specs/sv_callset_review.ts'
import { SORT_BY_GENOTYPE } from './specs/ui.ts'
import { variantInterpretationTourFixtures } from './specs/variant_interpretation.ts'
import { LOCATION_BOX, cascade, trackMenu } from './videos/shared.ts'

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
    name: 'population_cnv/cluster_by_copy_number',
    url: cnvTourFixtures.unclustered,
    goal: 'Bring together people with similar copy number at CCL3L1',
    steps: [
      {
        type: 'click',
        selector: trackMenu(cnvTourFixtures.trackId),
        say: 'Order the 2,504 people by their copy number in this window',
      },
      { type: 'click', text: 'Clustering' },
      { type: 'click', text: 'Cluster rows by score...' },
      { type: 'click', selector: 'button::-p-text(Run clustering)' },
      {
        type: 'delay',
        ms: 0,
        say: 'Red is more than two copies and blue is fewer, and people with similar copy number sit together',
      },
    ],
  },
  {
    name: 'ld/cluster_lct_haplotypes',
    url: lctTourFixtures.unclustered,
    goal: 'Find the lactase-persistence haplotype among 300',
    steps: [
      {
        type: 'click',
        selector: trackMenu(lctTourFixtures.trackId),
        say: 'Order the haplotypes by their alleles over LCT and its neighbor alone',
      },
      { type: 'click', text: 'Clustering' },
      { type: 'click', text: 'Cluster rows by genotype...' },
      { type: 'click', selector: 'button::-p-text(Run clustering)' },
      {
        type: 'type',
        selector: LOCATION_BOX,
        value: lctTourFixtures.wideWindow,
        say: 'Widen the window, which keeps the order of the rows',
      },
      { type: 'press', key: 'Enter' },
      {
        type: 'delay',
        ms: 0,
        say: 'The lactase-persistence haplotype is one uniform block of rows; the others are mosaics',
      },
    ],
  },
  {
    name: 'mappability_qc/depth_by_mapping_quality',
    url: qcTourFixtures.ungrouped,
    goal: 'Compare how well reads are placed over SMN1 and over a control window',
    steps: [
      {
        type: 'click',
        selector: trackMenu(qcTourFixtures.trackId),
        say: 'Give each range of mapping quality a coverage band',
      },
      { type: 'click', text: 'Group by' },
      { type: 'click', text: 'Mapping quality' },
      {
        type: 'click',
        selector: cascade('submenu', 'Show'),
        say: 'Hide the reads, which leaves the bands',
      },
      { type: 'click', text: 'Show pileup' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'Over SMN1, left, most reads are at MAPQ 0; in the control, right, most are at 30 or above',
      },
    ],
  },
  {
    name: 'protein_variants/sort_by_sickle_genotype',
    url: sickleTourFixtures.unsorted,
    goal: 'Gather the people who carry the sickle allele among 3,202 genomes',
    steps: [
      {
        type: 'rightclick',
        anchor: {
          trackId: sickleTourFixtures.trackId,
          loc: sickleTourFixtures.variant,
          fracY: 0.5,
        },
        say: 'Sort the people by their genotype at the sickle variant',
      },
      { type: 'click', text: SORT_BY_GENOTYPE },
      {
        type: 'click',
        selector: trackMenu(sickleTourFixtures.trackId),
        say: 'Make the rows tall enough to see the carriers',
      },
      { type: 'click', text: 'Row height' },
      { type: 'click', text: 'Custom...' },
      { type: 'type', selector: '[role="dialog"] input', value: '2' },
      { type: 'click', selector: 'button::-p-text(Submit)' },
      {
        type: 'delay',
        ms: 0,
        say: 'Light blue is one copy and dark blue two: nearly every carrier has one',
      },
    ],
  },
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
    name: 'sv_callset_review/link_split_reads',
    url: svCallsetReviewTourFixtures.start,
    goal: 'Follow the tumor reads that support a chr7 to chr15 call',
    steps: [
      {
        type: 'click',
        selector: trackMenu(svCallsetReviewTourFixtures.tumorTrackId),
        say: 'Put the pieces of each tumor read on one row',
      },
      { type: 'click', text: 'Read connections' },
      { type: 'click', text: 'View as pairs/link supplementary alignments' },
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
