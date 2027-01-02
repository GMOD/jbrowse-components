import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { parseFeatureTable, parseRecords } from '@gmod/genbank'
import { codonTable, revcom } from '@jbrowse/core/util'
import { originTailId } from '@jbrowse/core/util/originCut'

import GenbankSequenceAdapter from '../GenbankSequenceAdapter/GenbankSequenceAdapter.ts'
import sequenceConfigSchema from '../GenbankSequenceAdapter/configSchema.ts'
import Gff3Adapter from '../Gff3Adapter/Gff3Adapter.ts'
import gff3ConfigSchema from '../Gff3Adapter/configSchema.ts'
import GenbankAdapter from './GenbankAdapter.ts'
import configSchema from './configSchema.ts'
import { adapters, fetch, fixture, protein, shape } from './genbank.fixture.ts'

import type { Feature } from '@jbrowse/core/util'

/** The `/translation` the file gives the CDS whose `qualifier` is `value`. */
function fileTranslation(file: string, qualifier: string, value: string) {
  const text = readFileSync(require.resolve(`../test_data/${file}`), 'utf8')
  const record = parseRecords(text)[0]!
  return parseFeatureTable(record.featureLines)
    .find(e => e.key === 'CDS' && e.qualifiers.get(qualifier)?.[0] === value)!
    .qualifiers.get('translation')![0]!
}

