import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { codonTable, revcom } from '@jbrowse/core/util'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { codingBounds } from '@jbrowse/core/util/transcriptGeometry'
import { translateTranscript } from '@jbrowse/core/util/translateTranscript'

import { stringifyBED } from '../../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/bed.ts'
import { stringifyGBK } from '../../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/genbank.ts'
import { stringifyGFF3 } from '../../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/gff3.ts'
import { sourceRecords } from '../../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/util.ts'
import Gff3Adapter from '../Gff3Adapter/Gff3Adapter.ts'
import gff3ConfigSchema from '../Gff3Adapter/configSchema.ts'
import GenbankAdapter from './GenbankAdapter.ts'
import configSchema from './configSchema.ts'
import { fetch, shape } from './genbank.fixture.ts'

import type { AbstractSessionModel, Feature } from '@jbrowse/core/util'

jest.mock('../../../../packages/core/src/util/fetchSeq.ts', () => ({
  fetchSeq: jest.fn(async ({ start, end }: { start: number; end: number }) =>
    'A'.repeat(end - start),
  ),
}))

const session = {
  assemblyManager: { get: () => undefined },
} as unknown as AbstractSessionModel

// the Prokka contig with the source qualifiers a plasmid record from NCBI adds
function prokkaPlasmid(dir: string) {
  const text = fs
    .readFileSync(
      require.resolve('../test_data/prokka_spades_contig.gbk'),
      'utf8',
    )
    .replace(
      '/strain="strain"',
      ['/strain="strain"', '/db_xref="taxon:1639"', '/plasmid="pSPD1"'].join(
        `\n${' '.repeat(21)}`,
      ),
    )
  const file = path.join(dir, 'prokka_plasmid.gbk')
  fs.writeFileSync(file, text)
  return new GenbankAdapter(
    configSchema.create({ genbankLocation: { localPath: file } }),
  )
}

test("a GenBank record saved as GenBank keeps its source feature's qualifiers", async () => {
  const refName = 'NODE_3_length_3306_cov_210.987654'
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genbank-export-'))
  const fetched = await fetch(prokkaPlasmid(dir), refName, 0, 3306)
    .then(features => features.map(f => new SimpleFeature(f.toJSON())))
    .finally(() => {
      fs.rmSync(dir, { recursive: true, force: true })
    })
  const exported = await stringifyGBK({
    features: fetched.filter(f => f.get('gbkey') !== 'Src'),
    sourceRecords: sourceRecords(fetched),
    circularLengths: new Map<string, number>(),
    regions: [],
    assemblyName: 'spades',
    session,
  })
  const lines = exported.split('\n')
  expect(
    lines.slice(
      lines.findIndex(line => line.startsWith('SOURCE')),
      lines.findIndex(line => line.startsWith('     CDS')),
    ),
  ).toEqual([
    'SOURCE      Genus species',
    '  ORGANISM  Genus species',
    '            .',
    'FEATURES             Location/Qualifiers',
    '     source          1..2357',
    '                     /organism="Genus species"',
    '                     /mol_type="genomic DNA"',
    '                     /strain="strain"',
    '                     /db_xref="taxon:1639"',
    '                     /plasmid="pSPD1"',
  ])
  expect(exported).not.toContain('/chromosome=')
  expect(exported).not.toContain('misc_feature')
})

function sourceBlock(exported: string) {
  const lines = exported.split('\n')
  return lines.slice(
    lines.findIndex(line => line.startsWith('     source')),
    lines.findIndex(line => line.startsWith('     gene')),
  )
}

const gene = new SimpleFeature({
  uniqueId: 'gene',
  refName: 'NC_000913.3',
  start: 100,
  end: 400,
  type: 'gene',
  dbxref: 'GeneID:944742',
})

test("an NCBI GFF3 region saved as GenBank's source takes INSDC's qualifier names", async () => {
  const region = new SimpleFeature({
    uniqueId: 'region',
    refName: 'NC_000913.3',
    start: 0,
    end: 4641652,
    type: 'region',
    dbxref: 'taxon:511145',
    is_circular: 'true',
    gbkey: 'Src',
    genome: 'chromosome',
    mol_type: 'genomic DNA',
    strain: 'K-12',
    substr: 'MG1655',
  })
  const exported = await stringifyGBK({
    features: [gene],
    sourceRecords: sourceRecords([region, gene]),
    circularLengths: new Map<string, number>(),
    regions: [],
    assemblyName: 'ecoli',
    session,
  })
  expect(sourceBlock(exported).slice(1)).toEqual([
    '                     /organism="ecoli"',
    '                     /db_xref="taxon:511145"',
    '                     /mol_type="genomic DNA"',
    '                     /strain="K-12"',
    '                     /sub_strain="MG1655"',
  ])
  expect(exported).toContain('/db_xref="GeneID:944742"')
})

async function exportedSource(attributes: Record<string, string>) {
  const region = new SimpleFeature({
    uniqueId: 'region',
    refName: 'NC_000913.3',
    start: 0,
    end: 5000,
    type: 'region',
    gbkey: 'Src',
    mol_type: 'genomic DNA',
    ...attributes,
  })
  const exported = await stringifyGBK({
    features: [gene],
    sourceRecords: sourceRecords([region, gene]),
    circularLengths: new Map<string, number>(),
    regions: [],
    assemblyName: 'ecoli',
    session,
  })
  return sourceBlock(exported).slice(1)
}

test("NCBI GFF3's hyphenated source attributes take INSDC's qualifier names", async () => {
  expect(
    await exportedSource({
      'collection-date': 'Dec-2019',
      'nat-host': 'Homo sapiens',
      'isolation-source': 'bronchoalveolar lavage fluid',
      'lat-lon': '30.6 N 114.3 E',
      'plasmid-name': 'pO157',
      'culture-collection': 'ATCC:700927',
      'metagenome-source': 'marine metagenome',
    }),
  ).toEqual([
    '                     /organism="ecoli"',
    '                     /mol_type="genomic DNA"',
    '                     /collection_date="Dec-2019"',
    '                     /host="Homo sapiens"',
    '                     /isolation_source="bronchoalveolar lavage fluid"',
    '                     /lat_lon="30.6 N 114.3 E"',
    '                     /plasmid="pO157"',
    '                     /culture_collection="ATCC:700927"',
    '                     /metagenome_source="marine metagenome"',
  ])
})

test.each([
  ['mitochondrion', ['                     /organelle="mitochondrion"']],
  ['chloroplast', ['                     /organelle="plastid:chloroplast"']],
  [
    'kinetoplast',
    ['                     /organelle="mitochondrion:kinetoplast"'],
  ],
  ['genomic', []],
  ['chromosome', []],
  ['plasmid', []],
])(
  "NCBI GFF3's genome=%s is written as INSDC's /organelle only for an organelle",
  async (genome, organelle) => {
    expect(await exportedSource({ genome })).toEqual([
      '                     /organism="ecoli"',
      ...organelle,
      '                     /mol_type="genomic DNA"',
    ])
  },
)

test('a source with its own /organelle keeps it over the genome attribute', async () => {
  expect(
    await exportedSource({ genome: 'mitochondrion', organelle: 'plastid' }),
  ).toEqual([
    '                     /organism="ecoli"',
    '                     /mol_type="genomic DNA"',
    '                     /organelle="plastid"',
  ])
})

async function exportedNcbiRegion(
  refName: string,
  attributes: Record<string, string>,
) {
  const region = new SimpleFeature({
    uniqueId: 'region',
    refName,
    start: 0,
    end: 5000,
    type: 'region',
    gbkey: 'Src',
    genome: 'genomic',
    ...attributes,
  })
  const exported = await stringifyGBK({
    features: [
      new SimpleFeature({
        uniqueId: 'gene',
        refName,
        start: 100,
        end: 400,
        type: 'gene',
      }),
    ],
    sourceRecords: sourceRecords([region]),
    circularLengths: new Map<string, number>(),
    regions: [],
    assemblyName: 'virus',
    session,
  })
  const lines = exported.split('\n')
  return lines.slice(
    lines.findIndex(line => line.startsWith('SOURCE')),
    lines.findIndex(line => line.startsWith('     gene')),
  )
}

