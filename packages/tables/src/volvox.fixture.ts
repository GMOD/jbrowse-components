import path from 'node:path'
import { pathToFileURL } from 'node:url'

import type {
  AlignmentTablesArgs,
  FeatureTablesArgs,
  VariantTablesArgs,
  WiggleTablesArgs,
} from './index.ts'

const VOLVOX = path.resolve('test_data/volvox')
const METHYLATION = path.resolve('test_data/methylation_test')
const ARABIDOPSIS = path.resolve('test_data/arabidopsis_methylation')
const WGBS = path.resolve('test_data/wgbs')
const DOG10K = path.resolve('test_data/dog10k')
const uri = (file: string, dir = VOLVOX) => ({
  uri: pathToFileURL(path.join(dir, file)).href,
  locationType: 'UriLocation',
})

const sequenceAdapter = {
  type: 'IndexedFastaAdapter',
  fastaLocation: uri('volvox.fa'),
  faiLocation: uri('volvox.fa.fai'),
}
const region = { refName: 'ctgA', start: 1000, end: 6000 }

export const BAM = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-sorted.bam'),
    index: { location: uri('volvox-sorted.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region,
} satisfies AlignmentTablesArgs

/** Reads in two read groups, `RG:Z:4` and `RG:Z:5`. */
export const READ_GROUPS = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-rg.bam'),
    index: { location: uri('volvox-rg.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 0, end: 50000 },
} satisfies AlignmentTablesArgs

/**
 * Yeast RNA-seq reads over 1-448 kb of a 1.08 Mb `ctgA`, wider than the GPU
 * coverage bar cap. Not volvox's `ctgA`, so read with no sequence adapter.
 */
export const WIDE_RNASEQ = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('paired_rnaseq.bam'),
    index: { location: uri('paired_rnaseq.bam.bai'), indexType: 'BAI' },
  },
  region: { refName: 'ctgA', start: 0, end: 450000 },
} satisfies AlignmentTablesArgs

export const SPLICED = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('spliced.bam'),
    index: { location: uri('spliced.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 400, end: 1300 },
} satisfies AlignmentTablesArgs

/**
 * The SAM spec's example reads, none with base qualities (QUAL `*`), as a
 * CRAM.
 */
export const NO_QUALITIES = {
  adapterConfig: {
    type: 'CramAdapter',
    cramLocation: uri('volvox-samspec.cram'),
    craiLocation: uri('volvox-samspec.cram.crai'),
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 0, end: 60 },
} satisfies AlignmentTablesArgs

/** wgsim's simulated short reads, over ctgA and ctgB. */
export const WGSIM = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('wgsim_short_reads.bam'),
    index: { location: uri('wgsim_short_reads.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 1000, end: 2000 },
} satisfies AlignmentTablesArgs

/** Simulated short pairs over ctgA and ctgB, with MD tags, around SVs. */
export const SV_READS = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-sv.bam'),
    index: { location: uri('volvox-sv.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgB', start: 1000, end: 2500 },
} satisfies AlignmentTablesArgs

export const PAIRED_INVERSION = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-simple-inv-paired.bam'),
    index: {
      location: uri('volvox-simple-inv-paired.bam.bai'),
      indexType: 'BAI',
    },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 18000, end: 32000 },
} satisfies AlignmentTablesArgs

/**
 * Split reads whose middle segment, at ctgA:20000-30000, lies between the two
 * regions and in neither: under chain unit each is one straight line along its
 * row.
 */
export const SPLIT_INVERSION_GAP = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-simple-inv.bam'),
    index: { location: uri('volvox-simple-inv.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  regions: [
    { refName: 'ctgA', start: 14999, end: 19950 },
    { refName: 'ctgA', start: 30009, end: 33000 },
  ],
}

