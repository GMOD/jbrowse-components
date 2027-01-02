import {
  indexCandidateNames,
  pairIndexFiles,
  pairSelection,
  resolveIndexType,
  sidecarCandidateNames,
} from './indexCandidates.ts'

describe('indexCandidateNames', () => {
  it('offers the three spellings a BAM index is written under', () => {
    // samtools writes reads.bam.bai, htslib .csi, Picard/GATK reads.bai
    expect(indexCandidateNames('reads.bam')).toEqual([
      'reads.bam.bai',
      'reads.bam.csi',
      'reads.bai',
    ])
  })

  it('offers both CRAM spellings', () => {
    expect(indexCandidateNames('reads.cram')).toEqual([
      'reads.cram.crai',
      'reads.crai',
    ])
  })

  it('spells a tabix index by the compression, not the content', () => {
    // a .gz here is a bgzipped VCF/GFF/BED, all indexed the same two ways
    for (const f of ['calls.vcf.gz', 'genes.gff3.gz', 'peaks.bed.gz']) {
      expect(indexCandidateNames(f)).toEqual([`${f}.tbi`, `${f}.csi`])
    }
  })

  it('takes .bgz as the same file under another name', () => {
    // every format guesser accepts `\.b?gz$`, so matching only `.gz` left a
    // whole spelling of bgzip output with no detection
    expect(indexCandidateNames('calls.vcf.bgz')).toEqual([
      'calls.vcf.bgz.tbi',
      'calls.vcf.bgz.csi',
    ])
  })

  it('offers nothing for a file type that carries no sibling index', () => {
    // so a caller knows not to go looking, rather than probing for a .tbi that
    // a BigWig was never going to have
    expect(indexCandidateNames('signal.bw')).toEqual([])
    expect(indexCandidateNames('contacts.hic')).toEqual([])
  })

  it('is case-insensitive about the data extension', () => {
    expect(indexCandidateNames('READS.BAM')).toEqual([
      'READS.BAM.bai',
      'READS.BAM.csi',
      'READS.bai',
    ])
  })
})

describe('sidecarCandidateNames', () => {
  it('keys the alternates off the suffix, not the data extension', () => {
    // an explicit adapter type picks the suffix, so the file it names may carry
    // any extension at all
    expect(sidecarCandidateNames('/d/reads.dat', '.bai')).toEqual([
      '/d/reads.dat.bai',
      '/d/reads.dat.csi',
      '/d/reads.bai',
    ])
    expect(sidecarCandidateNames('/d/aln.cram', '.crai')).toEqual([
      '/d/aln.cram.crai',
      '/d/aln.crai',
    ])
    expect(sidecarCandidateNames('/d/calls.vcf.gz', '.tbi')).toEqual([
      '/d/calls.vcf.gz.tbi',
      '/d/calls.vcf.gz.csi',
    ])
  })

  it('has one answer for a sidecar written only one way', () => {
    expect(sidecarCandidateNames('/d/ref.fa', '.fai')).toEqual([
      '/d/ref.fa.fai',
    ])
    expect(sidecarCandidateNames('/d/ref.fa.gz', '.gzi')).toEqual([
      '/d/ref.fa.gz.gzi',
    ])
  })

  it('never offers an extensionless data file as its own index', () => {
    // `replace` hands back the subject unchanged when the pattern misses
    expect(sidecarCandidateNames('/d/reads', '.bai')).toEqual([
      '/d/reads.bai',
      '/d/reads.csi',
    ])
  })

  it('reads the extension, not a directory that carries a dot', () => {
    expect(sidecarCandidateNames('/d.v2/reads', '.bai')).toEqual([
      '/d.v2/reads.bai',
      '/d.v2/reads.csi',
    ])
  })
})

describe('resolveIndexType', () => {
  it('takes the spelling of the name it was handed', () => {
    expect(resolveIndexType('calls.vcf.gz.csi', 'TBI')).toBe('CSI')
    expect(resolveIndexType('calls.vcf.gz.CSI', 'TBI')).toBe('CSI')
    expect(resolveIndexType('reads.bam.bai', 'BAI')).toBe('BAI')
  })

  it('falls back when no index was named', () => {
    expect(resolveIndexType(undefined, 'TBI')).toBe('TBI')
  })
})

test('pairIndexFiles puts each index beside the data file it names', () => {
  const named = (...names: string[]) => names.map(name => ({ name }))
  const pairs = pairIndexFiles(
    named('reads.bai', 'calls.vcf.gz', 'reads.bam', 'calls.vcf.gz.tbi', 'a.bw'),
  )
  expect(pairs.map(p => [p.data.name, p.index?.name])).toEqual([
    ['calls.vcf.gz', 'calls.vcf.gz.tbi'],
    ['reads.bam', 'reads.bai'],
    ['a.bw', undefined],
  ])
})

