import { isAbortException } from '@jbrowse/core/util/aborting'
import * as io from '@jbrowse/core/util/io'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { MafFeatureSink } from '../util/mafFeatureSink.ts'
import { makeSourceResolver } from '../util/parseAssemblyName.ts'
import {
  readUnderAbort,
  readerOf,
  tafBlockOf,
  tafSliceBlocksOf,
} from '../util/parsedBlocks.fixture.ts'
import { queryBlockSpan } from '../util/taiIndex.ts'
import { readTaiSlice } from '../util/taiSlice.ts'
import BgzipTaffyAdapter from './BgzipTaffyAdapter.ts'
import configSchema from './configSchema.ts'
import {
  filterFirstLineInstructions,
  parseRowInstructions,
} from './rowInstructions.ts'
import { countNonGapBases, parseLineByLine } from './taf.fixture.ts'
import {
  finalizeBlock,
  parseBases,
  parseCoordinatesAndEstablishBlock,
  readTafSlice,
} from './tafParsing.ts'

import type MafFeature from '../MafFeature.ts'

// Test the core parsing logic with sample TAF data
describe('TAF parsing', () => {
  test('parses simple TAF block', () => {
    // Sample TAF data (simplified from real file)
    const tafData = `#taf version:1
ACGT ; i 0 hg38.chr1 100 + 1000 i 1 mm10.chr1 200 + 2000
ACGT
ACGT
`
    const buffer = new TextEncoder().encode(tafData)

    interface RowState {
      sequenceName: string
      start: number
      strand: number
      sequenceLength: number
      seq: string
    }

    const rows: RowState[] = []

    parseLineByLine(buffer, line => {
      if (line && !line.startsWith('#')) {
        const semicolonIndex = line.indexOf(' ; ')
        let basesAndTags: string
        let rowInstructions: string | undefined

        if (semicolonIndex !== -1) {
          basesAndTags = line.slice(0, semicolonIndex)
          rowInstructions = line.slice(semicolonIndex + 3)
        } else {
          basesAndTags = line
          rowInstructions = undefined
        }

        if (rowInstructions) {
          const atIndex = rowInstructions.indexOf(' @')
          const coordPart =
            atIndex !== -1 ? rowInstructions.slice(0, atIndex) : rowInstructions
          const instructions = parseRowInstructions(coordPart)

          for (const ins of instructions) {
            if (ins.type === 'i') {
              rows.splice(ins.row, 0, {
                sequenceName: ins.sequenceName,
                start: ins.start,
                strand: ins.strand,
                sequenceLength: ins.sequenceLength,
                seq: '',
              })
            }
          }
        }

        const basesStr = basesAndTags.trim()
        for (let i = 0; i < basesStr.length; i++) {
          const row = rows[i]
          if (row) {
            row.seq += basesStr[i]
          }
        }
      }
      return undefined
    })

    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      sequenceName: 'hg38.chr1',
      start: 100,
      strand: 1,
      sequenceLength: 1000,
    })
    expect(rows[0]!.seq).toBe('AAA')
    expect(rows[1]).toMatchObject({
      sequenceName: 'mm10.chr1',
      start: 200,
      strand: 1,
      sequenceLength: 2000,
    })
    expect(rows[1]!.seq).toBe('CCC')
  })

  test('handles gap operations', () => {
    const tafData = `#taf version:1
AC ; i 0 hg38.chr1 100 + 1000 i 1 mm10.chr1 200 + 2000
AC
AC ; g 1 50
`
    const buffer = new TextEncoder().encode(tafData)

    interface RowState {
      sequenceName: string
      start: number
      strand: number
      sequenceLength: number
      seq: string
    }

    const rows: RowState[] = []

    parseLineByLine(buffer, line => {
      if (line && !line.startsWith('#')) {
        const semicolonIndex = line.indexOf(' ; ')
        let basesAndTags: string
        let rowInstructions: string | undefined

        if (semicolonIndex !== -1) {
          basesAndTags = line.slice(0, semicolonIndex)
          rowInstructions = line.slice(semicolonIndex + 3)
        } else {
          basesAndTags = line
          rowInstructions = undefined
        }

        if (rowInstructions) {
          const atIndex = rowInstructions.indexOf(' @')
          const coordPart =
            atIndex !== -1 ? rowInstructions.slice(0, atIndex) : rowInstructions
          const instructions = parseRowInstructions(coordPart)

          for (const ins of instructions) {
            if (ins.type === 'i') {
              rows.splice(ins.row, 0, {
                sequenceName: ins.sequenceName,
                start: ins.start,
                strand: ins.strand,
                sequenceLength: ins.sequenceLength,
                seq: '',
              })
            } else if (ins.type === 'g') {
              const row = rows[ins.row]
              if (row) {
                row.start += ins.gapLength
              }
            }
          }
        }

        const basesStr = basesAndTags.trim()
        for (let i = 0; i < basesStr.length; i++) {
          const row = rows[i]
          if (row) {
            row.seq += basesStr[i]
          }
        }
      }
      return undefined
    })

    expect(rows).toHaveLength(2)
    // Row 0 should still have start 100
    expect(rows[0]!.start).toBe(100)
    // Row 1 should have start 200 + 50 = 250 after gap operation
    expect(rows[1]!.start).toBe(250)
  })

  test('handles delete operations', () => {
    const tafData = `#taf version:1
ABC ; i 0 hg38.chr1 100 + 1000 i 1 mm10.chr1 200 + 2000 i 2 rn6.chr1 300 + 3000
ABC
AB ; d 2
`
    const buffer = new TextEncoder().encode(tafData)

    interface RowState {
      sequenceName: string
      start: number
      strand: number
      sequenceLength: number
      seq: string
    }

    const rows: RowState[] = []

    parseLineByLine(buffer, line => {
      if (line && !line.startsWith('#')) {
        const semicolonIndex = line.indexOf(' ; ')
        let basesAndTags: string
        let rowInstructions: string | undefined

        if (semicolonIndex !== -1) {
          basesAndTags = line.slice(0, semicolonIndex)
          rowInstructions = line.slice(semicolonIndex + 3)
        } else {
          basesAndTags = line
          rowInstructions = undefined
        }

        if (rowInstructions) {
          const atIndex = rowInstructions.indexOf(' @')
          const coordPart =
            atIndex !== -1 ? rowInstructions.slice(0, atIndex) : rowInstructions
          const instructions = parseRowInstructions(coordPart)

          for (const ins of instructions) {
            if (ins.type === 'i') {
              rows.splice(ins.row, 0, {
                sequenceName: ins.sequenceName,
                start: ins.start,
                strand: ins.strand,
                sequenceLength: ins.sequenceLength,
                seq: '',
              })
            } else if (ins.type === 'd') {
              rows.splice(ins.row, 1)
            }
          }
        }

        const basesStr = basesAndTags.trim()
        for (let i = 0; i < basesStr.length; i++) {
          const row = rows[i]
          if (row) {
            row.seq += basesStr[i]
          }
        }
      }
      return undefined
    })

    // After delete, should only have 2 rows
    expect(rows).toHaveLength(2)
    expect(rows[0]!.seq).toBe('AAA')
    expect(rows[1]!.seq).toBe('BBB')
  })

  test('calculates non-gap length correctly', () => {
    expect(countNonGapBases('ACGT')).toBe(4)
    expect(countNonGapBases('AC-GT')).toBe(4)
    expect(countNonGapBases('--ACGT--')).toBe(4)
    expect(countNonGapBases('----')).toBe(0)
  })

  test('parses real TAF format from ce10 7-way', () => {
    // Real data from the ce10 chrI TAF file
    const tafData = `#taf version:1 scoring:roast.v3.3
Tt ; i 0 ce10.chrI 3725 + 15072423 i 1 caePb3.Scfld02_18 203084 + 1480539
Cc
TT
TT
TT
TT
AC
GG
TC
`
    const buffer = new TextEncoder().encode(tafData)

    interface RowState {
      sequenceName: string
      start: number
      strand: number
      sequenceLength: number
      seq: string
    }

    const rows: RowState[] = []

    parseLineByLine(buffer, line => {
      if (line && !line.startsWith('#')) {
        const semicolonIndex = line.indexOf(' ; ')
        let basesAndTags: string
        let rowInstructions: string | undefined

        if (semicolonIndex !== -1) {
          basesAndTags = line.slice(0, semicolonIndex)
          rowInstructions = line.slice(semicolonIndex + 3)
        } else {
          basesAndTags = line
          rowInstructions = undefined
        }

        if (rowInstructions) {
          const atIndex = rowInstructions.indexOf(' @')
          const coordPart =
            atIndex !== -1 ? rowInstructions.slice(0, atIndex) : rowInstructions
          const instructions = parseRowInstructions(coordPart)

          for (const ins of instructions) {
            if (ins.type === 'i') {
              rows.splice(ins.row, 0, {
                sequenceName: ins.sequenceName,
                start: ins.start,
                strand: ins.strand,
                sequenceLength: ins.sequenceLength,
                seq: '',
              })
            }
          }
        }

        const basesStr = basesAndTags.trim()
        for (let i = 0; i < basesStr.length; i++) {
          const row = rows[i]
          if (row) {
            row.seq += basesStr[i]
          }
        }
      }
      return undefined
    })

    expect(rows).toHaveLength(2)

    // Row 0: ce10.chrI
    // Column-by-column: Tt, Cc, TT, TT, TT, TT, AC, GG, TC
    // Row 0 gets: T, C, T, T, T, T, A, G, T = "TCTTTAGT"
    expect(rows[0]).toMatchObject({
      sequenceName: 'ce10.chrI',
      start: 3725,
      strand: 1,
      sequenceLength: 15072423,
    })
    expect(rows[0]!.seq).toBe('TCTTTTAGT')

    // Row 1: caePb3.Scfld02_18
    // Row 1 gets: t, c, T, T, T, T, C, G, C = "tcTTTTCGC"
    expect(rows[1]).toMatchObject({
      sequenceName: 'caePb3.Scfld02_18',
      start: 203084,
      strand: 1,
      sequenceLength: 1480539,
    })
    expect(rows[1]!.seq).toBe('tcTTTTCGC')
  })
})