/** A mate pair and a split read, each with its two pieces overlapping. */
export const OVERLAP = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-overlap.bam'),
    index: { location: uri('volvox-overlap.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 900, end: 2600 },
} satisfies AlignmentTablesArgs

export const LONG_READS = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('volvox-long-reads-sv.bam'),
    index: { location: uri('volvox-long-reads-sv.bam.bai'), indexType: 'BAI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 1000, end: 20000 },
} satisfies AlignmentTablesArgs

/** Seven ONT reads over a clip of hg38 chr20, with 5mC calls. */
export const METHYLATED = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('methylation_clip.bam', METHYLATION),
    index: {
      location: uri('methylation_clip.bam.bai', METHYLATION),
      indexType: 'BAI',
    },
  },
  sequenceAdapter: {
    type: 'IndexedFastaAdapter',
    fastaLocation: uri('hg38_clip.fa', METHYLATION),
    faiLocation: uri('hg38_clip.fa.fai', METHYLATION),
  },
  region: { refName: '20', start: 10000, end: 20000 },
} satisfies AlignmentTablesArgs

/** ONT 5mC and 5hmC calls on Arabidopsis, methylated in every cytosine context. */
export const ARABIDOPSIS_METHYLATED = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('arabidopsis_meth.bam', ARABIDOPSIS),
    index: {
      location: uri('arabidopsis_meth.bam.bai', ARABIDOPSIS),
      indexType: 'BAI',
    },
  },
  sequenceAdapter: {
    type: 'IndexedFastaAdapter',
    fastaLocation: uri('arabidopsis_chr1.fa', ARABIDOPSIS),
    faiLocation: uri('arabidopsis_chr1.fa.fai', ARABIDOPSIS),
  },
  region: { refName: 'NC_003070.9', start: 2000, end: 5000 },
} satisfies AlignmentTablesArgs

/** bwa-meth paired WGBS reads, on both strands. */
export const WGBS_READS = {
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: uri('bwa-meth.sorted.subselect.downsample.bam', WGBS),
    index: {
      location: uri('bwa-meth.sorted.subselect.downsample.bam.bai', WGBS),
      indexType: 'BAI',
    },
  },
  sequenceAdapter: {
    type: 'IndexedFastaAdapter',
    fastaLocation: uri('ref.fa', WGBS),
    faiLocation: uri('ref.fa.fai', WGBS),
  },
  region: { refName: 'chrREF', start: 28000, end: 30000 },
} satisfies AlignmentTablesArgs

export const CRAM = {
  adapterConfig: {
    type: 'CramAdapter',
    cramLocation: uri('volvox-sorted.cram'),
    craiLocation: uri('volvox-sorted.cram.crai'),
  },
  sequenceAdapter,
  region,
} satisfies AlignmentTablesArgs

/** volvox's genes, mRNAs, exons and CDS over the whole contig, at 50 bp/px. */
export const GFF3 = {
  adapterConfig: {
    type: 'Gff3TabixAdapter',
    gffGzLocation: uri('volvox.sort.gff3.gz'),
    index: { location: uri('volvox.sort.gff3.gz.tbi'), indexType: 'TBI' },
  },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 0, end: 50000 },
  bpPerPx: 50,
} satisfies FeatureTablesArgs

export const BIGBED = {
  adapterConfig: { type: 'BigBedAdapter', bigBedLocation: uri('volvox.bb') },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 0, end: 50000 },
  bpPerPx: 50,
} satisfies FeatureTablesArgs

/**
 * volvox's genes as BED12, tabix-indexed, read with no sequence: nothing
 * states the contig's length.
 */
export const BED_TABIX = {
  adapterConfig: {
    type: 'BedTabixAdapter',
    bedGzLocation: uri('volvox-bed12.bed.gz'),
    index: { location: uri('volvox-bed12.bed.gz.tbi'), indexType: 'TBI' },
  },
  region: { refName: 'ctgA', start: 15_000, end: 25_000 },
  bpPerPx: 10,
} satisfies FeatureTablesArgs

/** volvox's EDEN gene and its transcripts as a GTF. */
export const GTF = {
  adapterConfig: { type: 'GtfAdapter', gtfLocation: uri('volvox.sorted.gtf') },
  sequenceAdapter,
  region: { refName: 'ctgA', start: 0, end: 10_000 },
  bpPerPx: 10,
} satisfies FeatureTablesArgs