describe('the index a format takes comes from its table entry', () => {
  it('offers a FASTA its .fai, bgzipped or not', () => {
    expect(indexCandidateNames('genome.fa')).toEqual(['genome.fa.fai'])
    expect(indexCandidateNames('genome.fa.gz')).toEqual(['genome.fa.gz.fai'])
  })

  it('offers nothing to a gzipped format that is read whole', () => {
    // `.b?gz` used to mean tabix, so these probed for a .tbi nothing writes
    for (const f of ['aln.paf.gz', 'reads.sam.gz', 'liftover.chain.gz']) {
      expect(indexCandidateNames(f)).toEqual([])
    }
  })

  it('takes a bgzipped file the table does not list for tabix', () => {
    for (const f of ['results.tsv.gz', 'g.walks.bgz']) {
      expect(indexCandidateNames(f)).toEqual([`${f}.tbi`, `${f}.csi`])
    }
  })
})

test('pairIndexFiles pairs a FASTA with its .fai and keeps the .gzi off the data files', () => {
  const pairs = pairIndexFiles(
    ['genome.fa', 'genome.fa.fai', 'g.fa.gz', 'g.fa.gz.fai', 'g.fa.gz.gzi'].map(
      name => ({ name }),
    ),
  )
  expect(pairs.map(p => [p.data.name, p.index?.name])).toEqual([
    ['genome.fa', 'genome.fa.fai'],
    ['g.fa.gz', 'g.fa.gz.fai'],
  ])
})

test('pairIndexFiles hands back an index with no data file as an entry of its own', () => {
  const pairs = pairIndexFiles([{ name: 'a.bw' }, { name: 'reads.bai' }])
  expect(pairs.map(p => [p.data.name, p.index?.name])).toEqual([
    ['a.bw', undefined],
    ['reads.bai', undefined],
  ])
})

test('a presigned index with no data file is an orphan, not a data file', () => {
  const { pairs, orphanIndexes } = pairSelection(
    ['https://x/s.bam?sig=1', 'https://x/t.bam.bai?sig=2'],
    f => f,
  )
  expect(pairs.map(p => p.data)).toEqual(['https://x/s.bam?sig=1'])
  expect(orphanIndexes).toEqual(['https://x/t.bam.bai?sig=2'])
})

test('files only a query tells apart leave their indexes as orphans', () => {
  const { pairs, orphanIndexes } = pairSelection(
    [
      'https://x/get.bam?id=1',
      'https://x/get.bam?id=2',
      'https://x/get.bam.bai?id=2',
      'https://x/get.bam.bai?id=1',
    ],
    f => f,
  )
  expect(pairs.map(p => p.index)).toEqual([undefined, undefined])
  expect(orphanIndexes).toHaveLength(2)
})

test('same-named files from two folders pair with none of their indexes', () => {
  const files = ['s.bam', 's.bam.bai', 's.bam', 's.bam.bai', 't.bam'].map(
    (name, folder) => ({ name, folder }),
  )
  expect(
    pairIndexFiles(files).map(p => [p.data.folder, p.index?.folder]),
  ).toEqual([
    [0, undefined],
    [2, undefined],
    [4, undefined],
    [1, undefined],
    [3, undefined],
  ])
})

test('a presigned file pairs with its index, each under its own signature', () => {
  const { pairs, orphanIndexes } = pairSelection(
    ['https://x/s.bam?sig=1', 'https://x/s.bam.bai?sig=2'],
    f => f,
  )
  expect(pairs).toEqual([
    { data: 'https://x/s.bam?sig=1', index: 'https://x/s.bam.bai?sig=2' },
  ])
  expect(orphanIndexes).toEqual([])
})

test('an index pairs only with a data file whose format takes its suffix', () => {
  const pairs = pairIndexFiles(
    ['h.bigwig', 'h.bigwig.bai', 's.bam', 's.bam.tbi', 's.bam.csi'].map(
      name => ({ name }),
    ),
  )
  expect(pairs.map(p => [p.data.name, p.index?.name])).toEqual([
    ['h.bigwig', undefined],
    ['s.bam', 's.bam.csi'],
    ['h.bigwig.bai', undefined],
    ['s.bam.tbi', undefined],
  ])
})

test('a tabix index beside a bgzipped format that reads none travels with it', () => {
  const { pairs, orphanIndexes } = pairSelection(
    ['a.bedpe.gz', 'a.bedpe.gz.tbi', 'p.paf.gz', 'p.paf.gz.csi'],
    f => f,
  )
  expect(pairs.map(p => [p.data, p.index])).toEqual([
    ['a.bedpe.gz', undefined],
    ['p.paf.gz', undefined],
  ])
  expect(orphanIndexes).toEqual([])
})