describe('BgzipTaffyAdapter methods', () => {
  const testDecoder = new TextDecoder()

  test('parseBases handles plain format', () => {
    expect(parseBases('ACGT', false)).toBe('ACGT')
    expect(parseBases('acgt', false)).toBe('acgt')
    expect(parseBases('AC-T', false)).toBe('AC-T')
  })

  test('parseBases handles run-length encoded format', () => {
    expect(parseBases('A 3', true)).toBe('AAA')
    expect(parseBases('A 2 T 2', true)).toBe('AATT')
    expect(parseBases('- 3 A 1', true)).toBe('---A')
  })

  // A column is read positionally — `finalizeBlock` takes row `j`'s base from
  // character `j` — so skipping a malformed pair shortened the string and gave
  // every row below it a base belonging to a different species, silently. The
  // analogous misalignment in `parseRowInstructions` already throws.
  test('parseBases throws on a malformed RLE pair rather than dropping it', () => {
    expect(() => parseBases('A 2 T x C 1', true)).toThrow(
      /Malformed run-length-encoded TAF column/,
    )
    expect(() => parseBases('A 2 GG 3', true)).toThrow(
      /Malformed run-length-encoded TAF column/,
    )
    // an odd signal count leaves the last base with no count
    expect(() => parseBases('A 2 T', true)).toThrow(
      /Malformed run-length-encoded TAF column/,
    )
  })

  test('parseCoordinatesAndEstablishBlock creates new block from scratch', () => {
    const instructions = filterFirstLineInstructions(
      parseRowInstructions('s 0 ce10.chrI 100 + 1000 s 1 mm10.chr1 200 + 2000'),
    )

    const block = parseCoordinatesAndEstablishBlock(undefined, instructions)

    expect(block.rows).toHaveLength(2)
    expect(block.rows[0]).toMatchObject({
      sequenceName: 'ce10.chrI',
      start: 100,
      strand: 1,
      sequenceLength: 1000,
    })
    expect(block.rows[1]).toMatchObject({
      sequenceName: 'mm10.chr1',
      start: 200,
      strand: 1,
      sequenceLength: 2000,
    })
  })

  test('parseCoordinatesAndEstablishBlock copies from previous block', () => {
    // First block
    const instructions1 = parseRowInstructions(
      'i 0 ce10.chrI 100 + 1000 i 1 mm10.chr1 200 + 2000',
    )
    const block1 = parseCoordinatesAndEstablishBlock(undefined, instructions1)
    block1.rows[0]!.length = 50
    block1.rows[1]!.length = 50

    // Second block - no instructions, should copy from previous
    const block2 = parseCoordinatesAndEstablishBlock(block1, [])

    expect(block2.rows).toHaveLength(2)
    // Starts should be previous start + previous length
    expect(block2.rows[0]!.start).toBe(150) // 100 + 50
    expect(block2.rows[1]!.start).toBe(250) // 200 + 50
  })

  test('parseCoordinatesAndEstablishBlock handles insert in middle of block', () => {
    // First block with 2 rows
    const instructions1 = parseRowInstructions(
      'i 0 ce10.chrI 100 + 1000 i 1 mm10.chr1 200 + 2000',
    )
    const block1 = parseCoordinatesAndEstablishBlock(undefined, instructions1)
    block1.rows[0]!.length = 10
    block1.rows[1]!.length = 10

    // Second block - insert new row at position 1
    const instructions2 = parseRowInstructions('i 1 rn6.chr1 300 + 3000')
    const block2 = parseCoordinatesAndEstablishBlock(block1, instructions2)

    expect(block2.rows).toHaveLength(3)
    expect(block2.rows[0]!.sequenceName).toBe('ce10.chrI')
    expect(block2.rows[1]!.sequenceName).toBe('rn6.chr1')
    expect(block2.rows[2]!.sequenceName).toBe('mm10.chr1')
  })

  test('parseCoordinatesAndEstablishBlock handles delete', () => {
    // First block with 3 rows
    const instructions1 = parseRowInstructions(
      'i 0 ce10.chrI 100 + 1000 i 1 mm10.chr1 200 + 2000 i 2 rn6.chr1 300 + 3000',
    )
    const block1 = parseCoordinatesAndEstablishBlock(undefined, instructions1)
    for (const r of block1.rows) {
      r.length = 10
    }

    // Second block - delete middle row
    const instructions2 = parseRowInstructions('d 1')
    const block2 = parseCoordinatesAndEstablishBlock(block1, instructions2)

    expect(block2.rows).toHaveLength(2)
    expect(block2.rows[0]!.sequenceName).toBe('ce10.chrI')
    expect(block2.rows[1]!.sequenceName).toBe('rn6.chr1')
  })

  test('parseCoordinatesAndEstablishBlock handles gap', () => {
    const instructions1 = parseRowInstructions(
      'i 0 ce10.chrI 100 + 1000 i 1 mm10.chr1 200 + 2000',
    )
    const block1 = parseCoordinatesAndEstablishBlock(undefined, instructions1)
    block1.rows[0]!.length = 10
    block1.rows[1]!.length = 10

    // Add gap to row 1
    const instructions2 = parseRowInstructions('g 1 50')
    const block2 = parseCoordinatesAndEstablishBlock(block1, instructions2)

    expect(block2.rows[0]!.start).toBe(110) // 100 + 10
    expect(block2.rows[1]!.start).toBe(260) // 200 + 10 + 50 (gap)
  })

  test('finalizeBlock transposes columns to rows', () => {
    const block = {
      rows: [
        {
          sequenceName: 'a',
          start: 0,
          strand: 1,
          sequenceLength: 100,
          bases: '',
          length: 0,
        },
        {
          sequenceName: 'b',
          start: 0,
          strand: 1,
          sequenceLength: 100,
          bases: '',
          length: 0,
        },
      ],
    }

    const columns = ['AC', 'GT', 'AC']

    finalizeBlock(block, columns, testDecoder)

    expect(block.rows[0]!.bases).toBe('AGA') // First char from each column
    expect(block.rows[1]!.bases).toBe('CTC') // Second char from each column
    expect(block.rows[0]!.length).toBe(3)
    expect(block.rows[1]!.length).toBe(3)
  })

  test('finalizeBlock counts non-gap bases correctly', () => {
    const block = {
      rows: [
        {
          sequenceName: 'a',
          start: 0,
          strand: 1,
          sequenceLength: 100,
          bases: '',
          length: 0,
        },
        {
          sequenceName: 'b',
          start: 0,
          strand: 1,
          sequenceLength: 100,
          bases: '',
          length: 0,
        },
      ],
    }

    // Row 0 gets: A, -, A = 2 non-gap
    // Row 1 gets: C, C, C = 3 non-gap
    const columns = ['AC', '-C', 'AC']

    finalizeBlock(block, columns, testDecoder)

    expect(block.rows[0]!.bases).toBe('A-A')
    expect(block.rows[0]!.length).toBe(2)
    expect(block.rows[1]!.bases).toBe('CCC')
    expect(block.rows[1]!.length).toBe(3)
  })
})

