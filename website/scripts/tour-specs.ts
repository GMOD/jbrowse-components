// The tours with no clip: a page embeds one with `<Tour name="..." />`, and the
// reader takes it in the app. video-specs.ts holds the filmed ones, which get
// the same in-app tour from their own steps.
import { hicTourFixtures, strandTourFixtures } from './specs/alignments.ts'
import { gcTourFixtures } from './specs/bigwig.ts'
import { brassicaTourFixtures } from './specs/brassica_ack.ts'
import { bcrAblTourFixtures, circularTourFixtures } from './specs/cancer_sv.ts'
import { chipseqTourFixtures } from './specs/chipseq_peaks.ts'
import { cnvTourFixtures } from './specs/cnv1000g.ts'
import { genomesBasicsVideoFixtures } from './specs/genomes_basics.ts'
import { lctTourFixtures } from './specs/ld.ts'
import { cattleTourFixtures } from './specs/pangenome_cattle_polled.ts'
import { sickleTourFixtures } from './specs/protein_variants.ts'
import { qcTourFixtures } from './specs/qc.ts'
import { riceTourFixtures } from './specs/rice_grain_width.ts'
import { rnaseqTourFixtures } from './specs/rnaseq.ts'
import { soybeanTourFixtures } from './specs/soybean_rhg1.ts'
import { spreadsheetTourFixtures, svChannelsTourFixtures } from './specs/sv.ts'
import { svCallsetReviewTourFixtures } from './specs/sv_callset_review.ts'
import { syntenyTourFixtures } from './specs/synteny.ts'
import { SORT_BY_GENOTYPE } from './specs/ui.ts'
import { connectionTourFixtures } from './specs/user_guides.ts'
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

const OPEN_TRACK_SELECTOR = 'button::-p-text(Open track selector)'
const CLOSE_DRAWER = 'button[aria-label="Close drawer"]'

