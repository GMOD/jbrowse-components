import { SimpleFeature } from '@jbrowse/core/util'

import {
  MOD_TYPE_SAMPLE_READS,
  extractFeatureArrays,
  facetFieldColorValues,
} from './extractFeatureArrays.ts'
import { layerForTest } from './splitField.fixture.ts'
import { piecesOf } from './splitReadJunctions.ts'

import type { FeatureData } from './webglRpcTypes.ts'
import type { Feature, Region } from '@jbrowse/core/util'

const region: Region = {
  refName: 'ctgA',
  start: 0,
  end: 50000,
  assemblyName: 'volvox',
}

// Shaped after the SyntenyFeature the PAF/PIF adapters emit (see
// comparative-adapters' util.ts): a `mate` naming this block's position in the
// other assembly, a CIGAR string, and no forEachMismatch.
function syntenyFeature(refName: string, mateRefName: string) {
  return new SimpleFeature({
    uniqueId: `${refName}-${mateRefName}`,
    refName,
    start: 100,
    end: 200,
    strand: 1,
    type: 'match',
    CIGAR: '100M',
    mate: {
      refName: mateRefName,
      start: 300,
      end: 400,
      assemblyName: 'volvox_random',
    },
  })
}

function bamRead(nextRef: string, flags?: number) {
  return new SimpleFeature({
    uniqueId: `read-${nextRef}`,
    refName: 'ctgA',
    start: 100,
    end: 200,
    strand: 1,
    next_ref: nextRef,
    flags,
  })
}

const buildFeatureData = (f: Feature): FeatureData => ({
  id: f.id(),
  start: f.get('start'),
  end: f.get('end'),
  flags: 0,
  mapq: 0,
  insertSize: 0,
  pairOrientation: 0,
  strand: f.get('strand') ?? 0,
})

const longRead = new SimpleFeature({
  uniqueId: 'long',
  refName: 'ctgA',
  start: 100,
  end: 200,
  strand: 1,
  CIGAR: '100M50S',
  tags: { SA: 'ctgB,5000,+,100S50M,60,0;' },
})

function extract(features: Feature[], colorField: string) {
  return extractFeatureArrays(features, buildFeatureData, {
    colorField,
    colorValues: facetFieldColorValues(colorField, features),
    showSoftClips: false,
    region,
    perBaseBinBp: 1,
  })
}

describe('mateRefName extraction', () => {
  test('a synteny block reports the refName it aligns to in the other assembly', () => {
    expect(
      extract(
        [syntenyFeature('ctgA', 'ctgB'), syntenyFeature('ctgA', 'ctgC')],
        'mateRefName',
      ).tagColorValues,
    ).toEqual(['ctgB', 'ctgC'])
  })

  test('a BAM read falls back to its mate reference', () => {
    expect(extract([bamRead('ctgB')], 'mateRefName').tagColorValues).toEqual([
      'ctgB',
    ])
  })

  test('a read whose mate is unmapped reports no name', () => {
    expect(
      extract([bamRead('ctgA', 73)], 'mateRefName').tagColorValues,
    ).toEqual([''])
  })

  test('a feature with neither mate nor next_ref reports no name', () => {
    expect(extract([bamRead('')], 'mateRefName').tagColorValues).toEqual([''])
  })

  test('an unpaired split read reports no name', () => {
    expect(extract([longRead], 'mateRefName').tagColorValues).toEqual([''])
  })

  // The channel is shared with tag coloring, so it must stay empty for every
  // other field — a stray value would bake a color over the shader's own.
  test('the channel is empty under other color fields', () => {
    expect(
      extract([syntenyFeature('ctgA', 'ctgB')], 'strand').tagColorValues,
    ).toEqual([])
  })
})

// A field `encoding.color` paints from a value per read is read as a facet keys its
// section, so a path reaches into the feature and a read dimension's name
// paints the dimension's own values rather than an attribute nobody sets.
describe('attribute color extraction', () => {
  test('alignedRefNames paints a split read by every reference it aligns to', () => {
    expect(extract([longRead], 'alignedRefNames').tagColorValues).toEqual([
      'ctgA + ctgB',
    ])
  })

  test("alignedRefNames paints an unsplit mate by its split mate's set", () => {
    const mate = (flags: number, tags?: Record<string, string>) =>
      new SimpleFeature({
        uniqueId: `pair${flags}`,
        refName: 'ctgA',
        start: 100,
        end: 200,
        strand: 1,
        name: 'pair',
        flags,
        CIGAR: tags ? '50M50S' : '100M',
        ...(tags ? { tags } : {}),
      })
    expect(
      extract(
        [mate(0x41), mate(0x81, { SA: 'ctgB,5000,+,50S50M,60,0;' })],
        'alignedRefNames',
      ).tagColorValues,
    ).toEqual(['ctgA + ctgB', 'ctgA + ctgB'])
  })

  test('a path field reads into the feature', () => {
    expect(
      extract([syntenyFeature('ctgA', 'ctgB')], 'mate.assemblyName')
        .tagColorValues,
    ).toEqual(['volvox_random'])
  })

  test('a read dimension paints its facet values', () => {
    expect(
      extract([syntenyFeature('ctgA', 'ctgB'), bamRead('ctgB')], 'mateAssembly')
        .tagColorValues,
    ).toEqual(['volvox_random', ''])
    expect(extract([bamRead('ctgB')], 'split').tagColorValues).toEqual([
      'unsplit',
    ])
  })
})