test("NC_045512.2's region writes gb-acronym on SOURCE as NCBI's flatfile does, country as /geo_loc_name and old-name, which INSDC has no qualifier for, as a /note", async () => {
  expect(
    await exportedNcbiRegion('NC_045512.2', {
      dbxref: 'taxon:2697049',
      'collection-date': 'Dec-2019',
      country: 'China',
      'gb-acronym': 'SARS-CoV-2',
      isolate: 'Wuhan-Hu-1',
      mol_type: 'genomic RNA',
      'nat-host': 'Homo sapiens',
      'old-name': 'Wuhan seafood market pneumonia virus',
    }),
  ).toEqual([
    'SOURCE      virus (SARS-CoV-2)',
    '  ORGANISM  virus',
    '            .',
    'FEATURES             Location/Qualifiers',
    '     source          1..300',
    '                     /organism="virus"',
    '                     /db_xref="taxon:2697049"',
    '                     /collection_date="Dec-2019"',
    '                     /geo_loc_name="China"',
    '                     /isolate="Wuhan-Hu-1"',
    '                     /mol_type="genomic RNA"',
    '                     /host="Homo sapiens"',
    '                     /note="old-name: Wuhan seafood market pneumonia virus"',
  ])
})

test("NC_001802.1's region writes gb-synonym on SOURCE as NCBI's flatfile does, and its own note as is", async () => {
  expect(
    await exportedNcbiRegion('NC_001802.1', {
      dbxref: 'taxon:11676',
      'gb-synonym': 'HIV-1',
      mol_type: 'genomic RNA',
      note: 'strain for reference annotation',
    }),
  ).toEqual([
    'SOURCE      virus (HIV-1)',
    '  ORGANISM  virus',
    '            .',
    'FEATURES             Location/Qualifiers',
    '     source          1..300',
    '                     /organism="virus"',
    '                     /db_xref="taxon:11676"',
    '                     /mol_type="genomic RNA"',
    '                     /note="strain for reference annotation"',
  ])
})

test('a source attribute with no INSDC source qualifier is carried as a /note, and a retired one records still carry is kept', async () => {
  expect(
    await exportedSource({
      'gb-anamorph': 'Aspergillus nidulans',
      breed: 'Holstein',
      'tissue-lib': 'tissue library 772',
    }),
  ).toEqual([
    '                     /organism="ecoli"',
    '                     /mol_type="genomic DNA"',
    '                     /note="gb-anamorph: Aspergillus nidulans"',
    '                     /note="breed: Holstein"',
    '                     /tissue_lib="tissue library 772"',
  ])
})

test('a record with two source features takes the widest as its own', async () => {
  const source = (uniqueId: string, end: number, organism: string) =>
    new SimpleFeature({
      uniqueId,
      refName: 'NC_000913.3',
      start: 0,
      end,
      type: 'region',
      gbkey: 'Src',
      organism,
    })
  const exported = await stringifyGBK({
    features: [gene],
    sourceRecords: sourceRecords([
      source('insert', 300, 'Homo sapiens'),
      source('whole', 5000, 'synthetic construct'),
      source('tail', 50, 'Escherichia coli'),
    ]),
    circularLengths: new Map<string, number>(),
    regions: [],
    assemblyName: 'ecoli',
    session,
  })
  expect(exported).toContain('  ORGANISM  synthetic construct')
})

describe('GenBank export line width', () => {
  const refName = 'contig1'
  const translation = 'MKTAYIAKQRQISFVKSHFSRQ'.repeat(12)
  const note = Array.from(
    { length: 30 },
    (_, i) => `word${i} of a free text note`,
  ).join(' ')
  const exons = Array.from({ length: 14 }, (_, i) => ({
    uniqueId: `exon${i}`,
    refName,
    start: 1000 + i * 200,
    end: 1000 + i * 200 + 100,
    type: 'exon',
    strand: -1,
  }))
  const features = [
    new SimpleFeature({
      uniqueId: 'noted',
      refName,
      start: 0,
      end: 900,
      type: 'gene',
      note,
    }),
    new SimpleFeature({
      uniqueId: 'coding',
      refName,
      start: 100,
      end: 900,
      type: 'CDS',
      translation,
    }),
    new SimpleFeature({
      uniqueId: 'spliced',
      refName,
      start: 1000,
      end: 3700,
      type: 'mRNA',
      strand: -1,
      subfeatures: exons,
    }),
  ]

  function exportedRecord() {
    return stringifyGBK({
      features,
      sourceRecords: sourceRecords(features),
      circularLengths: new Map<string, number>(),
      regions: [],
      assemblyName: 'test',
      session,
    })
  }

  it('keeps every line within 79 columns', async () => {
    const exported = await exportedRecord()
    expect(exported.split('\n').filter(line => line.length > 79)).toEqual([])
  })

  it('leaves a word longer than a line whole, since a reader would rejoin its halves with a space', async () => {
    const url = `https://example.org/${'a'.repeat(90)}`
    const text = `see ${url} for "the" record`
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genbank-long-word-'))
    const file = path.join(dir, 'word.gbk')
    fs.writeFileSync(
      file,
      await stringifyGBK({
        features: [
          new SimpleFeature({
            uniqueId: 'linked',
            refName,
            start: 0,
            end: 900,
            type: 'gene',
            note: text,
          }),
        ],
        sourceRecords: new Map(),
        circularLengths: new Map<string, number>(),
        regions: [],
        assemblyName: 'test',
        session,
      }),
    )
    const read = await fetch(
      new GenbankAdapter(
        configSchema.create({ genbankLocation: { localPath: file } }),
      ),
      refName,
      0,
      5000,
    ).finally(() => {
      fs.rmSync(dir, { recursive: true, force: true })
    })
    expect(read.find(f => f.get('type') === 'gene')?.get('note')).toBe(text)
  })

  it('reads a wrapped translation, note and location back whole through GenbankAdapter', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genbank-wrap-'))
    const file = path.join(dir, 'wrapped.gbk')
    fs.writeFileSync(file, await exportedRecord())
    const read = await fetch(
      new GenbankAdapter(
        configSchema.create({ genbankLocation: { localPath: file } }),
      ),
      refName,
      0,
      5000,
    ).finally(() => {
      fs.rmSync(dir, { recursive: true, force: true })
    })
    const byType = new Map(read.map(f => [f.get('type'), f]))
    expect(byType.get('gene')?.get('note')).toBe(note)
    expect(byType.get('CDS')?.get('translation')).toBe(translation)
    expect(
      byType
        .get('mRNA')
        ?.get('subfeatures')
        ?.map(f => ({
          start: f.get('start'),
          end: f.get('end'),
          strand: f.get('strand'),
        }))
        .toSorted((a, b) => a.start - b.start),
    ).toEqual(exons.map(e => ({ start: e.start, end: e.end, strand: -1 })))
  })

  it('ends every location line but the last after a comma, since GenbankAdapter rejoins them with nothing and would hide a break inside a span', async () => {
    const lines = (await exportedRecord()).split('\n')
    const start = lines.findIndex(line => line.startsWith('     mRNA'))
    const location = lines.slice(
      start,
      lines.findIndex((line, i) => i > start && !/^ {21}[^ /]/.test(line)),
    )
    expect(location.length).toBeGreaterThan(1)
    expect(location.slice(0, -1).filter(line => !line.endsWith(','))).toEqual(
      [],
    )
  })

  async function exportedNote(text: string) {
    const exported = await stringifyGBK({
      features: [
        new SimpleFeature({
          uniqueId: 'noted',
          refName,
          start: 0,
          end: 900,
          type: 'gene',
          note: text,
        }),
      ],
      sourceRecords: new Map(),
      circularLengths: new Map<string, number>(),
      regions: [],
      assemblyName: 'test',
      session,
    })
    const lines = exported.split('\n')
    const noteLines = lines.slice(
      lines.findIndex(line => line.trimStart().startsWith('/note=')),
      lines.indexOf('ORIGIN'),
    )
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genbank-note-'))
    const file = path.join(dir, 'note.gbk')
    fs.writeFileSync(file, exported)
    const read = await fetch(
      new GenbankAdapter(
        configSchema.create({ genbankLocation: { localPath: file } }),
      ),
      refName,
      0,
      5000,
    ).finally(() => {
      fs.rmSync(dir, { recursive: true, force: true })
    })
    return {
      noteLines,
      readBack: read.find(f => f.get('type') === 'gene')?.get('note'),
    }
  }

  it.each([
    `${'x'.repeat(45)} "q" /usr/local/bin and then a lot more words to wrap here`,
    `${'x'.repeat(40)} a "q" said "hello" /usr/local/bin and then a lot more words to wrap here`,
    `${'x'.repeat(48)} ab /path/to/something and more words follow after the slash`,
    ` ${'y'.repeat(70)} tail`,
  ])(
    'breaks %j where Biopython reads it whole too: no line but the last ends in a quote, and none after the first starts with a slash',
    async text => {
      const { noteLines, readBack } = await exportedNote(text)
      expect(noteLines.length).toBeGreaterThan(1)
      expect(readBack).toBe(text)
      expect(noteLines.slice(0, -1).filter(line => line.endsWith('"'))).toEqual(
        [],
      )
      expect(
        noteLines.slice(1).filter(line => line.trimStart().startsWith('/')),
      ).toEqual([])
    },
  )

  it('breaks at a single space over one in a run, which both readers rejoin as one', async () => {
    const text = `${'x'.repeat(46)} end.  Next words follow to wrap the line here`
    const { noteLines, readBack } = await exportedNote(text)
    expect(noteLines.length).toBeGreaterThan(1)
    expect(readBack).toBe(text)
  })

  it('still wraps text whose every space is in a run, giving up one space at each break', async () => {
    const text = `${'x'.repeat(48)}  two  spaces  here  and  more  words  following  to  wrap`
    const { noteLines, readBack } = await exportedNote(text)
    expect(noteLines.filter(line => line.length > 79)).toEqual([])
    expect(readBack).toBe(text.replace('  two', ' two'))
  })

  it('breaks at a run that fits over a single space past the line', async () => {
    const text = `${'x'.repeat(40)}  aa  bb  cc  dd  ee  ff  gg  hh  ii then the rest`
    const { noteLines } = await exportedNote(text)
    expect(noteLines.length).toBeGreaterThan(1)
    expect(noteLines.filter(line => line.length > 79)).toEqual([])
  })
})