describe('blockToFeature', () => {
  // No sample set: signals split on the dot heuristic (`makeSourceResolver`'s
  // other half), which is the discovery path all three adapters share.
  const splitResolve = makeSourceResolver().resolve

  const makeRow = (sequenceName: string, bases: string) => ({
    sequenceName,
    start: 100,
    strand: 1,
    sequenceLength: 1000,
    bases,
    length: bases.replaceAll('-', '').length,
  })

  test('no sampleFilter — all rows included, dot-split', () => {
    const block = {
      rows: [makeRow('hg38.chr1', 'ACGT'), makeRow('mm10.chr2', 'ACGT')],
    }
    const feature = tafBlockOf(block, splitResolve)
    expect(feature).toBeDefined()
    expect(feature!.alignments).toHaveProperty('hg38')
    expect(feature!.alignments).toHaveProperty('mm10')
    expect(feature!.alignments.hg38!.srcRefName).toBe('chr1')
    expect(feature!.alignments.mm10!.srcRefName).toBe('chr2')
  })

  // Discovery (no sampleFilter) used a first-dot split here while MAF-tabix
  // used the version-aware one, so the same haplotype-suffixed genome became a
  // different row — and carried a different `srcRefName` into color-by-source-
  // chromosome and the inversion consensus — depending on file format.
  test('no sampleFilter — a haplotype suffix stays on the sample id', () => {
    const block = {
      rows: [makeRow('hg38.chr1', 'ACGT'), makeRow('HG002.1.chr1', 'ACGT')],
    }
    const aln = tafBlockOf(block, splitResolve)!.alignments
    expect(aln['HG002.1']).toBeDefined()
    expect(aln['HG002.1']!.srcRefName).toBe('chr1')
  })

  // ...but a dotted contig accession is still all chromosome.
  test('no sampleFilter — a dotted contig accession is not read as a version', () => {
    const block = {
      rows: [makeRow('hg38.CM000663.2', 'ACGT')],
    }
    const aln = tafBlockOf(block, splitResolve)!.alignments
    expect(aln.hg38!.srcRefName).toBe('CM000663.2')
  })

  test('sampleFilter with plain names — rows not in filter are dropped', () => {
    const block = {
      rows: [
        makeRow('hg38.chr1', 'ACGT'),
        makeRow('mm10.chr2', 'ACGT'),
        makeRow('panTro6.chr1', 'ACGT'),
      ],
    }
    const filter = new Set(['hg38', 'panTro6'])
    const feature = tafBlockOf(block, makeSourceResolver(filter).resolve)
    expect(feature!.alignments).toHaveProperty('hg38')
    expect(feature!.alignments).toHaveProperty('panTro6')
    expect(feature!.alignments).not.toHaveProperty('mm10')
  })

  test('sampleFilter with haplotype-suffixed names — matchSampleId resolves correctly', () => {
    const block = {
      rows: [
        makeRow('Species1.1.chr3', 'ACGT'),
        makeRow('Species1.2.chr3', 'TGCA'),
        makeRow('Species2.1.chr3', 'ACGT'),
      ],
    }
    const filter = new Set(['Species1.1', 'Species1.2'])
    const feature = tafBlockOf(block, makeSourceResolver(filter).resolve)
    const aln = feature!.alignments
    expect(aln['Species1.1']).toBeDefined()
    expect(aln['Species1.2']).toBeDefined()
    expect(aln['Species2.1']).toBeUndefined()
    expect(aln['Species1.1']!.srcRefName).toBe('chr3')
    expect(aln['Species1.2']!.seq).toBe('TGCA')
  })

  // A pangenome TAF names its rows PanSN (`sample#haplotype#contig`) — what
  // cactus/taffy emit, and what this repo's own E. coli pangenome build writes.
  // Discovery used to take the whole signal as the sample and leave `srcRefName` empty,
  // so every contig became its own row and both the features that key on `srcRefName`
  // (color-by-source-chromosome, the inversion consensus) had nothing to key on.
  test('PanSN rows discover per haplotype, with the contig as chr', () => {
    const block = {
      rows: [
        makeRow('K12#1#chr', 'ACGT'),
        makeRow('HG002#1#chr1', 'ACGT'),
        makeRow('HG002#2#chr1', 'ACGT'),
      ],
    }
    const aln = tafBlockOf(block, splitResolve)!.alignments
    expect(Object.keys(aln)).toEqual(['K12#1', 'HG002#1', 'HG002#2'])
    expect(aln['HG002#1']!.srcRefName).toBe('chr1')
  })

  test('PanSN rows narrow to a configured sample set', () => {
    const block = {
      rows: [makeRow('K12#1#chr', 'ACGT'), makeRow('O157#1#chr', 'TGCA')],
    }
    const aln = tafBlockOf(
      block,
      makeSourceResolver(new Set(['K12#1'])).resolve,
    )!.alignments
    expect(Object.keys(aln)).toEqual(['K12#1'])
    expect(aln['K12#1']!.srcRefName).toBe('chr')
  })

  test('returns undefined for a block with no rows', () => {
    expect(tafBlockOf({ rows: [] }, splitResolve)).toBeUndefined()
  })

  test('ref row drives genomic span (start + length)', () => {
    const block = {
      rows: [makeRow('hg38.chr1', 'AC-GT')],
    }
    const feature = tafBlockOf(block, splitResolve)!
    expect(feature.start).toBe(100)
    expect(feature.end).toBe(104) // 4 non-gap bases
  })
})