// The SA tag walk is UNCONDITIONAL, and this is the test that says so.
//
// It was briefly gated on `readConnections !== 'off'` — 18.1ms of tag-block
// scanning over 153,677 reads, for an array the arc computation was believed to
// be the only reader of. It is not: linked reads and the curved connectors
// read the same tags under settings of their own.
//
// What the gate was really worth is the CLONE, and that survives as the
// `undefined` below: structured clone is priced by object count, so a group with
// no SA anywhere ships one value instead of one empty string per read.
describe('SA tags are extracted whatever the display is drawing', () => {
  function splitRead(id: string, sa: string | undefined) {
    return new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      tags: sa === undefined ? {} : { SA: sa },
    })
  }

  const SA = 'ctgB,500,+,50M50S,60,0;'

  test('a read carrying one reports it, with no setting asked about', () => {
    expect(
      extract([splitRead('a', SA), splitRead('b', undefined)], 'strand')
        .suppAlignments,
    ).toEqual([SA, ''])
  })

  // The whole of the optimization, and the deep short-read case: 153,677 reads,
  // not one SA tag between them.
  test('a group with none anywhere ships nothing rather than a string per read', () => {
    expect(
      extract([splitRead('a', undefined), splitRead('b', undefined)], 'strand')
        .suppAlignments,
    ).toBeUndefined()
  })

  // An adapter that is not BAM/CRAM/SAM hands over a plain feature with a CIGAR
  // string, and the junction's read gap is measured from these aligned bases.
  test('a CIGAR-only split read reports its aligned bases as svKind measures them', () => {
    const plain = new SimpleFeature({
      uniqueId: 'plain',
      refName: 'ctgA',
      start: 100,
      end: 160,
      strand: 1,
      CIGAR: '10S40M2I3D8M40S',
      tags: { SA },
    })
    const unsplit = new SimpleFeature({
      uniqueId: 'unsplit',
      refName: 'ctgA',
      start: 100,
      end: 150,
      strand: 1,
      CIGAR: '10S50M',
    })
    const { alignedBases } = extract(
      [plain, unsplit, syntenyFeature('ctgA', 'ctgB')],
      'strand',
    )
    expect([...alignedBases]).toEqual([
      piecesOf(plain, SA)[0]!.alignedBases,
      0,
      0,
    ])
    expect(alignedBases[0]).toBe(50)
  })
})

// A feature with a CIGAR but no forEachMismatch — a PAF/PIF synteny block, or a
// BED of graph alleles read by an AlignmentsTrack — used to contribute no indels
// at all, so an assembly alignment drew as one flat block and its insertions
// were invisible. Locks the contract both of those displays now depend on.
describe('tag sort values', () => {
  const tagged = (HP: string, PS: string) =>
    new SimpleFeature({
      uniqueId: `read-${HP}-${PS}`,
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      tags: { HP, PS },
    })
  const sortedBy = (sortTag: string) =>
    extractFeatureArrays(
      [tagged('1', 'a'), tagged('2', 'b')],
      buildFeatureData,
      {
        colorField: 'tags.HP',
        showSoftClips: false,
        region,
        perBaseBinBp: 1,
        sortTag,
      },
    )

  test('a sort on the color tag shares the color column', () => {
    const { tagColorValues, sortTagValues } = sortedBy('HP')
    expect(tagColorValues).toEqual(['1', '2'])
    expect(sortTagValues).toBe(tagColorValues)
  })

  test('a sort on another tag reads its own', () => {
    const { tagColorValues, sortTagValues } = sortedBy('PS')
    expect(tagColorValues).toEqual(['1', '2'])
    expect(sortTagValues).toEqual(['a', 'b'])
  })
})