async function readRecord(
  text: string,
  refName: string,
  end: number,
  wholeAcrossOrigin?: boolean,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genbank-inline-'))
  const file = path.join(dir, 'inline.gbk')
  fs.writeFileSync(file, text)
  return fetch(
    new GenbankAdapter(
      configSchema.create({ genbankLocation: { localPath: file } }),
    ),
    refName,
    0,
    end,
    wholeAcrossOrigin,
  )
    .then(found => found.map(f => new SimpleFeature(f.toJSON())))
    .finally(() => {
      fs.rmSync(dir, { recursive: true, force: true })
    })
}

function exportRecord(
  features: SimpleFeature[],
  circularLengths = new Map<string, number>(),
) {
  return stringifyGBK({
    features: features.filter(f => f.get('gbkey') !== 'Src'),
    sourceRecords: sourceRecords(features),
    circularLengths,
    regions: [],
    assemblyName: 'test',
    session,
  })
}

function featureLines(exported: string, key: string) {
  return exported
    .split('\n')
    .filter(line => line.startsWith(`     ${key.padEnd(16)}`))
}

const qualifierIndent = ' '.repeat(21)

function genbank(locus: string, version: string, features: string[]) {
  return [
    locus,
    `VERSION     ${version}`,
    'FEATURES             Location/Qualifiers',
    ...features,
    '//',
    '',
  ].join('\n')
}

function entry(key: string, location: string, qualifiers: string[]) {
  return [
    `     ${key.padEnd(16)}${location}`,
    ...qualifiers.map(q => `${qualifierIndent}${q}`),
  ].join('\n')
}

describe('SARS-CoV-2 NC_045512.2 ORF1ab, a gene with two CDS and no mRNA', () => {
  const refName = 'NC_045512.2'
  const text = genbank(
    'LOCUS       NC_045512              29903 bp ss-RNA     linear   VRL 18-JUL-2020',
    refName,
    [
      entry('source', '1..29903', [
        '/organism="Severe acute respiratory syndrome coronavirus 2"',
        '/mol_type="genomic RNA"',
      ]),
      entry("5'UTR", '1..265', []),
      entry('gene', '266..21555', [
        '/gene="ORF1ab"',
        '/locus_tag="GU280_gp01"',
      ]),
      entry('CDS', 'join(266..13468,13468..21555)', [
        '/gene="ORF1ab"',
        '/locus_tag="GU280_gp01"',
        '/ribosomal_slippage',
        '/codon_start=1',
        '/product="ORF1ab polyprotein"',
        '/protein_id="YP_009724389.1"',
      ]),
      entry('CDS', '266..13483', [
        '/gene="ORF1ab"',
        '/locus_tag="GU280_gp01"',
        '/codon_start=1',
        '/product="ORF1a polyprotein"',
        '/protein_id="YP_009725295.1"',
      ]),
      entry('mat_peptide', 'join(13442..13468,13468..16236)', [
        '/gene="ORF1ab"',
        '/locus_tag="GU280_gp01"',
        '/product="RNA-dependent RNA polymerase"',
      ]),
    ],
  )
  const gene = (found: SimpleFeature[]) =>
    found.find(f => f.get('type') === 'gene')!
  const matPeptide = (found: SimpleFeature[]) =>
    found.find(f => f.get('type') === 'mat_peptide')!

  test('each CDS is its own feature under the gene, holding its own pieces', async () => {
    const found = await readRecord(text, refName, 29903)
    expect(shape(gene(found))).toEqual([
      'gene',
      265,
      21555,
      1,
      [
        [
          'CDS',
          265,
          21555,
          1,
          [
            ['CDS', 265, 13468, 1, 0],
            ['CDS', 13467, 21555, 1, 0],
          ],
        ],
        ['CDS', 265, 13483, 1, [['CDS', 265, 13483, 1, 0]]],
      ],
    ])
    expect(
      gene(found)
        .get('subfeatures')
        ?.map(f => f.get('product')),
    ).toEqual(['ORF1ab polyprotein', 'ORF1a polyprotein'])
  })

  const cdsNames = async (record: string) =>
    gene(await readRecord(record, refName, 29903))
      .get('subfeatures')
      ?.map(f => f.get('name'))

  test('each CDS is named for its protein, since the gene names both', async () => {
    expect(await cdsNames(text)).toEqual([
      'ORF1ab polyprotein',
      'ORF1a polyprotein',
    ])
  })

  test('two CDS of one product keep the gene’s name', async () => {
    expect(
      await cdsNames(text.replace('ORF1a polyprotein', 'ORF1ab polyprotein')),
    ).toEqual(['ORF1ab', 'ORF1ab'])
  })

  // export writes the gene symbol as the /label of a CDS that has none
  test.each([
    ['neither CDS has a /label', text, 'ORF1ab polyprotein'],
    [
      'one CDS has a /label',
      text.replace('/ribosomal_slippage', '/label="replicase"'),
      'replicase',
    ],
  ])('the names survive an export where %s', async (_, record, first) => {
    const names = [first, 'ORF1a polyprotein']
    expect(await cdsNames(record)).toEqual(names)
    const exported = await exportRecord(
      await readRecord(record, refName, 29903),
    )
    expect(await cdsNames(exported)).toEqual(names)
  })

  test('export writes each CDS with its own location and qualifiers, and reads back the same', async () => {
    const found = await readRecord(text, refName, 29903)
    const exported = await exportRecord(found)
    expect(featureLines(exported, 'CDS')).toEqual([
      '     CDS             join(266..13468,13468..21555)',
      '     CDS             266..13483',
    ])
    const cdsBlocks = exported
      .split(/\n(?= {5}\S)/)
      .filter(block => block.startsWith('     CDS'))
    expect(cdsBlocks[0]).toContain('/ribosomal_slippage')
    expect(cdsBlocks[0]).toContain('/product="ORF1ab polyprotein"')
    expect(cdsBlocks[1]).not.toContain('/ribosomal_slippage')
    expect(cdsBlocks[1]).toContain('/product="ORF1a polyprotein"')
    const reread = await readRecord(exported, refName, 29903)
    expect(shape(gene(reread))).toEqual(shape(gene(found)))
  })

  test('a cleaved peptide is named for its product, and by the gene where it has none', async () => {
    const name = async (record: string) =>
      matPeptide(await readRecord(record, refName, 29903)).get('name')
    expect(await name(text)).toBe('RNA-dependent RNA polymerase')
    const exported = await exportRecord(await readRecord(text, refName, 29903))
    expect(await name(exported)).toBe('RNA-dependent RNA polymerase')
    expect(
      await name(
        text.replace(
          '/product="RNA-dependent RNA polymerase"',
          '/note="nsp12"',
        ),
      ),
    ).toBe('ORF1ab')
  })

  test('a mat_peptide over two spans is written once as their join, and reads back the same', async () => {
    const found = await readRecord(text, refName, 29903)
    expect(shape(matPeptide(found))).toEqual([
      'mat_peptide',
      13441,
      16236,
      1,
      [
        ['mat_peptide', 13441, 13468, 1, 0],
        ['mat_peptide', 13467, 16236, 1, 0],
      ],
    ])
    const exported = await exportRecord(found)
    expect(featureLines(exported, 'mat_peptide')).toEqual([
      '     mat_peptide     join(13442..13468,13468..16236)',
    ])
    const reread = await readRecord(exported, refName, 29903)
    expect(shape(matPeptide(reread))).toEqual(shape(matPeptide(found)))
  })
})