export const tourSpecs: TourSpec[] = [
  {
    name: 'mcscan_synteny/older_grape_copy',
    url: syntenyTourFixtures.genePairs.url,
    goal: 'Compare a stretch of peach with both of its grape copies',
    steps: [
      {
        type: 'click',
        selector: trackMenu(syntenyTourFixtures.genePairs.trackId),
        say: 'Draw a lane for each grape chromosome that pairs with this window',
      },
      { type: 'click', text: 'Display types' },
      { type: 'click', text: 'Multi-way synteny display' },
      {
        type: 'click',
        selector: trackMenu(syntenyTourFixtures.genePairs.trackId),
        say: 'Move the chr9 lane above peach, so each copy sits beside it',
      },
      { type: 'click', text: 'Lanes' },
      // by row, since the lane's own header reads the same
      { type: 'click', selector: cascade('submenu', 'grape chr9') },
      { type: 'click', text: 'Move up' },
      { type: 'click', text: 'Move up' },
      { type: 'press', key: 'Escape' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'The older copy on chr9, above, pairs with 9 peach genes; the ortholog on chr11, below, with 50',
      },
    ],
  },
  {
    name: 'hg38_vertebrates/chr2_fusion_copies',
    url: syntenyTourFixtures.apes.url,
    goal: 'See the two ape chromosomes that fused into human chr2',
    steps: [
      {
        type: 'click',
        selector: trackMenu(syntenyTourFixtures.apes.trackId),
        say: 'Give each ape a lane for each chromosome that matches this window',
      },
      { type: 'click', text: 'Lanes' },
      { type: 'click', text: 'One lane per copy' },
      // the menu grows, which puts a lane's submenu under the pointer
      { type: 'press', key: 'Escape' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'Each ape has one chromosome that matches left of the fusion and another that matches right of it',
      },
    ],
  },
  {
    name: 'chipseq_peaks/chip_over_input',
    url: chipseqTourFixtures.rowPerFile,
    goal: 'Lay each ChIP over its input at PER1',
    steps: [
      {
        type: 'click',
        selector: trackMenu(chipseqTourFixtures.trackId),
        say: 'Put each sample and its control on one row',
      },
      { type: 'click', text: 'Plot type' },
      { type: 'click', text: 'Rows by group' },
      { type: 'click', text: 'Bar plot' },
      { type: 'press', key: 'Escape' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'The input, grey, is drawn in front, so red shows only where the ChIP is higher',
      },
    ],
  },
  {
    name: 'user_guides/cumulative_gc_skew',
    url: gcTourFixtures.content,
    goal: "Find a bacterium's replication origin from its sequence",
    steps: [
      {
        type: 'click',
        selector: trackMenu(gcTourFixtures.trackId),
        say: 'Plot G minus C, added up along the chromosome',
      },
      { type: 'click', text: 'GC parameters' },
      { type: 'click', text: 'Cumulative GC skew' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'The curve is lowest at the replication origin and highest at the terminus',
      },
    ],
  },
  {
    name: 'user_guides/hic_observed_expected',
    url: hicTourFixtures.counts,
    goal: 'Bring out the compartments of a chromosome in Hi-C',
    steps: [
      {
        type: 'click',
        selector: trackMenu('hic'),
        say: 'Divide each count by the count expected at its distance',
      },
      { type: 'click', text: 'Values' },
      { type: 'click', text: 'Observed/expected' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'Red blocks join two regions of the same compartment, and blue blocks opposite ones',
      },
    ],
  },
  {
    name: 'user_guides/coverage_by_strand',
    url: strandTourFixtures.ungrouped,
    goal: 'Tell a basecalling error from a variant by strand',
    steps: [
      {
        type: 'click',
        selector: trackMenu(strandTourFixtures.trackId),
        say: 'A and B both have many mismatches. Give each strand a coverage band',
      },
      { type: 'click', text: 'Group by' },
      { type: 'click', text: 'Strand' },
      { type: 'click', selector: cascade('submenu', 'Show') },
      { type: 'click', text: 'Show pileup' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: 'A is colored in the reverse reads alone, a basecalling error; B in both strands, a real variant',
      },
    ],
  },
  {
    name: 'user_guides/sv_channels',
    url: svChannelsTourFixtures.onePileup,
    goal: 'Separate the reads that support a deletion from the rest',
    steps: [
      {
        type: 'click',
        selector: trackMenu(svChannelsTourFixtures.trackId),
        say: 'The arc marks a 20 kb deletion. Give the reads that support it their own band',
      },
      { type: 'click', text: 'Presets' },
      { type: 'click', text: 'SV channels' },
      {
        type: 'delay',
        ms: 0,
        say: 'The top band holds the reads that support the deletion; the rest are counted in the coverage below',
      },
    ],
  },
  {
    name: 'user_guides/open_connection',
    url: connectionTourFixtures.bareGenome,
    goal: "Open another JBrowse's tracks in your own",
    steps: [
      {
        type: 'click',
        text: 'File',
        say: 'Connect to a config.json that lists several hundred hg38 tracks',
      },
      { type: 'click', text: 'Open connection...' },
      { type: 'click', selector: '.MuiStepContent-root [role="combobox"]' },
      { type: 'click', text: 'JB2 Track Hub' },
      { type: 'click', selector: '[data-testid="addConnectionNext"]' },
      {
        type: 'type',
        selector:
          '.MuiStepContent-root input[type="text"]:not([data-testid="urlInput"])',
        value: 'UCSC hg38',
        say: 'Name it, and give its address',
      },
      {
        type: 'type',
        selector: '[data-testid="urlInput"]',
        value: connectionTourFixtures.hubUrl,
      },
      { type: 'click', selector: '[data-testid="addConnectionNext"]' },
      {
        type: 'click',
        selector: OPEN_TRACK_SELECTOR,
        say: 'Its tracks are now in the track selector, under its name',
      },
      { type: 'type', text: 'Filter tracks', value: 'MANE' },
      { type: 'click', text: connectionTourFixtures.trackName },
      { type: 'click', selector: CLOSE_DRAWER },
      {
        type: 'delay',
        ms: 0,
        say: 'The session keeps the tracks you opened, and does not read the hub again to show them',
      },
    ],
  },
  {
    name: 'user_guides/step_through_calls',
    url: spreadsheetTourFixtures.sheetAndReads,
    goal: 'Check translocation calls one after another in the reads',
    steps: [
      {
        type: 'type',
        selector: '[data-testid="spreadsheet-search"]',
        value: 'TRA 8:7',
        say: 'Keep the translocations (TRA) with 8:7 in either location',
      },
      {
        type: 'click',
        selector:
          '[data-testid="spreadsheet-view-data-grid"] tbody td:nth-child(6)',
        say: "Open a call's two ends side by side",
      },
      {
        type: 'press',
        key: 'ArrowDown',
        say: 'Move to the next call, with the same reads',
      },
      {
        type: 'delay',
        ms: 0,
        say: 'A line joins the pieces of one read, so lines across the middle support the call',
      },
    ],
  },
  {
    name: 'user_guides/circular_chords',
    url: circularTourFixtures.empty,
    goal: "Draw a tumor's structural variants on one circle",
    steps: [
      { type: 'click', text: 'Add', say: 'Open the genome as a circle' },
      { type: 'click', text: 'Circular view' },
      { type: 'click', selector: 'button::-p-text(Launch)' },
      {
        type: 'click',
        selector: '[data-testid="circular_track_select"]',
        say: 'Turn on a track of structural variant calls',
      },
      { type: 'click', text: circularTourFixtures.callsetName },
      { type: 'click', selector: CLOSE_DRAWER },
      {
        type: 'delay',
        ms: 0,
        say: 'Each chord joins the two ends of a call: one across the circle is a translocation. Click a chord for its details',
      },
    ],
  },
  {
    name: 'brassica/reorder_chromosomes',
    url: brassicaTourFixtures.unordered,
    goal: 'Line up three Brassica rapa chromosomes under Arabidopsis chr4',
    steps: [
      {
        type: 'click',
        selector: '[aria-label="Zoom and layout options"]',
        say: 'Order and turn the B. rapa chromosomes to follow chr4',
      },
      { type: 'click', text: 'Re-order chromosomes...' },
      { type: 'click', selector: '[role="dialog"] button::-p-text(Start)' },
      { type: 'click', selector: '[role="dialog"] button::-p-text(Close)' },
      {
        type: 'delay',
        ms: 0,
        say: 'Each color is one ancestral block, and block U, the right half of chr4, has a copy on all three',
      },
    ],
  },
  {
    name: 'pangenome_cattle/duplication_joins',
    url: cattleTourFixtures.segment,
    goal: "Find where the polled sire's 80 kb duplication joins",
    steps: [
      {
        type: 'type',
        selector: LOCATION_BOX,
        value: cattleTourFixtures.joinsWindow,
        say: "Put the segment's end beside its start",
      },
      { type: 'press', key: 'Enter' },
      {
        type: 'click',
        selector: trackMenu(cattleTourFixtures.sireTrackId),
        say: "Give the sire's split reads a band of their own",
      },
      { type: 'click', text: 'Group by' },
      { type: 'click', text: 'Split reads' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: "The sire's split reads stop at the segment's end and go on at its start; the calf's reads run straight across both",
      },
    ],
  },
  {
    name: 'pangenome_rice/sort_by_lead_snp',
    url: riceTourFixtures.unsorted,
    goal: 'Compare the seed width of rice with each allele at qSW5',
    steps: [
      {
        type: 'rightclick',
        anchor: riceTourFixtures.column,
        say: 'Sort the accessions by their genotype at the lead SNP',
      },
      { type: 'click', text: SORT_BY_GENOTYPE },
      {
        type: 'delay',
        ms: 0,
        say: 'The strip at the left is seed width: indica rows with the alt allele are mostly red, the wider seeds',
      },
    ],
  },
  {
    name: 'k562_fusions/link_split_reads',
    url: bcrAblTourFixtures.unlinked,
    goal: 'Follow the reads that join BCR to ABL1',
    steps: [
      {
        type: 'click',
        selector: trackMenu(bcrAblTourFixtures.trackId),
        say: 'Put the two pieces of each read on one row',
      },
      { type: 'click', text: 'Read connections' },
      { type: 'click', text: 'View as pairs/link supplementary alignments' },
      {
        type: 'click',
        text: 'Filter by',
        say: 'Keep only the reads that align in more than one piece',
      },
      { type: 'click', text: 'Split reads' },
      { type: 'click', text: 'Only split reads' },
      { type: 'press', key: 'Escape' },
      ...leaveSubmenu,
      {
        type: 'delay',
        ms: 0,
        say: "Reads leave BCR, left, and go on in ABL1's intron 1, middle, or at its exon 2, right",
      },
    ],
  },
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
        say: 'Once it finishes, people with similar copy number sit together: red is more than two copies, blue fewer',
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
        say: 'Across LCT, the lactase-persistence haplotype is one uniform block of rows; the others are mosaics',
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
        anchor: sickleTourFixtures.record,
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
