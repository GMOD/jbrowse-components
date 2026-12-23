const INDEX_SLOTS = new Set([
  'baiLocation',
  'craiLocation',
  'faiLocation',
  'taiLocation',
])

const FILE_NAMES: Record<string, string> = {
  bam: 'BAM file',
  cram: 'CRAM file',
  sam: 'SAM file',
  vcf: 'VCF file',
  vcfGz: 'VCF file',
  bigWig: 'BigWig file',
  bigBed: 'BigBed file',
  bed: 'BED file',
  bedGz: 'BED file',
  bedGraph: 'bedGraph file',
  bedGraphGz: 'bedGraph file',
  bedpe: 'BEDPE file',
  gff: 'GFF3 file',
  gffGz: 'GFF3 file',
  gtf: 'GTF file',
  gtfGz: 'GTF file',
  fasta: 'FASTA file',
  twoBit: '2bit file',
  hic: 'Hi-C file',
  paf: 'PAF file',
  pifGz: 'PIF file',
  delta: 'Delta file',
  chain: 'Chain file',
  mafGz: 'MAF file',
  tafGz: 'TAF file',
  chromSizes: 'Chrom sizes file',
  nh: 'Newick tree file',
  mcscanBlocks: 'MCScan blocks file',
  mcscanAnchors: 'MCScan anchors file',
  mcscanSimpleAnchors: 'MCScan simple anchors file',
  bed1: 'BED file (first genome)',
  bed2: 'BED file (second genome)',
  out: 'MashMap output file',
  blastTable: 'BLAST table',
  ld: 'PLINK LD file',
  starFusion: 'STAR-Fusion file',
  genbank: 'GenBank file',
  endpoint: 'SPARQL endpoint',
  htsgetBase: 'htsget server',
  rootUrlTemplate: 'NCList URL template',
  samplesTsv: 'Samples table',
}

function sentenceCase(camel: string) {
  const words = camel.replaceAll(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** What a user calls the file a location slot at `path` holds. */
export function fileLocationLabel(path: string[], assemblyName?: unknown) {
  const name = path.at(-1) ?? ''
  const stem = name.replace(/Location$/, '')
  const label =
    path.includes('index') || INDEX_SLOTS.has(name)
      ? 'Index file'
      : name === 'gziLocation'
        ? 'Index file (.gzi)'
        : (FILE_NAMES[stem] ?? `${sentenceCase(stem)} file`)
  return typeof assemblyName === 'string' && assemblyName
    ? `${label} (${assemblyName})`
    : label
}