/**
 * Inversions, an inverted duplication and a deletion-inversion, with no
 * samples: the variant display draws its records band alone.
 */
export const SITES_SVS = {
  adapterConfig: {
    type: 'VcfTabixAdapter',
    vcfGzLocation: uri('volvox.inv.vcf.gz'),
    index: { location: uri('volvox.inv.vcf.gz.tbi'), indexType: 'TBI' },
  },
  region: { refName: 'ctgA', start: 0, end: 35_000 },
  bpPerPx: 35,
} satisfies FeatureTablesArgs

/** A signed microarray track over the whole contig, at 50 bp/px. */
export const SIGNED_BIGWIG = {
  adapterConfig: {
    type: 'BigWigAdapter',
    bigWigLocation: uri('volvox_microarray_posneg.bw'),
  },
  region: { refName: 'ctgA', start: 0, end: 50000 },
  bpPerPx: 50,
} satisfies WiggleTablesArgs

/** The coverage of `BAM`'s reads as a BigWig. */
export const COVERAGE_BIGWIG: WiggleTablesArgs = {
  adapterConfig: {
    type: 'BigWigAdapter',
    bigWigLocation: uri('volvox-sorted.bam.coverage.bw'),
  },
  region: { refName: 'ctgA', start: 0, end: 50000 },
  bpPerPx: 50,
}

/** 39 dogs genotyped at 490 SNVs across CYP1A2, a few of them phased. */
export const DOG_VCF = {
  adapterConfig: {
    type: 'VcfTabixAdapter',
    vcfGzLocation: uri('dog10k_cyp1a2_snvs.vcf.gz', DOG10K),
    index: { location: uri('dog10k_cyp1a2_snvs.vcf.gz.csi', DOG10K) },
  },
  region: { refName: 'chr30', start: 38258000, end: 38265000 },
} satisfies VariantTablesArgs

/** Dog10K structural variants at AMY2B, each sample's group and breed in a samples file. */
export const DOG_SV = {
  adapterConfig: {
    type: 'VcfTabixAdapter',
    vcfGzLocation: uri('dog10k_amy2b_svs.vcf.gz', DOG10K),
    index: { location: uri('dog10k_amy2b_svs.vcf.gz.csi', DOG10K) },
    samplesTsvLocation: uri('dog10k_amy2b_samples.tsv', DOG10K),
  },
  region: { refName: 'chr6', start: 47340000, end: 47420000 },
} satisfies VariantTablesArgs

/**
 * `posneg_rw1.bw` as a BedGraph over ctgA and ctgB: nothing states either
 * contig's length.
 */
export const BEDGRAPH = {
  adapterConfig: {
    type: 'BedGraphAdapter',
    bedGraphLocation: uri('posneg_rw1.bedgraph'),
  },
  region: { refName: 'ctgA', start: 20_000, end: 30_000 },
  bpPerPx: 10,
} satisfies WiggleTablesArgs

/**
 * Breakends joining ctgA and ctgB, with no samples and no `##contig` lines:
 * nothing states either contig's length.
 */
export const BREAKENDS = {
  adapterConfig: {
    type: 'VcfTabixAdapter',
    vcfGzLocation: uri('volvox.dup.vcf.gz'),
    index: { location: uri('volvox.dup.vcf.gz.tbi'), indexType: 'TBI' },
  },
  region: { refName: 'ctgA', start: 20_000, end: 25_000 },
} satisfies VariantTablesArgs

/** Three signed BigWigs as one multi-wiggle track, `posneg_rw1` to `3`. */
export const MULTI_BIGWIG: WiggleTablesArgs = {
  adapterConfig: {
    type: 'MultiWiggleAdapter',
    subadapters: [1, 2, 3].map(n => ({
      type: 'BigWigAdapter',
      name: `posneg_rw${n}`,
      bigWigLocation: uri(`posneg_rw${n}.bw`),
    })),
  },
  region: { refName: 'ctgA', start: 0, end: 50000 },
  bpPerPx: 50,
}