describe('BgzipTaffyAdapter integration tests', () => {
  test('adapter can fetch features from celegans chrI.taf.gz', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
        treeLocation: {
          localPath: require.resolve('../../test_data/celegans/ce10.7way.nh'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 3700,
      end: 4000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    const first = featuresArray[0]!
    expect(first.get('refName')).toBe('chrI')
    expect(first.get('start')).toBeGreaterThanOrEqual(0)
    expect(first.get('end')).toBeGreaterThan(first.get('start'))
    expect(first.get('alignments')).toBeDefined()
  })

  // Every read has to go through the plugin manager, which is what finds the
  // internet account a login-gated file needs.
  test('every file it reads is opened through the plugin manager', async () => {
    const pluginManager = {} as ConstructorParameters<
      typeof BgzipTaffyAdapter
    >[2]
    const open = jest.spyOn(io, 'openLocation')
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
        treeLocation: {
          localPath: require.resolve('../../test_data/celegans/ce10.7way.nh'),
          locationType: 'LocalPathLocation',
        },
      }),
      undefined,
      pluginManager,
    )
    await adapter.getSamples()
    await firstValueFrom(
      adapter
        .getFeatures({
          assemblyName: 'ce10',
          refName: 'chrI',
          start: 3700,
          end: 4000,
        })
        .pipe(toArray()),
    )
    expect(open.mock.calls.length).toBeGreaterThanOrEqual(4)
    expect(open.mock.calls.filter(c => c[1] !== pluginManager)).toEqual([])
    open.mockRestore()
  })

  test('adapter returns correct ref names', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const refNames = await adapter.getRefNames()
    expect(refNames).toContain('chrI')
  })

  test('adapter can fetch samples with newick tree', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
        treeLocation: {
          localPath: require.resolve('../../test_data/celegans/ce10.7way.nh'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const result = await adapter.getSamples()

    expect(result.treeNewick).toBeDefined()
  })

  test('adapter can fetch features from a larger region', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 3700,
      end: 50000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    for (const feat of featuresArray) {
      expect(feat.get('alignments')).toBeDefined()
      expect(feat.get('seq')).toBeDefined()
      expect(feat.get('start')).toBeLessThan(feat.get('end'))
    }
  })

  test('adapter fetches the chromosome tail past the last index entry', async () => {
    // chrI's last .tai entry is at start ~15,053,438; a query starting after
    // it and running past the chromosome end exercises the read past the last index entry
    // (read to the end of the file).
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 15_053_500,
      end: 15_200_000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)
    // Features land in the queried tail, not stale earlier blocks.
    expect(Math.max(...featuresArray.map(f => f.get('end')))).toBeGreaterThan(
      15_053_500,
    )
  })

  // The estimate feeds the fetch gate, so it has to track the size of the read
  // `getFeatures` would issue — both now derive it from one `queryBlockSpan`.
  test('getRegionByteSize grows with the region and is 0 off-index', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
    const region = (start: number, end: number) => ({
      assemblyName: 'ce10',
      refName: 'chrI',
      start,
      end,
    })

    const narrow = await adapter.getRegionByteSize([region(3700, 50_000)])
    const wide = await adapter.getRegionByteSize([region(3700, 500_000)])
    expect(narrow).toBeGreaterThan(0)
    expect(wide).toBeGreaterThan(narrow)

    // Several regions accumulate rather than reporting only the last.
    const both = await adapter.getRegionByteSize([
      region(3700, 50_000),
      region(200_000, 300_000),
    ])
    expect(both).toBeGreaterThan(narrow)

    expect(
      await adapter.getRegionByteSize([
        { assemblyName: 'ce10', refName: 'chrNope', start: 0, end: 1000 },
      ]),
    ).toBe(0)

    // Only an unknown chromosome costs nothing. A query landing inside one
    // sparse bracket resolves to a zero-width block span — but the read is
    // still a whole bgzf block, and reporting the span alone had the gate treat
    // it as free. One running past the last entry reads to the end of the file,
    // which costs at least the way to that entry and its block.
    expect(await adapter.getRegionByteSize([region(3700, 4000)])).toBe(65536)
    expect(
      await adapter.getRegionByteSize([region(15_000_000, 15_100_000)]),
    ).toBe(112_063)
  })

  test('adapter returns empty array for region with no data', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'nonexistent',
      start: 0,
      end: 1000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBe(0)
  })

  test('adapter handles single-entry index files (evolverMammals)', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/evolverMammals.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/evolverMammals.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const refNames = await adapter.getRefNames()
    expect(refNames).toContain('Anc0refChr0')

    const features = adapter.getFeatures({
      assemblyName: 'Anc0',
      refName: 'Anc0refChr0',
      start: 0,
      end: 100,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    const first = featuresArray[0]!
    expect(first.get('alignments')).toBeDefined()
    expect(first.get('seq')).toBeDefined()
  })

  test('feature alignments contain expected organism data', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 3700,
      end: 4000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    const first = featuresArray[0]!
    const alignments = first.get('alignments') as Record<string, unknown>

    expect(alignments).toBeDefined()
    expect(typeof alignments).toBe('object')

    const organismNames = Object.keys(alignments)
    expect(organismNames.length).toBeGreaterThan(0)

    const firstOrganism = alignments[organismNames[0]!]
    expect(firstOrganism).toHaveProperty('srcRefName')
    expect(firstOrganism).toHaveProperty('srcStart')
    expect(firstOrganism).toHaveProperty('seq')
  })
})

