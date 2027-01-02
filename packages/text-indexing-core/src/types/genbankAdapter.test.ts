/**
 * @jest-environment node
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { indexFiles } from '../indexFiles.ts'
import { defaultAttributesToIndex, defaultIndexingPolicy } from '../util.ts'
import { guessAdapterFromFileName } from './common.ts'
import { indexGenbank } from './genbankAdapter.ts'

// a trix .ix input line is `<record id> <word> <word>...`
function loc(line: string) {
  return decodeURIComponent(line.slice(2, line.indexOf('"|"')))
}
function words(line: string) {
  return line.trim().split(' ').slice(1)
}

// an NCBI record, where a gene and its CDS share a /locus_tag, then a Prokka
// one, a CDS with no gene above it and a contig name run into the length, its
// date pushed onto a line of its own as Prokka writes it
const genbank = `LOCUS       NC_002128              92721 bp    DNA     circular CON 28-AUG-2016
VERSION     NC_002128.1
FEATURES             Location/Qualifiers
     source          1..92721
                     /organism="Escherichia coli O157:H7 str. Sakai"
     gene            16612..19608
                     /gene="hlyA"
                     /locus_tag="ECO57_RS28565"
     CDS             16612..19608
                     /gene="hlyA"
                     /locus_tag="ECO57_RS28565"
                     /product="enterohemolysin"
     misc_feature    complement(join(30001..30100,30201..30300))
                     /note="no name to find it by"
ORIGIN
//
LOCUS       NODE_3_length_3306_cov_210.9876543306 bp   DNA linear
21-NOV-2026
FEATURES             Location/Qualifiers
     source          1..3306
     CDS             complement(971..1351)
                     /gene="lsoB"
                     /locus_tag="SPD_00090"
                     /product="Antitoxin LsoB"
//
`

describe('indexGenbank', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'genbank-index-'))
  })
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  async function index(file: string) {
    const results: string[] = await Array.fromAsync(
      indexGenbank({
        config: { trackId: 'gbk' },
        attributesToIndex: defaultAttributesToIndex,
        inLocation: file,
        outDir: tmpDir,
        onStart: () => {},
        onUpdate: () => {},
      }),
    )
    return results.map(line => ({ loc: loc(line), words: words(line) }))
  }

  test('a gene and its CDS are one hit, a Prokka CDS another, under the adapter’s refNames', async () => {
    const file = path.join(tmpDir, 'sakai.gbk')
    fs.writeFileSync(file, genbank)
    expect(await index(file)).toEqual([
      {
        loc: 'NC_002128.1:16612..19608',
        words: ['hlyA', 'ECO57_RS28565'],
      },
      {
        loc: 'NODE_3_length_3306_cov_210.987654:971..1351',
        words: ['lsoB', 'SPD_00090'],
      },
    ])
  })

  test.each(['latin1', 'utf8'] as const)(
    'a name with an accent is found as the track shows it in a %s file',
    async encoding => {
      const file = path.join(tmpDir, 'accent.gbk')
      // the ° is in no feature, and is past what one read of the file returns
      fs.writeFileSync(
        file,
        `${genbank.replaceAll('hlyA', 'ßlac')}COMMENT     ${'x'.repeat(100_000)}37°C\n`,
        encoding,
      )
      expect((await index(file))[0]!.words).toEqual(['ßlac', 'ECO57_RS28565'])
    },
  )

  test('one /gene with no /locus_tag is one hit per copy, its gene and CDS merged where they overlap', async () => {
    const file = path.join(tmpDir, 'plastome.gbk')
    fs.writeFileSync(
      file,
      `LOCUS       plastome                 150000 bp    DNA     circular PLN 01-JAN-2020
FEATURES             Location/Qualifiers
     gene            complement(95000..97000)
                     /gene="ndhB"
     CDS             complement(join(95000..95700,96400..97000))
                     /gene="ndhB"
     gene            140000..142000
                     /gene="ndhB"
     CDS             join(140000..140600,141300..142000)
                     /gene="ndhB"
//
`,
    )
    expect((await index(file)).map(hit => hit.loc)).toEqual([
      'plastome:95000..97000',
      'plastome:140000..142000',
    ])
  })

  test('a join across a circular record’s origin spans it as the adapter places it, and a span on another entry is left out', async () => {
    const file = path.join(tmpDir, 'po157.gbk')
    fs.writeFileSync(
      file,
      `LOCUS       NC_002128              92721 bp    DNA     circular CON 28-AUG-2016
FEATURES             Location/Qualifiers
     CDS             join(92000..92721,1..500)
                     /gene="across"
     CDS             join(100..200,J00194.1:30000..40000)
                     /gene="remote"
//
`,
    )
    expect((await index(file)).map(hit => hit.loc)).toEqual([
      'NC_002128:92000..93221',
      'NC_002128:100..200',
    ])
  })

  // hepatitis B's gene S, whose shortest protein lies wholly past the origin
  test('a CDS past the origin is merged into its gene a lap on', async () => {
    const file = path.join(tmpDir, 'hbv.gbk')
    fs.writeFileSync(
      file,
      `LOCUS       NC_003977               3182 bp    DNA     circular VRL 25-MAR-2021
FEATURES             Location/Qualifiers
     gene            join(2850..3182,1..837)
                     /gene="S"
                     /locus_tag="HBVgp2"
     CDS             join(2850..3182,1..837)
                     /gene="S"
                     /locus_tag="HBVgp2"
     CDS             157..837
                     /gene="S"
                     /locus_tag="HBVgp2"
//
`,
    )
    expect((await index(file)).map(hit => hit.loc)).toEqual([
      'NC_003977:2850..4019',
    ])
  })

  test('a CDS past the origin listed ahead of one that crosses it is found where that one starts', async () => {
    const file = path.join(tmpDir, 'hbv.gbk')
    fs.writeFileSync(
      file,
      `LOCUS       NC_003977               3182 bp    DNA     circular VRL 25-MAR-2021
FEATURES             Location/Qualifiers
     CDS             157..837
                     /gene="S"
     CDS             join(2850..3182,1..837)
                     /gene="S"
//
`,
    )
    expect((await index(file)).map(hit => hit.loc)).toEqual([
      'NC_003977:2850..4019',
    ])
  })

  test('a GenbankAdapter track in a config is indexed, not skipped', async () => {
    const file = path.join(tmpDir, 'sakai.gbk')
    fs.writeFileSync(file, genbank)
    const lines: string[] = await Array.fromAsync(
      indexFiles({
        tracks: [
          {
            trackId: 'gbk',
            adapter: {
              type: 'GenbankAdapter',
              genbankLocation: {
                localPath: file,
                locationType: 'LocalPathLocation',
              },
            },
          },
        ],
        policy: defaultIndexingPolicy,
        outDir: tmpDir,
      }),
    )
    expect(lines.map(words)).toEqual([
      ['hlyA', 'ECO57_RS28565'],
      ['lsoB', 'SPD_00090'],
    ])
  })

  test('text-index --file reads a .gbk as a GenBank track', () => {
    expect(guessAdapterFromFileName('/data/sakai.gbk').adapter).toEqual({
      type: 'GenbankAdapter',
      genbankLocation: {
        localPath: '/data/sakai.gbk',
        locationType: 'LocalPathLocation',
      },
    })
  })
})