describe('plastid rps12, trans-spliced', () => {
  const refName = 'NC_001879.2'
  const length = 155943
  const text = genbank(
    'LOCUS       NC_001879             155943 bp    DNA     circular PLN 01-JAN-2024',
    refName,
    [
      entry('source', `1..${length}`, [
        '/organism="Nicotiana tabacum"',
        '/organelle="plastid:chloroplast"',
      ]),
      entry(
        'gene',
        'join(complement(69611..69724),139856..140087,140600..140625)',
        ['/gene="rps12"', '/locus_tag="rps12_a"', '/trans_splicing'],
      ),
      entry(
        'CDS',
        'join(complement(69611..69724),139856..140087,140600..140625)',
        [
          '/gene="rps12"',
          '/locus_tag="rps12_a"',
          '/trans_splicing',
          '/codon_start=1',
          '/product="ribosomal protein S12"',
        ],
      ),
      entry(
        'gene',
        'join(complement(69611..69724),complement(97400..97631),complement(97000..97025))',
        ['/gene="rps12"', '/locus_tag="rps12_b"', '/trans_splicing'],
      ),
      entry(
        'CDS',
        'join(complement(69611..69724),complement(97400..97631),complement(97000..97025))',
        [
          '/gene="rps12"',
          '/locus_tag="rps12_b"',
          '/trans_splicing',
          '/codon_start=2',
          '/product="ribosomal protein S12"',
        ],
      ),
    ],
  )
  const codingPieces = (found: SimpleFeature[]) =>
    found.filter(f => f.get('type') === 'gene').map(g => shape(g).at(-1))

  test('each gene has its own CDS where only /gene names them', async () => {
    const unlocated = text.replaceAll(/\n *\/locus_tag=.*/g, '')
    expect(codingPieces(await readRecord(unlocated, refName, length))).toEqual(
      codingPieces(await readRecord(text, refName, length)),
    )
  })

  test('export writes each piece on its own strand in transcription order, with the first piece’s codon_start, and reads back the same', async () => {
    const found = await readRecord(text, refName, length)
    expect(codingPieces(found)).toEqual([
      [
        ['CDS', 69610, 69724, -1, 0],
        ['CDS', 139855, 140087, 1, 0],
        ['CDS', 140599, 140625, 1, 2],
      ],
      [
        ['CDS', 69610, 69724, -1, 1],
        ['CDS', 97399, 97631, -1, 1],
        ['CDS', 96999, 97025, -1, 0],
      ],
    ])
    const exported = await exportRecord([
      ...found,
      new SimpleFeature({
        uniqueId: 'start',
        refName,
        start: 0,
        end: 10,
        type: 'misc_feature',
      }),
    ])
    expect(featureLines(exported, 'CDS')).toEqual([
      '     CDS             join(complement(69611..69724),139856..140087,',
      '     CDS             join(complement(69611..69724),complement(97400..97631),',
    ])
    expect(exported).toContain(
      `${qualifierIndent}complement(97000..97025))\n${qualifierIndent}/gene="rps12"`,
    )
    expect(exported.match(/(?<=\/codon_start=)\d/g)?.map(Number)).toEqual([
      1, 2,
    ])
    const reread = await readRecord(exported, refName, length)
    expect(codingPieces(reread)).toEqual(codingPieces(found))
  })
})

test('an mRNA and its CDS hang under the smaller of two nested genes of one /gene', async () => {
  const found = await readRecord(
    genbank(
      'LOCUS       TEST                    1100 bp    DNA     linear   PRI 01-JAN-2026',
      'TEST.1',
      [
        ['gene', '101..1000'],
        ['gene', '201..800'],
        ['mRNA', 'join(201..400,501..800)'],
        ['CDS', 'join(301..400,501..700)'],
      ].map(([key, location]) => entry(key!, location!, ['/gene="abc"'])),
    ),
    'TEST.1',
    1100,
  )
  expect(found.map(shape)).toEqual([
    ['gene', 100, 1000, 1],
    [
      'gene',
      200,
      800,
      1,
      [
        [
          'mRNA',
          200,
          800,
          1,
          [
            ['exon', 200, 400, 1],
            ['exon', 500, 800, 1],
            ['CDS', 300, 400, 1, 0],
            ['CDS', 500, 700, 1, 2],
          ],
        ],
      ],
    ],
  ])
})

describe('a partial export', () => {
  const refName = 'part.1'
  const text = genbank(
    'LOCUS       part                    1000 bp    DNA     circular BCT 01-JAN-2024',
    refName,
    [
      entry('source', '1..1000', ['/organism="synthetic construct"']),
      entry('tRNA', 'complement(301..372)', [
        '/gene="trnM"',
        '/anticodon=(pos:complement(335..337),aa:Met,seq:cat)',
      ]),
      entry('gene', '501..800', ['/gene="selA"']),
      entry('CDS', '501..800', [
        '/gene="selA"',
        '/transl_except=(pos:600..602,aa:Sec)',
      ]),
      entry('CDS', 'join(901..1000,1..99)', [
        '/locus_tag="wrap"',
        '/transl_except=(pos:10..12,aa:Sec)',
      ]),
    ],
  )

  async function exported(type: string, start: number, end: number) {
    const found = await readRecord(text, refName, 1000, true)
    return exportRecord(
      found.filter(
        f =>
          f.get('type') === type &&
          f.get('start') < end &&
          start < f.get('end'),
      ),
      new Map([[refName, 1000]]),
    )
  }

  test('writes /transl_except and /anticodon unquoted, at their place in the record', async () => {
    expect(await exported('gene', 450, 850)).toContain(
      `${qualifierIndent}/transl_except=(pos:100..102,aa:Sec)\n`,
    )
    expect(await exported('tRNA', 250, 400)).toContain(
      `${qualifierIndent}/anticodon=(pos:complement(35..37),aa:Met,seq:cat)\n`,
    )
  })

  test('counts a position past the origin from the record’s start', async () => {
    const wrapping = await exported('CDS', 900, 1100)
    expect(featureLines(wrapping, 'CDS')).toEqual([
      '     CDS             1..199',
    ])
    expect(wrapping).toContain(
      `${qualifierIndent}/transl_except=(pos:110..112,aa:Sec)\n`,
    )
  })
})

