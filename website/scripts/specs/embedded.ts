import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

export const embeddedSpecs: ScreenshotSpec[] = [
  // `viewState` copies docs/tutorials/embed_linear_genome_view.md verbatim; edit
  // both together. Remote-data timing jitter needs the relaxed diff gate.
  {
    mode: 'embedded',
    name: 'embed_linear_genome_view/final',
    // a page around the component, since the page is what the tutorial builds
    page: {
      heading: 'BRCA1 in our samples',
      before:
        'We sequenced the exomes of our cohort and compared them with the variants already known in the 1000 Genomes Project. The browser below shows the reads over the largest exon of BRCA1. Drag to move along the gene, or click a read or a variant for its details.',
      after:
        'Reads were aligned with BWA-MEM. Contact the lab for access to the remaining samples.',
    },
    viewState: {
      assembly: {
        name: 'hg38',
        uri: 'https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz',
        refNameAliases: {
          uri: 'https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt',
        },
        cytobands: {
          uri: 'https://jbrowse.org/genomes/GRCh38/cytoBand.txt',
        },
        geneticCodes: { chrM: 2 },
      },
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'ncbi_genes',
          name: 'NCBI RefSeq Genes',
          assemblyNames: ['hg38'],
          category: ['Genes'],
          adapter: {
            type: 'Gff3TabixAdapter',
            uri: 'https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz',
          },
        },
        {
          type: 'AlignmentsTrack',
          trackId: 'NA12878_exome',
          name: 'NA12878 Exome',
          assemblyNames: ['hg38'],
          category: ['1000 Genomes', 'Alignments'],
          adapter: {
            type: 'CramAdapter',
            uri: 'https://jbrowse.org/genomes/GRCh38/alignments/NA12878/NA12878.alt_bwamem_GRCh38DH.20150826.CEU.exome.cram',
          },
        },
        {
          type: 'VariantTrack',
          trackId: '1000g_vcf',
          name: '1000 Genomes Variant Calls',
          assemblyNames: ['hg38'],
          category: ['1000 Genomes', 'Variants'],
          adapter: {
            type: 'VcfTabixAdapter',
            uri: 'https://jbrowse.org/genomes/GRCh38/variants/ALL.wgs.shapeit2_integrated_snvindels_v2a.GRCh38.27022019.sites.vcf.gz',
          },
        },
      ],
      defaultSession: {
        name: 'My session',
        margin: 0,
        view: {
          id: 'linearGenomeView',
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: '17:43,091,000..43,095,500',
          tracks: ['ncbi_genes', 'NA12878_exome', '1000g_vcf'],
        },
      },
    },
    readyText: 'NCBI RefSeq Genes',
    readyTimeout: 90000,
    viewportWidth: 1200,
    viewportHeight: 900,
    diffThreshold: 0.02,
  },
]