describe('CIGAR-only features', () => {
  function alleleFeature(cigar: string) {
    return new SimpleFeature({
      uniqueId: `allele-${cigar}`,
      refName: 'ctgA',
      start: 1000,
      end: 1100,
      strand: 1,
      type: 'match',
      CIGAR: cigar,
    })
  }

  test('an insertion is extracted at its reference position', () => {
    const { insertions } = extract([alleleFeature('2062M63348I')], 'strand')
    expect(insertions).toHaveLength(1)
    expect(insertions[0]!.position).toBe(3062)
    expect(insertions[0]!.length).toBe(63348)
  })

  test('a deletion is extracted as a gap over the reference it skips', () => {
    const { gaps } = extract([alleleFeature('48M3217D')], 'strand')
    expect(gaps).toHaveLength(1)
    expect(gaps[0]!.start).toBe(1048)
    expect(gaps[0]!.end).toBe(4265)
  })

  test('a plain match contributes nothing', () => {
    const { insertions, gaps } = extract([alleleFeature('100M')], 'strand')
    expect(insertions).toHaveLength(0)
    expect(gaps).toHaveLength(0)
  })

  test('a feature with no CIGAR is skipped rather than throwing', () => {
    expect(() => extract([bamRead('')], 'strand')).not.toThrow()
  })
})

// Collapsed introns with padding 0 make each region exactly one exon, so the
// intron touches both edges and overlaps neither; the walk's half-open window
// test dropped it from both and the view drew no junction arc at all
describe('an intron that only touches a region edge', () => {
  const spliced = new SimpleFeature({
    uniqueId: 'spliced',
    refName: 'ctgA',
    start: 100,
    end: 1400,
    strand: 1,
    CIGAR: '100M1000N200M',
  })
  const skipsIn = (start: number, end: number) =>
    extractFeatureArrays([spliced], buildFeatureData, {
      showSoftClips: false,
      region: { refName: 'ctgA', start, end, assemblyName: 'volvox' },
      perBaseBinBp: 1,
    }).gaps.filter(g => g.type === 'skip')

  test.each([
    ['the donor exon', 100, 200],
    ['the acceptor exon', 1200, 1400],
  ])('is still extracted in %s', (_, start, end) => {
    expect(skipsIn(start, end)).toMatchObject([{ start: 200, end: 1200 }])
  })
})

// A pileup not colored by modifications reads MM off a sample of its reads,
// since the menu wants only which types exist; the layer reads every read
describe('modification type detection', () => {
  const reads = (n: number, mmAt: number) =>
    Array.from(
      { length: n },
      (_, i) =>
        new SimpleFeature({
          uniqueId: `r${i}`,
          refName: 'ctgA',
          start: 100 + i,
          end: 200 + i,
          strand: 1,
          CIGAR: '100M',
          tags: i === mmAt ? { MM: 'C+m,0;' } : {},
        }),
    )
  const detected = (features: Feature[], spec?: { field: 'modifications' }) =>
    extractFeatureArrays(features, buildFeatureData, {
      baseLayer: spec && layerForTest(spec),
      showSoftClips: false,
      region,
      perBaseBinBp: 1,
    }).detectedModifications

  test('a type within the sample is found in any color mode', () => {
    expect([...detected(reads(10, 3))]).toEqual(['m'])
  })

  test('outside the layer, reads past the sample are not scanned', () => {
    const past = reads(MOD_TYPE_SAMPLE_READS + 1, MOD_TYPE_SAMPLE_READS)
    expect([...detected(past)]).toEqual([])
    expect([...detected(past, { field: 'modifications' })]).toEqual(['m'])
  })
})

// A read that says it has no clip at either end is not looked up for SA, since
// every record of a chimeric alignment is clipped; one that says nothing is
describe('the SA lookup', () => {
  class Read extends SimpleFeature {
    clipLengthAtStartOfRead = 0
    hasEndClip: boolean | undefined
    constructor(hasEndClip: boolean | undefined) {
      super({
        uniqueId: 'r',
        refName: 'ctgA',
        start: 100,
        end: 200,
        strand: 1,
        tags: { SA: 'ctgB,500,+,50S50M,60,0;' },
      })
      this.hasEndClip = hasEndClip
    }
    forEachMismatch() {}
  }
  const saOf = (read: Read) =>
    extractFeatureArrays([read], buildFeatureData, {
      showSoftClips: false,
      region,
      perBaseBinBp: 1,
    }).suppAlignments

  test.each([
    [true, ['ctgB,500,+,50S50M,60,0;']],
    [undefined, ['ctgB,500,+,50S50M,60,0;']],
    [false, undefined],
  ] as const)('hasEndClip %s', (hasEndClip, expected) => {
    expect(saOf(new Read(hasEndClip))).toEqual(expected)
  })
})