// Every other MAF adapter passes `opts.signal` into `ObservableCreate`, which
// is what wires a cancel through to the rxjs chain. TAF's didn't, so a pan or
// zoom that rotated the signal left this fetch delivering into a subscriber
// whose result had already been discarded — no error, no cancellation, just work
// nobody was waiting for on the one adapter whose reads are whole bgzf blocks.
describe('BgzipTaffyAdapter honors the signal', () => {
  function tafAdapter() {
    return new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  }
  const region = {
    assemblyName: 'ce10',
    refName: 'chrI',
    start: 3700,
    end: 50_000,
  }

  test('a signal aborted before subscribe errors instead of delivering', async () => {
    const signalController = new AbortController()
    const signal = signalController.signal
    signalController.abort()
    await expect(
      firstValueFrom(
        tafAdapter().getFeatures(region, { signal }).pipe(toArray()),
      ),
    ).rejects.toThrow()
  })

  test('a live signal delivers as before', async () => {
    const signalController = new AbortController()
    const signal = signalController.signal
    const out = await firstValueFrom(
      tafAdapter().getFeatures(region, { signal }).pipe(toArray()),
    )
    expect(out.length).toBeGreaterThan(0)
  })
})

// `readHeader` decides whether the file's bases are run-length encoded. A
// missing `#taf` header legitimately means non-RLE; a failed *read* does not,
// and used to be swallowed into the same answer — which would have taken an RLE
// file's `"A 3 T 2"` for a literal sequence and rendered every base wrong with
// no error anywhere.
describe('BgzipTaffyAdapter RLE detection', () => {
  function tafAdapter(tafGzLocation: unknown) {
    return new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation,
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  }

  test('reads the header of a real (non-RLE) file rather than guessing', async () => {
    const adapter = tafAdapter({
      localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
      locationType: 'LocalPathLocation',
    })
    await expect(adapter.readHeader()).resolves.toBe(false)
    // ...and it got there by reading, not by failing: the same call resolves
    // the whole setup
    await expect(adapter.configure()).resolves.toEqual(
      expect.objectContaining({ runLengthEncodeBases: false }),
    )
  })

  test('surfaces an unreadable file instead of assuming non-RLE', async () => {
    const adapter = tafAdapter({
      localPath: '/nonexistent/missing.taf.gz',
      locationType: 'LocalPathLocation',
    })
    await expect(adapter.readHeader()).rejects.toThrow()
    await expect(adapter.configure()).rejects.toThrow()
  })
})