test('a file that is Latin-1 rather than UTF-8 loads', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'genbank-latin1-'))
  try {
    const localPath = path.join(dir, 'plasmid.gb')
    writeFileSync(
      localPath,
      [
        'LOCUS       pX  10 bp    DNA     circular',
        'FEATURES             Location/Qualifiers',
        '     misc_feature    1..9',
        '                     /note="cut at 37°C"',
        'ORIGIN',
        '        1 acgtacgtac',
        '//',
        '',
      ].join('\n'),
      'latin1',
    )
    const genbankLocation = {
      localPath,
      locationType: 'LocalPathLocation' as const,
    }
    const [feature] = await fetch(
      new GenbankAdapter(configSchema.create({ genbankLocation })),
      'pX',
      0,
      10,
    )
    expect(feature?.get('note')).toBe('cut at 37°C')
    expect(
      await new GenbankSequenceAdapter(
        sequenceConfigSchema.create({ genbankLocation }),
      ).getSequence({ refName: 'pX', start: 0, end: 10 }),
    ).toBe('ACGTACGTAC')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('a hand-written chromosome and plasmid', () => {
  const { features, sequence } = adapters('two_records.gbk')

  test('each record is a refName, by VERSION else by LOCUS name', async () => {
    expect(await features.getRefNames()).toEqual(['contig_1', 'pTEST.1'])
    expect(await sequence.getRefNames()).toEqual(['contig_1', 'pTEST.1'])
  })

  test('regions span each ORIGIN, the circular one marked', async () => {
    expect(await sequence.getRegions()).toEqual([
      { refName: 'contig_1', start: 0, end: 120 },
      { refName: 'pTEST.1', start: 0, end: 60, circular: true },
    ])
  })

  test('sequence slices are the ORIGIN bases, uppercased', async () => {
    expect(
      await sequence.getSequence({ refName: 'contig_1', start: 0, end: 12 }),
    ).toBe('GCTAAAGACAAT')
    expect(
      await sequence.getSequence({ refName: 'contig_1', start: 58, end: 62 }),
    ).toBe('CGCT')
    expect(
      await sequence.getSequence({ refName: 'pTEST.1', start: 55, end: 70 }),
    ).toBe('GAGGC')
  })

  test('the chromosome in the shapes the GFF3 adapter builds', async () => {
    const found = await fetch(features, 'contig_1', 0, 120)
    expect(found.map(shape)).toEqual([
      ['region', 0, 120, 1],
      [
        'misc_feature',
        0,
        9,
        1,
        [
          ['misc_feature', 0, 5, 1],
          ['misc_feature', 6, 9, 1],
        ],
      ],
      [
        'gene',
        9,
        90,
        1,
        [
          [
            'mRNA',
            9,
            90,
            1,
            [
              ['exon', 9, 30, 1],
              ['exon', 49, 90, 1],
              ['CDS', 14, 30, 1, 0],
              ['CDS', 49, 80, 1, 2],
            ],
          ],
        ],
      ],
      ['misc_binding', 39, 41, 1],
      ['misc_feature', 94, 95, 1],
      ['gene', 99, 118, -1, [['CDS', 99, 118, -1, 1]]],
    ])
  })

  test('a CDS inside its gene’s mRNA hangs under the mRNA, phased per span', async () => {
    const [, , gene] = await fetch(features, 'contig_1', 0, 120)
    const mrna = gene!.get('subfeatures')![0]!
    const cds = mrna.get('subfeatures')!.filter(f => f.get('type') === 'CDS')
    expect(
      cds.map(f => [f.get('start'), f.get('end'), f.get('phase')]),
    ).toEqual([
      [14, 30, 0],
      [49, 80, 2],
    ])
  })

  test('qualifiers read back as written', async () => {
    const [region, , gene, , quoted, pseudo] = await fetch(
      features,
      'contig_1',
      0,
      120,
    )
    expect(region!.get('gbkey')).toBe('Src')
    expect(region!.get('is_circular')).toBeUndefined()
    expect(region!.get('organism')).toBe('Testus testus')
    expect(gene!.get('name')).toBe('abcA')
    const cds = gene!.get('subfeatures')![0]!.get('subfeatures')![2]!
    expect(cds.get('product')).toBe('ABC transporter, putative; 2=3 & 50%')
    expect(cds.get('note')).toBe(
      'a note long enough that the writer wrapped it onto a second line',
    )
    expect(cds.get('translation')).toBe('MKVLAAGILVPRSW')
    expect(cds.get('codon_start')).toBe('1')
    expect(pseudo!.get('subfeatures')![0]!.get('pseudo')).toBe('true')
    expect(quoted!.get('note')).toBe('He said "hi"')
  })

  test('a CDS wrapping the plasmid origin is cut there', async () => {
    const [tail] = (await fetch(features, 'pTEST.1', 0, 5)).filter(
      f => f.get('type') === 'CDS',
    )
    const [head] = (await fetch(features, 'pTEST.1', 50, 55)).filter(
      f => f.get('type') === 'CDS',
    )
    expect([head!.get('start'), head!.get('end')]).toEqual([49, 60])
    expect([tail!.get('start'), tail!.get('end')]).toEqual([0, 10])
    expect(tail!.id()).toBe(originTailId(head!.id()))
    const [whole] = (await fetch(features, 'pTEST.1', 0, 5, true)).filter(
      f => f.get('type') === 'CDS',
    )
    expect([whole!.get('start'), whole!.get('end')]).toEqual([49, 70])
  })

  test('the plasmid’s source is a circular region', async () => {
    const [region] = await fetch(features, 'pTEST.1', 0, 60)
    expect(region!.get('type')).toBe('region')
    expect(region!.get('is_circular')).toBe('true')
  })

  test('a join of complements and a wrapping complement', async () => {
    const found = await fetch(features, 'pTEST.1', 0, 60, true)
    expect(
      found
        .filter(f => f.get('type') !== 'CDS')
        .slice(1)
        .map(shape),
    ).toEqual([
      [
        'misc_feature',
        19,
        35,
        -1,
        [
          ['misc_feature', 29, 35, -1],
          ['misc_feature', 19, 25, -1],
        ],
      ],
      ['rep_origin', 54, 63, -1],
    ])
  })
})

describe('human mitochondrion NC_012920.1', () => {
  const { features, sequence } = adapters('human_mito_NC_012920.1.gb')
  const refName = 'NC_012920.1'
  const length = 16569

  test('one circular sequence', async () => {
    expect(await features.getRefNames()).toEqual([refName])
    expect(await sequence.getRegions()).toEqual([
      { refName, start: 0, end: length, circular: true },
    ])
    expect(await sequence.getSequence({ refName, start: 0, end: 10 })).toBe(
      'GATCACAGGT',
    )
  })

  test('the D-loop is cut into two pieces at the origin', async () => {
    const dloops = async (start: number, end: number, whole?: boolean) =>
      (await fetch(features, refName, start, end, whole))
        .filter(f => f.get('type') === 'D-loop')
        .map(f => [f.get('start'), f.get('end'), f.get('strand')])
    expect(await dloops(0, 100)).toEqual([[0, 576, -1]])
    expect(await dloops(16100, 16200)).toEqual([[16023, 16569, -1]])
    expect(await dloops(0, length)).toEqual([
      [0, 576, -1],
      [16023, 16569, -1],
    ])
    expect(await dloops(0, 100, true)).toEqual([[16023, 17145, -1]])
  })

  test.each([
    ['ND1', 3306, 4262],
    ['ND6', 14148, 14673],
  ])(
    '%s translates under transl_table 2 to its /translation',
    async (name, start, end) => {
      const gene = (await fetch(features, refName, start, end)).find(
        f => f.get('type') === 'gene' && f.get('name') === name,
      )!
      expect(gene.get('subfeatures')![0]!.get('transl_table')).toBe('2')
      expect(await protein(sequence, refName, gene, length)).toBe(
        fileTranslation('human_mito_NC_012920.1.gb', 'gene', name),
      )
    },
  )
})

describe('edge cases on a circle and two same-named exports', () => {
  const { features, sequence } = adapters('edge_cases.gbk')

  test('a repeated record name takes a suffix, the same in both adapters', async () => {
    const names = ['x.1', 'Exported', 'Exported_2']
    expect(await features.getRefNames()).toEqual(names)
    expect(await sequence.getRefNames()).toEqual(names)
    expect((await sequence.getRegions()).map(r => r.end)).toEqual([
      1000, 50, 40,
    ])
    const [second] = await fetch(features, 'Exported_2', 0, 40)
    expect(second?.get('name')).toBe('second')
  })

  test('a blank line inside FEATURES drops no later feature', async () => {
    const found = await fetch(features, 'x.1', 0, 1000)
    expect(found.find(f => f.get('locus_tag') === 'X_minus')).toBeDefined()
  })

  test('spans wrap the origin only for a join that crosses it', async () => {
    const found = await fetch(features, 'x.1', 0, 1000, true)
    const byNote = (note: string) =>
      shape(found.find(f => f.get('note') === note)!)
    expect(byNote('ordered').slice(0, 3)).toEqual(['misc_feature', 804, 860])
    expect(byNote('trans-spliced').slice(0, 3)).toEqual(['misc_RNA', 299, 720])
    expect(byNote('descending, no trans_splicing').slice(0, 3)).toEqual([
      'misc_feature',
      299,
      720,
    ])
    expect(byNote('abutting')).toEqual(['misc_feature', 9, 30, 1])
    const [abutting] = await fetch(features, 'Exported', 0, 50)
    expect(shape(abutting!)).toEqual(['misc_feature', 0, 20, 1])
  })
  test('a gene with /locus_tag and /gene holds children naming only /gene', async () => {
    const gene = (await fetch(features, 'x.1', 300, 700)).find(
      f => f.get('locus_tag') === 'X_iso',
    )
    expect(
      gene?.get('subfeatures')?.map(f => [f.get('type'), f.get('product')]),
    ).toEqual(
      expect.arrayContaining([
        ['mRNA', 'short isoform'],
        ['mRNA', 'long isoform'],
      ]),
    )
  })

  test('a child past the origin hangs under its origin-wrapping gene', async () => {
    const wrapGene = (fs: Feature[]) =>
      fs.find(f => f.get('locus_tag') === 'X_wrap' && f.get('type') === 'gene')
    const whole = wrapGene(await fetch(features, 'x.1', 0, 100, true))
    expect(shape(whole!)).toEqual([
      'gene',
      900,
      1200,
      1,
      [['CDS', 1009, 1200, 1, 0]],
    ])
    const tail = wrapGene(await fetch(features, 'x.1', 0, 100))
    expect(shape(tail!)).toEqual(['gene', 0, 200, 1, [['CDS', 9, 200, 1, 0]]])
  })

  test('each isoform’s CDS hangs under the mRNA whose exons it fits', async () => {
    const gene = (await fetch(features, 'x.1', 300, 700)).find(
      f => f.get('locus_tag') === 'X_iso',
    )
    expect(gene?.get('subfeatures')?.map(shape)).toEqual([
      [
        'mRNA',
        299,
        700,
        1,
        [
          ['exon', 299, 400, 1],
          ['exon', 599, 700, 1],
          ['CDS', 349, 400, 1, 0],
          ['CDS', 599, 650, 1, 0],
        ],
      ],
      [
        'mRNA',
        299,
        700,
        1,
        [
          ['exon', 299, 400, 1],
          ['exon', 449, 500, 1],
          ['exon', 599, 700, 1],
          ['CDS', 349, 400, 1, 0],
          ['CDS', 449, 500, 1, 0],
          ['CDS', 599, 650, 1, 0],
        ],
      ],
    ])
  })

  test('a two-span minus-strand CDS with codon_start 3 is phased per span', async () => {
    const gene = (await fetch(features, 'x.1', 720, 800)).find(
      f => f.get('locus_tag') === 'X_minus',
    )!
    expect(shape(gene)).toEqual([
      'gene',
      719,
      800,
      -1,
      [
        ['CDS', 759, 800, -1, 2],
        ['CDS', 719, 740, -1, 0],
      ],
    ])
    const seq = (await sequence.getSequence({
      refName: 'x.1',
      start: 0,
      end: 1000,
    }))!
    const coding =
      `${revcom(seq.slice(759, 800))}${revcom(seq.slice(719, 740))}`
        .slice(2)
        .match(/.../g)!
        .map(codon => codonTable[codon])
        .join('')
    expect(await protein(sequence, 'x.1', gene, 1000)).toBe(
      `&${coding.replace(/\*$/, '')}`,
    )
  })

  test('spans naming the record’s own accession are kept', async () => {
    const found = await fetch(features, 'x.1', 800, 850)
    expect(shape(found.find(f => f.get('note') === 'own accession')!)).toEqual([
      'misc_feature',
      809,
      840,
      1,
      [
        ['misc_feature', 809, 820, 1],
        ['misc_feature', 829, 840, 1],
      ],
    ])
  })
})

describe('feature ids', () => {
  const ids = (fs: Feature[]): string[] =>
    fs.flatMap(f => [f.id(), ...ids(f.get('subfeatures') ?? [])])

  async function allIds(file: string) {
    const { features } = adapters(file)
    const refNames = await features.getRefNames()
    const perRecord = await Promise.all(
      refNames.map(async refName =>
        ids(await fetch(features, refName, 0, 1e6)),
      ),
    )
    return perRecord.flat()
  }

  test.each(['id_collision.gbk', 'two_records.gbk', 'edge_cases.gbk'])(
    'are unique across the records of %s and the same from a fresh adapter',
    async file => {
      const first = await allIds(file)
      expect(new Set(first).size).toBe(first.length)
      expect(await allIds(file)).toEqual(first)
    },
  )
})

describe('a record with no ORIGIN sequence', () => {
  const { features, sequence } = adapters('contig_only.gb')

  test('still gives its features', async () => {
    expect(await features.getRefNames()).toEqual(['NZ_CP000001.1'])
  })

  test('fails the sequence, naming the record and the format to download', async () => {
    expect(await sequence.getRegions()).toEqual([
      { refName: 'NZ_CP000001.1', start: 0, end: 1000, circular: true },
    ])
    await expect(
      sequence.getSequence({ refName: 'NZ_CP000001.1', start: 0, end: 10 }),
    ).rejects.toThrow(/NZ_CP000001\.1.*no ORIGIN sequence.*rettype=gbwithparts/)
  })

  test('fails only its own sequence in a file with other records', async () => {
    const text = ['contig_only.gb', 'two_records.gbk']
      .map(name =>
        readFileSync(require.resolve(`../test_data/${name}`), 'utf8'),
      )
      .join('')
    const dir = mkdtempSync(path.join(tmpdir(), 'genbank-contig-'))
    const file = path.join(dir, 'mixed.gbk')
    writeFileSync(file, text)
    const mixed = new GenbankSequenceAdapter(
      sequenceConfigSchema.create({ genbankLocation: { localPath: file } }),
    )
    try {
      expect(await mixed.getRegions()).toEqual([
        { refName: 'NZ_CP000001.1', start: 0, end: 1000, circular: true },
        { refName: 'contig_1', start: 0, end: 120 },
        { refName: 'pTEST.1', start: 0, end: 60, circular: true },
      ])
      expect(
        await mixed.getSequence({ refName: 'contig_1', start: 0, end: 12 }),
      ).toBe('GCTAAAGACAAT')
      await expect(
        mixed.getSequence({ refName: 'NZ_CP000001.1', start: 0, end: 10 }),
      ).rejects.toThrow(/NZ_CP000001\.1.*no ORIGIN sequence/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('phage phiX174 NC_001422.1', () => {
  const { features, sequence } = adapters('phiX174_NC_001422.1.gb')
  const refName = 'NC_001422.1'
  const length = 5386

  test('gene A, which wraps the origin, translates whole', async () => {
    const gene = (await fetch(features, refName, 0, 10, true)).find(
      f => f.get('locus_tag') === 'phiX174p01' && f.get('type') === 'gene',
    )!
    expect([gene.get('start'), gene.get('end')]).toEqual([3980, 5522])
    expect(await protein(sequence, refName, gene, length)).toBe(
      fileTranslation('phiX174_NC_001422.1.gb', 'locus_tag', 'phiX174p01'),
    )
  })

  test('a CDS under an mRNA of its gene nests gene, mRNA, CDS', async () => {
    const gene = (await fetch(features, refName, 400, 410)).find(
      f => f.get('locus_tag') === 'phiX174p07',
    )!
    expect(shape(gene)).toEqual([
      'gene',
      357,
      991,
      1,
      [
        [
          'mRNA',
          357,
          991,
          1,
          [
            ['exon', 357, 991, 1],
            ['CDS', 389, 848, 1, 0],
          ],
        ],
      ],
    ])
  })
})

describe('hepatitis B NC_003977.2, whose pregenomic RNA is longer than its genome', () => {
  const { features, sequence } = adapters('hbv_NC_003977.2.gb')
  const refName = 'NC_003977.2'
  const length = 3182
  const pgRNA = (found: Feature[]) =>
    found
      .filter(f => f.get('product') === 'pgRNA')
      .map(f => [f.get('start'), f.get('end')])

  test('the pregenomic RNA is one feature, cut at the origin into two that overlap', async () => {
    expect(pgRNA(await fetch(features, refName, 0, length, true))).toEqual([
      [1819, 5114],
    ])
    expect(pgRNA(await fetch(features, refName, 0, length))).toEqual([
      [0, 1932],
      [1819, 3182],
    ])
  })

  test('the polymerase, which crosses the origin, translates whole', async () => {
    const gene = (await fetch(features, refName, 0, 10, true)).find(
      f => f.get('type') === 'gene' && f.get('name') === 'P',
    )!
    expect([gene.get('start'), gene.get('end')]).toEqual([2308, 4807])
    expect(await protein(sequence, refName, gene, length)).toBe(
      fileTranslation('hbv_NC_003977.2.gb', 'gene', 'P'),
    )
  })
})

describe('Prokka on a SPAdes contig, its name run into the LOCUS length', () => {
  const { features, sequence } = adapters('prokka_spades_contig.gbk')
  const refName = 'NODE_3_length_3306_cov_210.987654'

  test('the refName is the contig name, the same in both adapters', async () => {
    expect(await features.getRefNames()).toEqual([refName])
    expect(await sequence.getRegions()).toEqual([
      { refName, start: 0, end: 3306 },
    ])
  })

  test('with no ORIGIN, the source span says which digits are the length', () => {
    const text = readFileSync(
      require.resolve('../test_data/prokka_spades_contig.gbk'),
      'utf8',
    )
    const [record] = parseRecords(text.replace(/^ORIGIN[\s\S]*(?=^\/\/)/m, ''))
    expect([record?.refName, record?.length]).toEqual([refName, 3306])
  })

  test('its CDS are found under that name', async () => {
    const found = await fetch(features, refName, 970, 1351)
    expect(found.map(f => f.get('gene'))).toContain('lsoB')
  })
})

// RSV reads M2-1 and M2-2 off one mRNA in overlapping frames. NCBI's GFF3 of the
// record parents both on the mRNA, as the GenBank path does.
describe('RSV, whose M2 mRNA is read as two proteins', () => {
  const refName = 'NC_001781.1'
  const { features, sequence } = adapters('rsv_NC_001781.1.gb')
  const gff3 = new Gff3Adapter(
    gff3ConfigSchema.create({ gffLocation: fixture('rsv_NC_001781.1.gff3') }),
  )

  test.each([
    ['GenBank', features],
    ['GFF3', gff3],
  ])('the %s adapter gives each protein its own CDS', async (_, adapter) => {
    const [m2] = (await fetch(adapter, refName, 7700, 7701)).filter(
      f => f.get('type') === 'gene',
    )
    const [mrna, ...proteins] = m2!.get('subfeatures')!
    expect(shape(mrna!)).toEqual([
      'mRNA',
      7608,
      8568,
      1,
      [['exon', 7608, 8568, 1]],
    ])
    expect(proteins.map(p => shape(p).slice(0, 3))).toEqual([
      ['CDS', 7617, 8205],
      ['CDS', 8170, 8443],
    ])
    expect(
      await Promise.all(
        proteins.map(p => protein(sequence, refName, p, 15225)),
      ),
    ).toEqual(
      ['NP_056864.1', 'NP_056865.3'].map(id =>
        fileTranslation('rsv_NC_001781.1.gb', 'protein_id', id),
      ),
    )
  })

  test('the GenBank rows are named for their proteins, and the L gene’s one CDS for its gene', async () => {
    const found = await fetch(features, refName, 0, 15225)
    const parts = (name: string) =>
      found
        .find(f => f.get('type') === 'gene' && f.get('name') === name)!
        .get('subfeatures')!
    expect(parts('M2').map(f => f.get('name'))).toEqual([
      'M2',
      'M2-1 protein',
      'M2-2 protein',
    ])
    const [mrna] = parts('L')
    expect(
      mrna!
        .get('subfeatures')!
        .filter(f => f.get('type') === 'CDS')
        .map(f => f.get('name')),
    ).toEqual(['L'])
  })
})