describe('partial features', () => {
  const refName = 'open.1'
  const length = 1000
  const text = genbank(
    'LOCUS       open                    1000 bp    DNA     circular BCT 01-JAN-2024',
    refName,
    [
      entry('source', `1..${length}`, ['/organism="synthetic construct"']),
      // leaves no gap, so the exported record starts where this one does
      entry('misc_feature', `1..${length}`, []),
      entry('CDS', '<1..>15', ['/locus_tag="plus"']),
      entry('CDS', 'complement(<101..>115)', ['/locus_tag="minus"']),
      entry('CDS', 'complement(join(<201..230,301..330))', [
        '/locus_tag="open_3prime"',
      ]),
      entry('gene', '<401..>600', ['/gene="spliced"']),
      entry('mRNA', 'join(<401..450,551..>600)', ['/gene="spliced"']),
      entry('CDS', 'join(<401..450,551..580)', ['/gene="spliced"']),
      entry('CDS', 'join(<901..1000,1..>50)', ['/locus_tag="wrap"']),
    ],
  )
  const circular = new Map([[refName, length]])
  const locations = (record: string) =>
    record
      .split('\n')
      .filter(line => /^ {5}\S/.test(line) && !line.startsWith('     source'))
      .map(line => line.trim().split(/\s+/))

  test('export writes the < and > the file had, and no /partial or /start_range', async () => {
    const found = await readRecord(text, refName, length, true)
    const exported = await exportRecord(found, circular)
    expect(locations(exported).toSorted()).toEqual(locations(text).toSorted())
    expect(exported).not.toMatch(/\/(partial|start_range|end_range)/)
  })

  // TTG starts a protein in the bacterial code, and is leucine inside one
  test.each([
    ['plus', 0, 'TTGAAACGTGGTGCA', 'LKRGA'],
    ['minus', 100, 'TGCACCACGTTTCAA', 'LKRGA'],
  ])(
    'a %s-strand CDS open at its 5′ end does not start with M',
    async (tag, start, seq, protein) => {
      const found = await readRecord(text, refName, length, true)
      const transcript = found.find(f => f.get('locus_tag') === tag)!
      expect(transcript.get('start')).toBe(start)
      expect(
        translateTranscript({ transcript, seq, assemblyGeneticCodeId: 11 })
          ?.protein,
      ).toBe(protein)
    },
  )

  test('a spliced feature is open only on the pieces at its ends', async () => {
    const found = await readRecord(text, refName, length, true)
    const cds = found.find(f => f.get('locus_tag') === 'open_3prime')!
    expect(
      cds
        .get('subfeatures')!
        .map(f => [f.get('start'), f.get('partial'), f.get('start_range')]),
    ).toEqual([
      [300, undefined, undefined],
      [200, 'true', ['.', '201']],
    ])
  })
})

describe('a gene with two spliced CDS and no mRNA, saved from a GenBank track', () => {
  const refName = 'V.1'
  const cds = (protein: string, location: string) =>
    entry('CDS', location, ['/gene="E1A"', `/protein_id="${protein}"`])
  const text = genbank(
    'LOCUS       V                 1000 bp    DNA     linear   VRL 18-JUL-2020',
    refName,
    [
      entry('gene', '51..900', ['/gene="E1A"']),
      cds('A.1', 'join(101..400,601..700)'),
      cds('B.1', 'join(101..300,601..700)'),
    ],
  )

  test('BED holds a line per CDS, each keeping its intron', async () => {
    const found = await readRecord(text, refName, 1000)
    expect(
      stringifyBED({ features: found })
        .split('\n')
        .map(line => line.split('\t').slice(9)),
    ).toEqual([
      ['2', '300,100,', '0,500,'],
      ['2', '200,100,', '0,500,'],
    ])
  })

  test('GFF3 writes each CDS over its lines, under one ID', async () => {
    const found = await readRecord(text, refName, 1000)
    const lines = stringifyGFF3({
      features: found,
      circularLengths: new Map(),
    })
      .split('\n')
      .filter(line => line.includes('\tCDS\t'))
      .map(line => line.split('\t'))
    expect(lines.map(([, , , start, end]) => [start, end])).toEqual([
      ['101', '400'],
      ['601', '700'],
      ['101', '300'],
      ['601', '700'],
    ])
    const ids = lines.map(columns => /^ID=([^;]+)/.exec(columns[8]!)?.[1])
    expect([ids[1], ids[3]]).toEqual([ids[0], ids[2]])
    expect(ids[0]).not.toBe(ids[2])
  })
})

test('each of two mRNAs that both fit two CDS takes one of them', async () => {
  const isoform = (n: number) => [
    entry('mRNA', '1..300', ['/gene="abc"']),
    entry('CDS', '10..99', [
      '/gene="abc"',
      `/product="ABC isoform ${n}"`,
      `/protein_id="P${n}"`,
    ]),
  ]
  const [first, second] = [isoform(1), isoform(2)]
  const found = await readRecord(
    genbank(
      'LOCUS       TEST                     300 bp    DNA     linear   PLN 01-JAN-2026',
      'TEST.1',
      [
        entry('gene', '1..300', ['/gene="abc"']),
        first[0]!,
        second[0]!,
        first[1]!,
        second[1]!,
      ],
    ),
    'TEST.1',
    300,
  )
  const [gene] = found.filter(f => f.get('type') === 'gene')
  expect(
    gene!.get('subfeatures')!.map(f => [
      f.get('type'),
      f
        .get('subfeatures')!
        .filter(sub => sub.get('type') === 'CDS')
        .map(sub => sub.get('name')),
    ]),
  ).toEqual([
    ['mRNA', ['ABC isoform 1']],
    ['mRNA', ['ABC isoform 2']],
  ])
})

test('a partial CDS that fits two mRNAs is one joined CDS beside them, and saves as one', async () => {
  const coding = 'join(51..100,201..300,401..>450)'
  const partial = genbank(
    'LOCUS       TEST                     500 bp    DNA     linear   PRI 01-JAN-2026',
    'TEST.1',
    [
      entry('gene', '<1..>500', ['/gene="abc"']),
      entry('mRNA', 'join(<1..100,201..300,401..>500)', ['/gene="abc"']),
      entry('mRNA', 'join(<11..100,201..300,401..>500)', ['/gene="abc"']),
      entry('CDS', coding, ['/gene="abc"', '/protein_id="P1"']),
    ],
  )
  const found = await readRecord(partial, 'TEST.1', 500)
  const exported = await exportRecord(found)
  expect(featureLines(exported, 'CDS')).toEqual([
    `     CDS             ${coding}`,
  ])
  for (const features of [found, await readRecord(exported, 'TEST.1', 500)]) {
    expect(
      features
        .find(f => f.get('type') === 'gene')!
        .get('subfeatures')!
        .filter(f => f.get('type') === 'CDS')
        .map(shape),
    ).toEqual([
      [
        'CDS',
        50,
        450,
        1,
        [
          ['CDS', 50, 100, 1, 0],
          ['CDS', 200, 300, 1, 1],
          ['CDS', 400, 450, 1, 0],
        ],
      ],
    ])
  }
})

test('a long non-coding RNA saves as ncRNA and reads back with its exons, symbol and class', async () => {
  const row = (uniqueId: string, type: string, [start, end]: number[]) => ({
    uniqueId,
    refName: 'r',
    strand: 1,
    type,
    start: start!,
    end: end!,
  })
  const exported = await exportRecord([
    new SimpleFeature({
      ...row('g', 'gene', [0, 300]),
      name: 'XIST',
      subfeatures: [
        {
          ...row('t', 'lnc_RNA', [0, 300]),
          name: 'NR_1.1',
          transcript_id: 'NR_1.1',
          subfeatures: [
            row('e1', 'exon', [0, 100]),
            row('e2', 'exon', [200, 300]),
          ],
        },
      ],
    }),
  ])
  expect(featureLines(exported, 'ncRNA')).toEqual([
    '     ncRNA           join(1..100,201..300)',
  ])
  const [gene] = (await readRecord(exported, 'r', 300)).filter(
    f => f.get('type') === 'gene',
  )
  const [rna] = gene!.get('subfeatures')!
  expect(rna!.get('transcript_id')).toBe('NR_1.1')
  expect(rna!.get('gene')).toBe('XIST')
  expect(rna!.get('ncrna_class')).toBe('lncRNA')
  expect(shape(rna!)).toEqual([
    'ncRNA',
    0,
    300,
    1,
    [
      ['exon', 0, 100, 1],
      ['exon', 200, 300, 1],
    ],
  ])
})