describe('a TAF block the query does not keep', () => {
  // mm10's second block starts where its first block's two aligned bases end,
  // so the skipped block still has to count them; the read stops at the third
  // block, past the query, and never reaches the fourth's bad opcode
  const taf = [
    'AA ; i 0 hg38.chr1 100 + 1000 i 1 mm10.chr2 50 + 900',
    'A-',
    'AA',
    'CC ; g 0 7',
    'CC',
    'GG ; g 0 10',
    'GG',
    'TT ; x 0',
    'TT',
    '',
  ].join('\n')

  const read = () => {
    const resolved: string[] = []
    const reader = readerOf(token => {
      resolved.push(token)
      return makeSourceResolver().resolve(token)
    })
    const features: MafFeature[] = []
    const sink = new MafFeatureSink('', f => {
      features.push(f)
    })
    const decode = jest.spyOn(TextDecoder.prototype, 'decode')
    readTafSlice(
      { text: taf, blockIdAt: offset => `${offset}` },
      false,
      reader,
      sink,
      (_refSrc, start) => start >= 110 && start < 120,
      (_refSrc, start) => start >= 120,
    )
    const decoded = decode.mock.calls.length
    decode.mockRestore()
    sink.finish()
    return { resolved, features, decoded }
  }

  test('is neither transposed nor row-parsed', () => {
    const { resolved, features, decoded } = read()
    expect(features.map(f => f.get('start'))).toEqual([110])
    expect(decoded).toBe(2)
    expect(resolved.filter(token => token === 'mm10.chr2')).toHaveLength(1)
  })

  test('past the query ends the read', () => {
    expect(read).not.toThrow()
  })

  test('still advances the coordinate chain', () => {
    const { features } = read()
    expect(features[0]!.get('alignments').mm10).toMatchObject({
      srcStart: 52,
      seq: 'CC',
    })
  })
})

