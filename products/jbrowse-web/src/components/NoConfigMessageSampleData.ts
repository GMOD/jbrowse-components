import { SV_CHANNELS_SETTINGS } from '../../../../plugins/alignments/src/LinearAlignmentsDisplay/menus/svChannelsPreset.ts'

interface SampleSection {
  title: string
  links: { label: string; href: string }[]
}

const volvox = 'test_data/volvox/config.json'
const demo = 'test_data/config_demo.json'

function configLink(config: string, params?: Record<string, string>) {
  return `?${new URLSearchParams({ config, ...params })}`
}

function viewLink(config: string, view: Record<string, unknown>) {
  const views = [{ type: 'LinearGenomeView', ...view }]
  return configLink(config, { session: `spec-${JSON.stringify({ views })}` })
}

function volvoxLink(loc: string, track: string | Record<string, unknown>) {
  return viewLink(volvox, { assembly: 'volvox', loc, tracks: [track] })
}

export const sampleSections: SampleSection[] = [
  {
    title: 'Configs',
    links: [
      { label: 'Volvox', href: configLink(volvox) },
      { label: 'Human demo (hg19, hg38)', href: configLink(demo) },
      {
        label: 'Many contigs',
        href: configLink('test_data/many_contigs/config.json'),
      },
      {
        label: 'Volvox (main thread RPC)',
        href: configLink('test_data/volvox/config_main_thread.json'),
      },
      {
        label: 'Volvox (auth)',
        href: configLink('test_data/volvox/config_auth.json'),
      },
      {
        label: 'Volvox (UCSC hub)',
        href: configLink('test_data/volvoxhub/config.json'),
      },
      {
        label: 'Volvox (custom theme)',
        href: configLink('test_data/volvox/theme.json'),
      },
      {
        label: 'Volvox (broken track config)',
        href: configLink('test_data/volvox/config_broken.json'),
      },
      {
        label: 'UCSC GenArk hub (GCF_019202715.1)',
        href: configLink('none', {
          hubURL:
            'https://genome-browser.s3.amazonaws.com/hubs/GCF/019/202/715/GCF_019202715.1/hub.txt',
        }),
      },
    ],
  },
  {
    title: 'Alignments',
    links: [
      {
        label: 'SV channels',
        href: volvoxLink('ctgA:1-50000', {
          trackId: 'volvox_sv_cram',
          ...SV_CHANNELS_SETTINGS,
        }),
      },
      {
        label: 'Read cloud',
        href: volvoxLink('ctgA:1-50000', {
          trackId: 'volvox_sv_cram',
          readConnections: { show: true, mark: 'rule' },
          encoding: { color: 'insertSizeAndOrientation' },
        }),
      },
      {
        label: 'Pairs as chains, colored by insert size and orientation',
        href: volvoxLink('ctgA:1-10000', {
          trackId: 'volvox_sv_cram',
          unit: 'chain',
          encoding: { color: 'insertSizeAndOrientation' },
        }),
      },
      {
        label: 'Long reads, split reads linked',
        href: volvoxLink('ctgA:1-50000', {
          trackId: 'volvox-long-reads-sv-bam',
          unit: 'chain',
        }),
      },
      {
        label: 'RNA-seq junctions, spliced reads first',
        href: volvoxLink('ctgA:28000-33000', {
          trackId: 'spliced',
          sort: 'spliced',
          junctions: { labels: { show: true } },
        }),
      },
      {
        label: 'Stranded RNA-seq, colored by first-of-pair strand',
        href: volvoxLink('ctgA:1-11300', {
          trackId: 'paired_end_stranded_rnaseq',
          encoding: { color: 'firstOfPairStrand' },
        }),
      },
      {
        label: 'WGBS methylation',
        href: viewLink('test_data/wgbs/config.json', {
          assembly: 'ref',
          loc: 'chrREF:3900-50000',
          tracks: [
            {
              trackId: 'bwa-meth.sorted.subselect.downsample',
              pileup: {
                bases: { show: true, encoding: { color: 'bisulfite' } },
              },
            },
          ],
        }),
      },
      {
        label: 'Fiber-seq (5mC and 6mA, MAGEL2)',
        href: viewLink(demo, {
          assembly: 'hg38',
          loc: '15:23615000-23680000',
          tracks: [
            {
              trackId: 'HG002_WGS_fiberseq.MAGEL2_2',
              pileup: {
                bases: { show: true, encoding: { color: 'modifications' } },
              },
            },
          ],
        }),
      },
    ],
  },
  {
    title: 'Genes and proteins',
    links: [
      {
        label: 'PTEN, colored by CDS frame',
        href: viewLink(demo, {
          assembly: 'hg38',
          loc: '10:87863113-87971930',
          tracks: ['ncbi_refseq_109_hg38_latest'],
          translation: { frame: true },
        }),
      },
      {
        label: 'SARS-CoV-2 polyprotein (ORF1ab peptides)',
        href: viewLink('test_data/sars-cov2/config.json', {
          assembly: 'Wuhan-Hu-1',
          loc: 'NC_045512.2:266-21555',
          tracks: ['ncbi_genes_with_mature_peptides'],
          translation: { frame: true },
        }),
      },
      {
        label: 'Human mitochondrion (transl_table=2, polyA stops)',
        href: configLink('test_data/human_mito/config.json'),
      },
    ],
  },
  {
    title: 'Variants and signal',
    links: [
      {
        label: 'Human trio phased VCF',
        href: configLink(demo, {
          session: 'share-vQBatl-Of9',
          password: 'Mhl6F',
        }),
      },
      {
        label: 'Tetraploid potato multi-sample VCF',
        href: configLink('https://jbrowse.org/genomes/potato/config.json'),
      },
      {
        label: 'GWAS (Manhattan and LD)',
        href: configLink('test_data/config_gwas.json'),
      },
      {
        label: 'COLO829 tumor vs normal multi-bigWig',
        href: configLink(demo, {
          session: 'share-7skGDzEmMi',
          password: 'NGzLX',
        }),
      },
      {
        label: 'ChromHMM states (Roadmap, 127 epigenomes)',
        href: viewLink(demo, {
          assembly: 'hg19',
          loc: '11:5200000-5400000',
          tracks: ['roadmap_chromhmm_multirow_hg19'],
        }),
      },
      {
        label: 'Hi-C contact matrix (chr17)',
        href: viewLink(demo, {
          assembly: 'hg19',
          loc: '17:1-83257441',
          tracks: ['hic'],
        }),
      },
    ],
  },
  {
    title: 'Structural variants',
    links: [
      {
        label: 'Breakpoint split view',
        href: configLink('test_data/breakpoint/config.json'),
      },
      {
        label: 'Inversion, single-row breakpoint view',
        href: configLink(demo, {
          session: 'share-sA7riIQWhJ',
          password: '3pkHd',
        }),
      },
      {
        label: 'SKBR3 SV inspector',
        href: configLink(demo, {
          session: 'share-n9_vE/El2R',
          password: 'wu9J6',
        }),
      },
      {
        label: 'Circular view',
        href: viewLink(volvox, {
          type: 'CircularView',
          assembly: 'volvox',
          tracks: ['volvox_sv_test'],
        }),
      },
      {
        label: 'BEDPE arcs',
        href: volvoxLink('ctgA:1-50000', 'volvox_bedpe'),
      },
    ],
  },
  {
    title: 'Comparative',
    links: [
      {
        label: 'Grape/peach/cacao 3-way synteny (MCScan blocks)',
        href: configLink(
          'https://jbrowse.org/demos/grape_peach_cacao/config.json',
        ),
      },
      {
        label: 'hs1 vs mm39 synteny',
        href: configLink('test_data/hs1_vs_mm39/config.json'),
      },
      {
        label: 'hs1 vs mm39 dotplot',
        href: viewLink('test_data/hs1_vs_mm39/config.json', {
          type: 'DotplotView',
          tracks: ['hs1ToMm39.over.chain.pif'],
          views: [{ assembly: 'hs1' }, { assembly: 'mm39' }],
          autoDiagonalize: true,
          encoding: { color: 'query' },
          filter: [{ field: 'length', gte: 1000000 }],
        }),
      },
      {
        label: 'C. elegans 26-way MAF with conservation band',
        href: viewLink('https://jbrowse.org/demos/ce/config.json', {
          assembly: 'ce11',
          loc: 'chrI:2998500-3001800',
          tracks: [
            {
              trackId: 'ce11.26way',
              displaySnapshot: {
                type: 'LinearMafDisplay',
                conservation: { show: true },
              },
            },
          ],
        }),
      },
      {
        label:
          'MAF row to that species’ own genome (drag-select a row, right-click)',
        href: viewLink('test_data/volvox/config_maf_navigation.json', {
          assembly: 'volvox',
          loc: 'ctgA:1-2000',
          tracks: ['volvox_maf_navigable'],
        }),
      },
    ],
  },
]