describe('a `transcript` with no CDS, as NCBI’s GFF3 types NR_176326.1', () => {
  const row = (
    uniqueId: string,
    type: string,
    [start, end]: [number, number],
    more: Record<string, unknown> = {},
  ) => ({ uniqueId, refName: 'r', strand: 1, type, start, end, ...more })
  const spliced = (id: string, type: string, cds: [number, number][]) =>
    row(id, type, [0, 300], {
      name: id,
      transcript_id: id,
      subfeatures: [
        row(`${id}-1`, 'exon', [0, 100]),
        row(`${id}-2`, 'exon', [200, 300]),
        ...cds.map((span, i) =>
          row(`${id}-cds${i}`, 'CDS', span, { phase: 0, protein_id: 'NP_1.1' }),
        ),
      ],
    })
  const saved = (...subfeatures: ReturnType<typeof row>[]) =>
    exportRecord([
      new SimpleFeature(
        row('g', 'gene', [0, 300], { name: 'abc', subfeatures }),
      ),
    ])

  test('saves as misc_RNA, and reads back with its exons, name and id and no CDS', async () => {
    const exported = await saved(
      spliced('NM_1.1', 'mRNA', [
        [50, 100],
        [200, 250],
      ]),
      spliced('NR_1.1', 'transcript', []),
    )
    expect(featureLines(exported, 'misc_RNA')).toEqual([
      '     misc_RNA        join(1..100,201..300)',
    ])
    const [gene] = (await readRecord(exported, 'r', 300)).filter(
      f => f.get('type') === 'gene',
    )
    expect(
      gene!
        .get('subfeatures')!
        .map(f => [f.get('name'), f.get('transcript_id'), shape(f)]),
    ).toEqual([
      [
        'NM_1.1',
        'NM_1.1',
        [
          'mRNA',
          0,
          300,
          1,
          [
            ['exon', 0, 100, 1],
            ['exon', 200, 300, 1],
            ['CDS', 50, 100, 1, 0],
            ['CDS', 200, 250, 1, 1],
          ],
        ],
      ],
      [
        'NR_1.1',
        'NR_1.1',
        [
          'misc_RNA',
          0,
          300,
          1,
          [
            ['exon', 0, 100, 1],
            ['exon', 200, 300, 1],
          ],
        ],
      ],
    ])
  })

  test('is still an mRNA where the gene holds CDS rows beside it, or its row is one', async () => {
    expect(
      featureLines(
        await saved(
          spliced('a', 'transcript', []),
          row('cds', 'CDS', [50, 100], { phase: 0 }),
        ),
        'mRNA',
      ),
    ).toHaveLength(1)
    expect(
      featureLines(await saved(spliced('a', 'mRNA', [])), 'mRNA'),
    ).toHaveLength(1)
  })
})

describe('a ribosomal slippage whose gene has an mRNA, as OAZ1 and PEG10 do', () => {
  const sequence = Array.from(
    { length: 1100 },
    (_, i) => 'ACGT'[(i * i * 7 + i * 3 + (i >> 3) + (i % 11)) % 4]!,
  ).join('')
  const geneOf = async (mrna: string, ...cds: string[]) => {
    const found = await readRecord(
      genbank(
        'LOCUS       TEST                    1100 bp    DNA     linear   PRI 01-JAN-2026',
        'TEST.1',
        [
          entry('gene', '101..1000', ['/gene="abc"']),
          entry('mRNA', mrna, ['/gene="abc"']),
          ...cds.map((location, i) =>
            entry('CDS', location, ['/gene="abc"', `/protein_id="P${i}"`]),
          ),
        ],
      ),
      'TEST.1',
      1100,
    )
    return found.find(f => f.get('type') === 'gene')!
  }
  const codingOn = (transcript: Feature) =>
    (transcript.get('subfeatures') ?? [])
      .filter(f => f.get('type') === 'CDS')
      .map(f => [f.get('start') + 1, f.get('end')])
      .toSorted((a, b) => a[0]! - b[0]!)
  const exons = 'join(101..300,501..1000)'

  test.each([
    [
      '+1',
      [
        [151, 250],
        [252, 300],
        [501, 800],
      ],
    ],
    [
      '-1',
      [
        [151, 250],
        [250, 300],
        [501, 800],
      ],
    ],
    [
      '+1 over the last base of an exon',
      [
        [151, 299],
        [501, 800],
      ],
    ],
    [
      '+1 over the first base of an exon',
      [
        [151, 300],
        [502, 800],
      ],
    ],
    [
      '-1 over the last base of an exon',
      [
        [151, 300],
        [300, 300],
        [501, 800],
      ],
    ],
  ])(
    '%s, the CDS is on the mRNA and translates whole on either strand',
    async (_, pieces) => {
      const location = `join(${pieces.map(p => p.join('..')).join(',')})`
      const coding = pieces.map(([a, b]) => sequence.slice(a! - 1, b)).join('')
      for (const minus of [false, true]) {
        const on = (l: string) => (minus ? `complement(${l})` : l)
        const gene = await geneOf(on(exons), on(location))
        const [mrna, ...rest] = gene.get('subfeatures')!
        expect(rest).toEqual([])
        expect(codingOn(mrna!)).toEqual(pieces)
        const { protein } = translateTranscript({
          transcript: mrna!,
          seq: sequence.slice(mrna!.get('start'), mrna!.get('end')),
        })!
        const codons = (minus ? revcom(coding) : coding).match(/.../g)!
        expect(protein.slice(1, codons.length)).toBe(
          codons
            .slice(1)
            .map(codon => codonTable[codon])
            .join(''),
        )
      }
    },
  )

  test('a CDS that skips an exon, or runs into an intron, stays beside the mRNA', async () => {
    for (const [mrna, cds] of [
      ['join(101..200,301..400,501..1000)', 'join(151..200,501..800)'],
      [exons, 'join(151..250,252..310,501..800)'],
    ] as const) {
      const gene = await geneOf(mrna, cds)
      expect(codingOn(gene.get('subfeatures')![0]!)).toEqual([])
      const beside = gene
        .get('subfeatures')!
        .filter(f => f.get('type') !== 'mRNA')
      expect(beside.map(f => f.get('type'))).toEqual(['CDS'])
      expect(codingOn(beside[0]!)).toHaveLength(cds.split(',').length)
    }
  })

  test('a CDS with no slippage has first call on the mRNA', async () => {
    const gene = await geneOf(
      exons,
      'join(151..250,252..300,501..800)',
      'join(151..300,501..600)',
    )
    expect(codingOn(gene.get('subfeatures')![0]!)).toEqual([
      [151, 300],
      [501, 600],
    ])
  })
})