// The parse is synchronous, so a cancel is heard at the read's awaits and not
// between blocks.
describe('a cancelled TAF read', () => {
  const adapter = () =>
    new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  const query = {
    assemblyName: 'ce10',
    refName: 'chrI',
    start: 3700,
    end: 50_000,
  }

  test('reads its blocks when nothing aborts', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query)
    expect(error).toBeUndefined()
    expect(ids.length).toBeGreaterThan(0)
  })

  test('rejects an already-aborted signal before parsing a block', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query, 'before')
    expect(isAbortException(error)).toBe(true)
    expect(ids).toEqual([])
  })

  test('rejects a signal aborted during the unzip with no blocks', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query, 'atUnzip')
    expect(isAbortException(error)).toBe(true)
    expect(ids).toEqual([])
  })
})

describe('readTafSlice guards a cut tail', () => {
  const stream = (taf: string) =>
    tafSliceBlocksOf(
      new TextEncoder().encode(taf),
      false,
      makeSourceResolver().resolve,
    )

  const twoBlocks = [
    'AC ; i 0 hg38.chr1 100 + 1000',
    'AC',
    'GT ; s 0 hg38.chr1 102 + 1000',
    'GT',
    '',
  ].join('\n')

  test('keeps every block when the slice ends on a newline', () => {
    const features = stream(twoBlocks)
    expect(features.map(f => [f.start, f.end])).toEqual([
      [100, 102],
      [102, 104],
    ])
    expect(features.map(f => f.seq)).toEqual(['AA', 'GG'])
  })

  // TAF has no block terminator, so the open block is complete only once the
  // next coordinate line arrives. A read bounded by a byte range ends mid-line,
  // which leaves that block short however many columns the cut removed — here
  // it would place a 1bp block where a 2bp one belongs.
  test('drops the open block when the slice ends mid-line', () => {
    expect(stream(twoBlocks.trimEnd()).map(f => [f.start, f.end])).toEqual([
      [100, 102],
    ])
  })

  // A coordinate line cut before its ` ; ` looks like a plain bases line, so
  // `parseBasesColumn` would take `s 0 hg38.chr` for sequence; cut *after* it,
  // the truncated instruction stream reaches `parseRowInstructions`, which
  // throws on an opcode it doesn't know. Neither happens — the line is never
  // read.
  test('never reads a cut coordinate line', () => {
    expect(stream(`${twoBlocks}TT ; s 0 hg38.chr`).map(f => f.start)).toEqual([
      100,
    ])
    expect(() =>
      stream(`${twoBlocks}TT ; s 0 hg38.chr1 104 + 10`),
    ).not.toThrow()
  })

  // taffy also starts a block whose rows are unchanged, and writes the `;` as
  // the line's last character with no instructions after it. HPRC release 2
  // carries two inside the C4 window alone, and against ` ; ` alone they read
  // as bases: the `;` reached `parseBases` as a base with no count, which
  // throws since it stopped skipping malformed pairs, so the whole track
  // failed to load. The block boundary the line states goes with it — without
  // it these four columns are one 4bp block, not two 2bp ones.
  test('reads a coordinate line whose instruction list is empty', () => {
    const rle = [
      'A 1 ; i 0 hg38.chr1 100 + 1000',
      'C 1',
      'G 1  ;',
      'T 1',
      '',
    ].join('\n')
    const features = tafSliceBlocksOf(
      new TextEncoder().encode(rle),
      true,
      makeSourceResolver().resolve,
    )
    expect(features.map(f => [f.start, f.end])).toEqual([
      [100, 102],
      [102, 104],
    ])
    expect(features.map(f => f.seq)).toEqual(['AC', 'GT'])
  })

  test('reads tags on a coordinate line, with or without instructions', () => {
    const taf = [
      'A ; i 0 hg38.chr1 100 + 1000 @ k:v',
      'C ; @ k:v',
      'G @ k:v',
      'T ; g 0 2 @ k:v',
      'A',
      '',
    ].join('\n')
    const features = tafSliceBlocksOf(
      new TextEncoder().encode(taf),
      false,
      makeSourceResolver().resolve,
    )
    expect(features.map(f => [f.start, f.end])).toEqual([
      [100, 101],
      [101, 103],
      [105, 107],
    ])
  })
})

