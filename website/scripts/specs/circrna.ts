import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// demos/circrna/config.json is the source of the hosted config.
const CIRCRNA_CONFIG = 'https://jbrowse.org/demos/circrna/config.json'

const READS = 'hela_rnaser_reads'
const CONTROL_READS = 'hela_control_reads'

// ZKSCAN1's circle: exon 2 starts at 100,023,410 and exon 3 ends at
// 100,024,310, so the back-splice arc spans the two and peaks midway.
const BACKSPLICE_APEX = 'chr7:100,023,860'
// the linear splice from exon 3 out to the next exon, near 100,029,800, left
// of its apex so the arrowhead clears the count printed there
const LINEAR_OUT_APEX = 'chr7:100,026,400'

// A callout on a reads track's aggregate arc: the arcs sit in the strip at the
// top of the track, so the anchor counts down from its top edge.
const arcCallout = (
  trackId: string,
  loc: string,
  text: string,
  arcDy: number,
  dx: number,
  dy: number,
) => ({
  type: 'text' as const,
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId, loc, fracY: 0, dy: arcDy },
  dx,
  dy,
})

export const circrnaSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'circrna/zkscan1_backsplice',
    url: lgvSession(CIRCRNA_CONFIG, {
      assembly: 'hg38',
      loc: 'chr7:100,023,200..100,024,600',
      tracks: [
        'ncbi_refseq_genes',
        'hela_rnaser_backsplice',
        { trackId: READS, height: 320 },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    viewportHeight: 900,
    annotations: [
      arcCallout(READS, BACKSPLICE_APEX, 'back-splice: 31 reads', 28, 250, -45),
    ],
  },
  {
    mode: 'url',
    name: 'circrna/zkscan1_rnase_vs_control',
    url: lgvSession(CIRCRNA_CONFIG, {
      assembly: 'hg38',
      loc: 'chr7:100,021,500..100,031,000',
      tracks: [
        'ncbi_refseq_genes',
        { trackId: READS, height: 220 },
        { trackId: CONTROL_READS, height: 220 },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    viewportHeight: 900,
    annotations: [
      arcCallout(READS, BACKSPLICE_APEX, 'back-splice stays', 22, -200, 95),
      arcCallout(READS, LINEAR_OUT_APEX, 'linear splice: 2 reads', 5, 0, 80),
      arcCallout(
        CONTROL_READS,
        LINEAR_OUT_APEX,
        'untreated: 75 reads',
        4,
        0,
        80,
      ),
    ],
  },
  {
    mode: 'url',
    name: 'circrna/cdr1as_isocirc',
    url: lgvSession(CIRCRNA_CONFIG, {
      assembly: 'hg38',
      loc: 'chrX:140,782,800..140,785,000',
      tracks: [
        'ncbi_refseq_genes',
        { trackId: 'hek293_isocirc_reads', height: 420 },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    viewportHeight: 800,
    // The teal back-splice runs the whole exon, over the purple splices. Each
    // exact span is its own arc, and the reads' ends scatter, so the apex
    // prints several counts; the leader takes the arc's left shoulder, clear
    // of them. The main span (140,783,152-140,784,660) counts 9 crossings,
    // from 5 reads: one read crosses 3 times, two twice, two once
    // (samtools view of SRR10612055.slice.bam, read-adjacent segments).
    annotations: [
      arcCallout(
        'hek293_isocirc_reads',
        'chrX:140,783,350',
        'back-splice: 9 laps, from 5 reads',
        33,
        200,
        90,
      ),
    ],
  },
]