describe('Ebola NC_002549.1 GP, whose unedited mRNA makes one of its three proteins', () => {
  const cds = (location: string, product: string, id: string) =>
    entry('CDS', location, [
      '/gene="GP"',
      `/product="${product}"`,
      `/protein_id="${id}"`,
    ])
  const names = async (mrna: string[], ...more: string[]) => {
    const found = await readRecord(
      genbank(
        'LOCUS       NC_002549              18959 bp ss-RNA     linear   VRL 13-AUG-2018',
        'NC_002549.1',
        [
          entry('gene', '5900..8305', ['/gene="GP"']),
          entry('mRNA', '5900..8305', ['/gene="GP"', ...mrna]),
          cds('join(6039..6923,6923..8068)', 'spike glycoprotein', 'P1'),
          cds('6039..7133', 'small secreted glycoprotein', 'P2'),
          ...more,
        ],
      ),
      'NC_002549.1',
      18959,
    )
    return found
      .find(f => f.get('type') === 'gene')!
      .get('subfeatures')!
      .map(f => [f.get('type'), f.get('name')])
  }

  test('the transcript has the name the file gives it, and its protein stays on it', async () => {
    expect(await names(['/product="sGP"'])).toEqual([
      ['mRNA', 'sGP'],
      ['CDS', 'spike glycoprotein'],
    ])
  })

  test.each([
    ['the file does not name', []],
    [
      'the file only numbers',
      ['/product="envelope glycoprotein, transcript variant 2"'],
    ],
  ])('a transcript %s keeps the gene’s name', async (_, mrna) => {
    expect((await names(mrna))[0]).toEqual(['mRNA', 'GP'])
  })

  test('a transcript read as two proteins keeps it too, whichever its /product names', async () => {
    expect(
      (
        await names(
          ['/product="small secreted glycoprotein"'],
          cds('6100..6200', 'another', 'P3'),
        )
      )[0],
    ).toEqual(['mRNA', 'GP'])
  })
})