describe('blockToFeature places a minus-strand reference row forward', () => {
  const splitResolve = makeSourceResolver().resolve
  const row = (
    sequenceName: string,
    bases: string,
    strand: number,
    sequenceLength: number,
  ) => ({
    sequenceName,
    start: 1000,
    strand,
    sequenceLength,
    bases,
    length: bases.replaceAll('-', '').length,
  })

  const block = {
    rows: [
      row('hg38.chr1', 'ACGTACGTAC', -1, 2000),
      row('mm10.chr2', 'ACGTACGTAT', 1, 3000),
    ],
  }

  test('flips the span through the reference srcSize', () => {
    const feature = tafBlockOf(block, splitResolve)!
    expect([feature.start, feature.end]).toEqual([990, 1000])
  })

  test('turns the whole block over, not just the coordinate', () => {
    const feature = tafBlockOf(block, splitResolve)!
    expect(feature.seq).toBe('GTACGTACGT')
    expect(feature.alignments.hg38).toMatchObject({ srcStart: 990, strand: 1 })
    expect(feature.alignments.mm10).toMatchObject({
      srcStart: 1990,
      strand: -1,
      seq: 'ATACGTACGT',
    })
  })

  test('carries the reference row source signal for the chromosome filter', () => {
    expect(tafBlockOf(block, splitResolve)!.refSrc).toBe('hg38.chr1')
  })
})

// A query on `ctgA` past its last sparse `.tai` entry is bounded by `ctgB`'s
// first entry, so over a real bgzf read the slice stops where `ctgB` begins
// instead of carrying its blocks, which restart their coordinates and overlap
// the query numerically. The chromosome filter stays as the second line.
//
// It takes a SHORT contig to be reachable, which is why the fixture has one:
// the query has to sit in its contig's last sparse `.tai` interval (entries are
// ~10kb apart in taffy's output).
describe('a query near a short contig end does not take the next contig', () => {
  const adapter = new BgzipTaffyAdapter(
    configSchema.create({
      tafGzLocation: {
        localPath: require.resolve('../../test_data/twoContig.taf.gz'),
        locationType: 'LocalPathLocation',
      },
      taiLocation: {
        localPath: require.resolve('../../test_data/twoContig.taf.gz.tai'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const query = {
    assemblyName: 'sp',
    refName: 'ctgA',
    start: 0,
    end: 4,
  }

  test('the read stops at the next contig first entry', async () => {
    const { index } = await adapter.configure()
    expect([...index.keys()]).toEqual(['ctgA', 'ctgB'])
    const slice = (await readTaiSlice({
      index,
      refName: 'ctgA',
      start: query.start,
      end: query.end,
      location: adapter.getConf('tafGzLocation'),
    }))!
    const decoded = tafSliceBlocksOf(
      new TextEncoder().encode(slice.text),
      false,
      makeSourceResolver().resolve,
    )
    expect(decoded.map(f => f.refSrc)).toEqual(['sp.ctgA'])
  })

  test('only the queried contig is emitted', async () => {
    const features = await firstValueFrom(
      adapter.getFeatures(query).pipe(toArray()),
    )
    expect(
      features.map(
        f => `${f.get('refName')}:${f.get('start')}-${f.get('end')}`,
      ),
    ).toEqual(['ctgA:0-4'])
  })
})

describe('block ids', () => {
  const celegans = new BgzipTaffyAdapter(
    configSchema.create({
      tafGzLocation: {
        localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
        locationType: 'LocalPathLocation',
      },
      taiLocation: {
        localPath: require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const idsOver = async (start: number, end: number) => {
    const features = await firstValueFrom(
      celegans
        .getFeatures({ assemblyName: 'ce10', refName: 'chrI', start, end })
        .pipe(toArray()),
    )
    return features.map(f => `${f.get('start')}-${f.get('end')} ${f.id()}`)
  }

  // TAF starts a block on every row change, so a run of insertion columns
  // split by one is two blocks at one reference position spanning no base.
  test('adjacent insertion-only blocks get distinct ids', () => {
    const taf = [
      'AA ; i 0 hg38.chr1 100 + 1000 i 1 mm10.chr2 50 + 900',
      'AC',
      '-G ; i 2 rn6.chr3 10 + 500',
      '-T',
      '-T ; d 2',
      'GG ; ',
      '',
    ].join('\n')
    const ids = tafSliceBlocksOf(
      new TextEncoder().encode(taf),
      false,
      makeSourceResolver().resolve,
    ).map(f => f.uniqueId)
    expect(ids).toHaveLength(4)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('a block keeps its id across reads from different bgzf blocks', async () => {
    const { index } = await celegans.configure()
    expect(
      [20_000, 45_000].map(
        start => queryBlockSpan(index, 'chrI', start, 60_000)?.startBlock,
      ),
    ).toEqual([62, 15333])
    const wide = await idsOver(20_000, 60_000)
    const narrow = await idsOver(45_000, 60_000)
    expect(narrow.length).toBeGreaterThan(0)
    expect(wide).toEqual(expect.arrayContaining(narrow))
    const ids = wide.map(spanAndId => spanAndId.split(' ')[1])
    expect(new Set(ids).size).toBe(ids.length)
  })
})