// what the exporter has to say in GenBank's own terms: the assembly's genetic
// code, a codon the file gives a row of its own, and a CDS a tag calls partial
describe('a GENCODE transcript saved as GenBank reads as the same protein', () => {
  const refName = 'chrT'
  const intron = 'GTACACACAG'

  const assemblySession = (code: number) =>
    ({
      assemblyManager: {
        get: () => ({
          getCanonicalRefName2: (name: string) => name,
          getGeneticCodeId: () => code,
        }),
      },
    }) as unknown as AbstractSessionModel

  const save = (feature: SimpleFeature, code: number) =>
    stringifyGBK({
      features: [feature],
      sourceRecords: new Map(),
      circularLengths: new Map(),
      regions: [],
      assemblyName: 'test',
      session: assemblySession(code),
    })

  // a transcript `cdna` cut by an intron at each of `cuts`, its rows given in
  // positions along it
  function locus({
    cdna,
    cuts = [],
    rows,
    strand,
    attributes = {},
  }: {
    cdna: string
    cuts?: number[]
    rows: [type: string, start: number, end: number][]
    strand: 1 | -1
    attributes?: Record<string, unknown>
  }) {
    const bounds = [0, ...cuts, cdna.length]
    const exons = bounds.slice(1).map((end, i) => ({
      start: bounds[i]!,
      end,
      offset: 10 + i * intron.length,
    }))
    const plus = `${'C'.repeat(10)}${exons
      .map(e => cdna.slice(e.start, e.end))
      .join(intron)}${'C'.repeat(15)}`
    const place = (start: number, end: number) =>
      strand === 1
        ? { start, end }
        : { start: plus.length - end, end: plus.length - start }
    const subfeatures = [['exon', 0, cdna.length] as const, ...rows].flatMap(
      ([type, start, end]) =>
        exons
          .filter(e => e.start < end && start < e.end)
          .map(e => {
            const from = Math.max(start, e.start)
            const to = Math.min(end, e.end)
            return {
              type,
              strand,
              refName,
              ...place(from + e.offset, to + e.offset),
              ...(type === 'CDS'
                ? { phase: (3 - ((from - start) % 3)) % 3 }
                : {}),
              ...attributes,
            }
          }),
    )
    return {
      seq: strand === 1 ? plus : revcom(plus),
      transcript: new SimpleFeature({
        uniqueId: 't',
        refName,
        strand,
        type: 'transcript',
        ...place(10, plus.length - 15),
        ...attributes,
        subfeatures: subfeatures.map((f, i) => ({ ...f, uniqueId: `t-${i}` })),
      }),
    }
  }

  async function roundTrip(
    { seq, transcript }: ReturnType<typeof locus>,
    code = 1,
  ) {
    const { start, end } = transcript.toJSON()
    const gene = new SimpleFeature({
      uniqueId: 'g',
      name: 'G',
      refName,
      type: 'gene',
      start,
      end,
      strand: transcript.get('strand'),
      subfeatures: [transcript.toJSON()],
    })
    const exported = await save(gene, code)
    const found = await readRecord(exported, refName, seq.length)
    const reread = found
      .find(f => f.get('type') === 'gene')!
      .get('subfeatures')![0]!
    return {
      exported,
      before: translateTranscript({
        transcript,
        seq: seq.slice(start, end),
        assemblyGeneticCodeId: code,
      })?.protein,
      after: translateTranscript({
        transcript: reread,
        seq: seq.slice(start).slice(reread.get('start'), reread.get('end')),
      })?.protein,
    }
  }

  const sec = 'GGGGGGATGGCTTGAAAGCTGTAACCCC'
  const secRows: [string, number, number][] = [
    ['CDS', 6, 21],
    ['start_codon', 6, 9],
    ['stop_codon', 21, 24],
    ['Selenocysteine', 12, 15],
  ]

  test.each([
    [1, [], '7..24', '13..15'],
    [-1, [], 'complement(5..22)', 'complement(14..16)'],
    [1, [14], 'join(7..14,25..34)', 'join(13..14,25)'],
    [-1, [14], 'complement(join(5..14,25..32))', 'complement(join(14,25..26))'],
  ] as const)(
    'a selenocysteine codon, on strand %s with introns at %j',
    async (strand, cuts, location, pos) => {
      const { exported, before, after } = await roundTrip(
        locus({ cdna: sec, cuts: [...cuts], rows: secRows, strand }),
      )
      expect(before).toBe('MAUKL*')
      expect(after).toBe('MAUKL*')
      expect(featureLines(exported, 'CDS')).toEqual([
        `     CDS             ${location}`,
      ])
      expect(exported).toContain(
        `${qualifierIndent}/transl_except=(pos:${pos},aa:Sec)\n`,
      )
      expect(exported).not.toContain('misc_feature')
      expect(exported).not.toContain('/transl_table')
    },
  )

  test('a selenocysteine row that runs over the intron names the codon alone', async () => {
    const { seq, transcript } = locus({
      cdna: sec,
      cuts: [14],
      rows: [['CDS', 6, 24]],
      strand: 1,
    })
    const json = transcript.toJSON()
    const { exported, after } = await roundTrip({
      seq,
      transcript: new SimpleFeature({
        ...json,
        subfeatures: [
          ...json.subfeatures!,
          {
            uniqueId: 'sec',
            refName,
            type: 'stop_codon_redefined_as_selenocysteine',
            start: 22,
            end: 35,
          },
        ],
      }),
    })
    expect(after).toBe('MAUKL*')
    expect(exported).toContain('/transl_except=(pos:join(13..14,25),aa:Sec)\n')
  })

  test.each([1, -1] as const)(
    "the assembly's genetic code, on strand %s",
    async strand => {
      const { exported, before, after } = await roundTrip(
        locus({ cdna: 'ATATGAGCTTAA', rows: [['CDS', 0, 12]], strand }),
        2,
      )
      expect(before).toBe('MWA*')
      expect(after).toBe('MWA*')
      expect(exported).toContain(`${qualifierIndent}/transl_table=2\n`)
    },
  )

  test.each([1, -1] as const)(
    "a GTF's stop codon across an intron saved as GFF3 reads back in the CDS, on strand %s",
    async strand => {
      const { seq, transcript } = locus({
        cdna: sec,
        cuts: [14, 22],
        rows: secRows,
        strand,
      })
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gff3-export-'))
      const file = path.join(dir, 'saved.gff3')
      fs.writeFileSync(
        file,
        stringifyGFF3({ features: [transcript], circularLengths: new Map() }),
      )
      const [reread] = await fetch(
        new Gff3Adapter(
          gff3ConfigSchema.create({ gffLocation: { localPath: file } }),
        ),
        refName,
        0,
        seq.length,
      ).finally(() => {
        fs.rmSync(dir, { recursive: true, force: true })
      })
      const start = transcript.get('start')
      expect(
        translateTranscript({
          transcript: reread!,
          seq: seq.slice(start, transcript.get('end')),
        })?.protein,
      ).toBe('MAUKL*')
      expect(codingBounds(reread!)).toEqual(codingBounds(transcript))
    },
  )

  test('a CDS with no transcript takes the code and keeps its phase', async () => {
    const exported = await save(
      new SimpleFeature({
        uniqueId: 'cds',
        refName,
        type: 'CDS',
        start: 10,
        end: 23,
        strand: 1,
        phase: 1,
      }),
      2,
    )
    expect(exported).toContain('/codon_start=2\n')
    expect(exported).toContain('/transl_table=2\n')
  })

  test.each([
    [1, 'cds_start_NF', '<1..12', 'LKA*'],
    [-1, 'cds_start_NF', 'complement(1..>12)', 'LKA*'],
    [1, 'cds_end_NF', '1..>12', 'MKA*'],
    [-1, 'cds_end_NF', 'complement(<1..12)', 'MKA*'],
  ] as const)(
    'an end left open, on strand %s by %s',
    async (strand, tag, location, protein) => {
      const { exported, before, after } = await roundTrip(
        locus({
          cdna: 'CTGAAAGCTTAA',
          rows: [['CDS', 0, 12]],
          strand,
          attributes: { tag: ['basic', tag, tag.replace('cds', 'mRNA')] },
        }),
      )
      expect(before).toBe(protein)
      expect(after).toBe(protein)
      expect(featureLines(exported, 'CDS')).toEqual([
        `     CDS             ${location}`,
      ])
      expect(featureLines(exported, 'mRNA')).toEqual([
        `     mRNA            ${location}`,
      ])
    },
  )

  test('a UTR repeating the tags of its transcript is not open itself', async () => {
    const { exported } = await roundTrip(
      locus({
        cdna: 'GGGGGGATGAAAGCT',
        rows: [
          ['five_prime_UTR', 0, 6],
          ['CDS', 6, 15],
        ],
        strand: 1,
        attributes: { tag: ['cds_end_NF', 'mRNA_end_NF'] },
      }),
    )
    expect(
      ['mRNA', "5'UTR", 'CDS'].flatMap(key => featureLines(exported, key)),
    ).toEqual([
      '     mRNA            1..>15',
      "     5'UTR           1..6",
      '     CDS             7..>15',
    ])
  })

  test.each([
    ['one row', ['11\t28']],
    ['two rows', ['11\t18', '19\t28']],
  ])(
    "GENCODE GFF3's selenocysteine row, under a CDS of %s, is the codon alone",
    async (_, spans) => {
      const row = (type: string, span: string, attributes: string) =>
        [refName, '.', type, span, '.', '+', '.', attributes].join('\t')
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gencode-gff3-'))
      const file = path.join(dir, 'sec.gff3')
      fs.writeFileSync(
        file,
        [
          '##gff-version 3',
          row('transcript', '11\t40', 'ID=t'),
          row('exon', '11\t40', 'Parent=t'),
          ...spans.map(span => row('CDS', span, 'ID=cds;Parent=t')),
          row('start_codon', '11\t13', 'Parent=t'),
          row('stop_codon', '26\t28', 'Parent=t'),
          row('stop_codon_redefined_as_selenocysteine', '17\t19', 'Parent=cds'),
        ].join('\n'),
      )
      const [transcript] = await fetch(
        new Gff3Adapter(
          gff3ConfigSchema.create({ gffLocation: { localPath: file } }),
        ),
        refName,
        0,
        50,
      ).finally(() => {
        fs.rmSync(dir, { recursive: true, force: true })
      })
      const exported = await save(new SimpleFeature(transcript!.toJSON()), 1)
      expect(exported).toContain('/transl_except=(pos:7..9,aa:Sec)\n')
      expect(exported).not.toContain('misc_feature')
    },
  )

  test("a UTR leaves out the stop codon that GENCODE's GTF counts in it", async () => {
    const { exported } = await roundTrip(
      locus({
        cdna: sec,
        rows: [...secRows, ['three_prime_UTR', 21, 28]],
        strand: -1,
      }),
    )
    expect(
      ['CDS', "3'UTR"].flatMap(key => featureLines(exported, key)),
    ).toEqual([
      '     CDS             complement(5..22)',
      "     3'UTR           complement(1..4)",
    ])
  })

  test("RefSeq GFF3's /anticodon with no residue takes its place in the record", async () => {
    const exported = await save(
      new SimpleFeature({
        uniqueId: 'trna',
        refName,
        type: 'tRNA',
        start: 300,
        end: 372,
        strand: -1,
        anticodon: '(pos:complement(335..337))',
      }),
      1,
    )
    expect(exported).toContain('/anticodon=(pos:complement(35..37))\n')
  })

  test('a /transl_except wrapped after its comma takes its place in the record', async () => {
    const { exported, after } = await roundTrip(
      locus({
        cdna: sec,
        rows: [['CDS', 6, 24]],
        strand: 1,
        attributes: { transl_except: '(pos:23..25, aa:Sec)' },
      }),
    )
    expect(after).toBe('MAUKL*')
    expect(exported).toContain('/transl_except=(pos:13..15,aa:Sec)\n')
  })

  test.each([
    ['repeat_region', 'rpt_unit_range', '5001..5029', '1..29'],
    ['tmRNA', 'tag_peptide', '5090..5122', '90..122'],
  ])(
    "a %s's /%s is written unquoted at its place in the record",
    async (type, key, before, after) => {
      const exported = await save(
        new SimpleFeature({
          uniqueId: 'r',
          refName,
          type,
          start: 5000,
          end: 5400,
          strand: 1,
          [key]: before,
        }),
        11,
      )
      expect(exported).toContain(`/${key}=${after}\n`)
    },
  )

  // rows [start, end, phase] as NCBI's GFF3 gives chloroplast rps12's
  const rps12 = [
    [610, 724, 0],
    [1400, 1631, 1],
    [1000, 1025, 2],
  ] as const
  test.each([
    [
      'in the order the file gives',
      rps12,
      'join(complement(1..114),complement(391..1021))',
      'join(complement(1..114),complement(791..1021),complement(391..415))',
    ],
    [
      'by strand where the file is sorted',
      rps12.toSorted((a, b) => a[0] - b[0]),
      'complement(join(1..114,391..1021))',
      'complement(join(1..114,391..415,791..1021))',
    ],
  ])(
    "GFF3's exception=trans-splicing writes a gene's and its CDS's pieces %s, under INSDC's flag",
    async (_, rows, geneLocation, location) => {
      const exported = await save(
        new SimpleFeature({
          uniqueId: 'gene',
          refName,
          type: 'gene',
          start: 610,
          end: 1631,
          strand: -1,
          subfeatures: [
            ...[
              [610, 724],
              [1000, 1631],
            ].map(([start, end], i) => ({
              uniqueId: `part${i}`,
              refName,
              type: 'gene',
              start: start!,
              end: end!,
              strand: -1,
            })),
            ...rows.map(([start, end, phase], i) => ({
              uniqueId: `cds${i}`,
              refName,
              type: 'CDS',
              start,
              end,
              phase,
              strand: -1,
              exception: 'RNA editing, trans-splicing',
            })),
          ],
        }),
        11,
      )
      const packed = exported.replaceAll(/\s/g, '')
      expect(packed).toContain(`gene${geneLocation}CDS`)
      expect(packed).toContain(`CDS${location}/`)
      expect(exported).toContain('/trans_splicing\n')
      expect(exported).toContain('/exception="RNA editing"\n')
    },
  )

  test("RefSeq GFF3's /transl_except loses its accession and keeps its place", async () => {
    const { exported, after } = await roundTrip(
      locus({
        cdna: sec,
        rows: [['CDS', 6, 24]],
        strand: 1,
        attributes: { transl_except: '(pos:NC_000003.12:23..25,aa:Sec)' },
      }),
    )
    expect(after).toBe('MAUKL*')
    expect(exported).toContain('/transl_except=(pos:13..15,aa:Sec)\n')
  })
})
