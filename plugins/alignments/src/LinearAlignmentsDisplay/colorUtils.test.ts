import { SimpleFeature } from '@jbrowse/core/util'

import { partitionFeatures } from '../shared/groupFeatures.ts'
import {
  CHAIN_SPLIT_SAME_STRAND,
  CHAIN_SPLIT_INVERTED,
  CHAIN_SUPP_PRESENT,
} from '../shared/types.ts'
import {
  getReadColor,
  readColorCategory,
  rgb255,
  rgba255,
  rgbaPrefix255,
} from './colorUtils.ts'
import { makeTestPalette } from './testUtils.ts'

import type { RGBColor } from '../shaders/colors.ts'
import type { ReadColorOpts } from './colorUtils.ts'

// The `readChainHasSupp` bit combinations these cases build, named for what they
// mean rather than spelled as the byte.
const SUPP = CHAIN_SUPP_PRESENT
const SPLIT_INV = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_INVERTED
const SPLIT_DEL = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_SAME_STRAND

// Distinct colors only for the roles these cases assert on, so a mis-mapped
// category resolves to a different (zeroed) color and the test catches it.
function c(n: number): RGBColor {
  return [n / 255, 0, 0]
}
const palette = makeTestPalette({
  colorRevStrand: c(2),
  colorPairLR: c(4),
  colorLongInsert: c(8),
  colorSupplementary: c(10),
})

interface ReadSpec {
  strand?: number
  flags?: number
  mapq?: number
  insertSize?: number
  pairOrientation?: number
  tagColor?: number
  chainHasSupp?: number
  interchrom?: number
}

// One-read data object so each case reads as a single read in isolation.
function makeData(
  spec: ReadSpec,
  insertSizeStats?: { upper: number; lower: number },
) {
  return {
    readStrands: Int8Array.of(spec.strand ?? 1),
    readFlags: Uint16Array.of(spec.flags ?? 0),
    readMapqs: Uint8Array.of(spec.mapq ?? 0),
    readInsertSizes: Float32Array.of(spec.insertSize ?? 0),
    readPairOrientations: Uint8Array.of(spec.pairOrientation ?? 0),
    readFillColors: Uint32Array.of(spec.tagColor ?? 0),
    readChainHasSupp: Uint8Array.of(spec.chainHasSupp ?? 0),
    readInterchrom: Uint8Array.of(spec.interchrom ?? 0),
    insertSizeStats,
  }
}

const stats = { upper: 600, lower: 100 }
const chainOpts: ReadColorOpts = { unit: 'chain' }

describe('readColorCategory', () => {
  test('strand field buckets by read strand', () => {
    expect(readColorCategory(0, makeData({ strand: 1 }), 'strand')).toBe(
      'fwdStrand',
    )
    expect(readColorCategory(0, makeData({ strand: -1 }), 'strand')).toBe(
      'revStrand',
    )
  })

  test('the insert class buckets against thresholds', () => {
    expect(
      readColorCategory(
        0,
        makeData({ insertSize: 700 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('longInsert')
    expect(
      readColorCategory(
        0,
        makeData({ insertSize: 50 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('shortInsert')
    expect(
      readColorCategory(
        0,
        makeData({ insertSize: 300 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('normalInsert')
    // TLEN 0 = unset (single-end / unpaired read). Even in a mixed dataset where
    // stats is defined, it must not read as "short insert" (would paint pink).
    expect(
      readColorCategory(
        0,
        makeData({ insertSize: 0 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('normalInsert')
  })

  test('an abnormal orientation wins over a normal insert, an LR pair takes its insert class', () => {
    const cat = (po: number) =>
      readColorCategory(
        0,
        makeData({ pairOrientation: po, insertSize: 300 }, stats),
        'insertSizeAndOrientation',
      )
    expect(cat(1)).toBe('normalInsert')
    expect(cat(2)).toBe('pairRL')
    expect(cat(3)).toBe('pairRR')
    expect(cat(4)).toBe('pairLL')
  })

  test('a read with no pair orientation that is no split segment takes its insert class', () => {
    // long single reads (po=0, TLEN 0); only split alignments (chained
    // supplementary) show strand coloring, covered below
    for (const strand of [1, -1]) {
      expect(
        readColorCategory(
          0,
          makeData({ pairOrientation: 0, strand }),
          'insertSizeAndOrientation',
        ),
      ).toBe('normalInsert')
    }
  })

  test('insertSizeAndOrientation: abnormal orientation wins, else insert', () => {
    expect(
      readColorCategory(
        0,
        makeData({ pairOrientation: 3, insertSize: 50 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('pairRR')
    expect(
      readColorCategory(
        0,
        makeData({ pairOrientation: 1, insertSize: 50 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('shortInsert')
    // Long insert keeps abnormal orientation
    expect(
      readColorCategory(
        0,
        makeData({ pairOrientation: 2, insertSize: 700 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('pairRL')
    // Normal insert + abnormal orientation paints by orientation
    expect(
      readColorCategory(
        0,
        makeData({ pairOrientation: 2, insertSize: 300 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('pairRL')
    // po=1 (LR) falls through to the insert-size band
    expect(
      readColorCategory(
        0,
        makeData({ pairOrientation: 1, insertSize: 700 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('longInsert')
  })

  test('paired supplementary chains keep their per-field color', () => {
    // chain mode, paired (flags=1) supplementary read: no flat override, so it
    // falls through to the active field and the discordant-pair signal survives
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SUPP, flags: 1, pairOrientation: 3 }),
        'insertSizeAndOrientation',
        chainOpts,
      ),
    ).toBe('pairRR')
    // and a strand field keeps the read's own strand
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SUPP, flags: 1 }),
        'strand',
        chainOpts,
      ),
    ).toBe('fwdStrand')
  })

  test('paired split-inversion chains paint the dedicated split-inversion color', () => {
    // orientation fields: the whole chain reads as an inversion regardless of
    // the concordant pair orientation it inherited (po=1 LR here)
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SPLIT_INV, flags: 1, pairOrientation: 1 }),
        'insertSizeAndOrientation',
        chainOpts,
      ),
    ).toBe('splitInverted')
    expect(
      readColorCategory(
        0,
        makeData(
          { chainHasSupp: SPLIT_INV, flags: 1, pairOrientation: 1 },
          stats,
        ),
        'insertSizeAndOrientation',
        chainOpts,
      ),
    ).toBe('splitInverted')
    // non-orientation fields keep their own coloring (strand here)
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SPLIT_INV, flags: 1, strand: -1 }),
        'strand',
        chainOpts,
      ),
    ).toBe('revStrand')
    // pileup (chain mode off): no chain classification
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SPLIT_INV, flags: 1, pairOrientation: 1 }),
        'insertSizeAndOrientation',
      ),
    ).toBe('normalInsert')
  })

  test('paired split-deletion chains get the deletion bucket', () => {
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SPLIT_DEL, flags: 1, pairOrientation: 1 }),
        'insertSizeAndOrientation',
        chainOpts,
      ),
    ).toBe('splitSameStrand')
    expect(
      readColorCategory(
        0,
        makeData(
          { chainHasSupp: SPLIT_DEL, flags: 1, pairOrientation: 1 },
          stats,
        ),
        'insertSizeAndOrientation',
        chainOpts,
      ),
    ).toBe('splitSameStrand')
    // non-orientation field (strand) keeps its own coloring
    expect(
      readColorCategory(
        0,
        makeData({ chainHasSupp: SPLIT_DEL, flags: 1, strand: -1 }),
        'strand',
        chainOpts,
      ),
    ).toBe('revStrand')
  })

  test('an unpaired split segment paints its own mapping strand', () => {
    for (const strand of [1, -1]) {
      expect(
        readColorCategory(
          0,
          makeData({ chainHasSupp: SUPP, flags: 0, strand }),
          'insertSizeAndOrientation',
          chainOpts,
        ),
      ).toBe(strand === 1 ? 'fwdStrand' : 'revStrand')
    }
  })

  // A paired chain's split bits sit beside the has-supp bit; on an unpaired
  // record they say nothing, and the segment still paints its own strand.
  test('a split bit on an unpaired segment leaves its own strand', () => {
    for (const split of [CHAIN_SPLIT_INVERTED, CHAIN_SPLIT_SAME_STRAND]) {
      expect(
        readColorCategory(
          0,
          makeData({ chainHasSupp: SUPP | split, flags: 0, strand: -1 }),
          'insertSizeAndOrientation',
          chainOpts,
        ),
      ).toBe('revStrand')
    }
  })

  // The strand levels belong to the orientation field in a chain: outside a
  // chain the segment takes its insert class, and under any other field the
  // field's own value.
  test('only the orientation field in a chain paints a segment’s strand', () => {
    const supp = makeData({ chainHasSupp: SUPP, flags: 0, strand: -1 })
    expect(readColorCategory(0, supp, 'insertSizeAndOrientation')).toBe(
      'normalInsert',
    )
    expect(readColorCategory(0, supp, 'normal', chainOpts)).toBe('plain')
    expect(readColorCategory(0, supp, 'mapq', chainOpts)).toBe('mapq')
    expect(
      readColorCategory(0, makeData({ flags: 9 }), 'normal', chainOpts),
    ).toBe('plain')
  })

  test('unmapped mate and inter-chromosomal apply to orientation fields', () => {
    expect(
      readColorCategory(
        0,
        makeData({ flags: 8 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('unmappedMate')
    expect(
      readColorCategory(
        0,
        makeData({ interchrom: 1 }, stats),
        'insertSizeAndOrientation',
      ),
    ).toBe('interchrom')
    // ...but not to the plain strand field
    expect(readColorCategory(0, makeData({ interchrom: 1 }), 'strand')).toBe(
      'fwdStrand',
    )
  })

  // The CPU-baked fields (tag values, chromosome painting) resolve no color
  // for a read the tag is absent from, or a block with no mate. It paints the
  // palette fallback, so it gets its own bucket and the legend can key that
  // neutral instead of leaving it as the one painted color with no entry.
  test('a read with no baked color is its own bucket under the tag field', () => {
    expect(
      readColorCategory(0, makeData({ tagColor: 0xff00ff00 }), 'tag'),
    ).toBe('tag')
    expect(readColorCategory(0, makeData({}), 'tag')).toBe('noTagValue')
  })

  // Before the main thread bakes readFillColors the array is empty, and every
  // read is on the fallback for a different reason — don't report them all as
  // unvalued, which would key a "No HP value" swatch over the whole pileup.
  test('an unbaked (empty) color array is not reported as missing values', () => {
    const data = { ...makeData({}), readFillColors: new Uint32Array(0) }
    expect(readColorCategory(0, data, 'tag')).toBe('tag')
  })
})

describe('getReadColor maps each category to its palette color', () => {
  test('discrete fields paint the bucket color', () => {
    expect(getReadColor(0, makeData({ strand: -1 }), 'strand', palette)).toBe(
      rgb255(palette.colorRevStrand),
    )
    // paired supplementary chain: falls through to the field's color, not a flat
    // supplementary override
    expect(
      getReadColor(
        0,
        makeData({ chainHasSupp: SUPP, flags: 1, strand: -1 }),
        'strand',
        palette,
        chainOpts,
      ),
    ).toBe(rgb255(palette.colorRevStrand))
    expect(
      getReadColor(
        0,
        makeData({ insertSize: 700 }, stats),
        'insertSizeAndOrientation',
        palette,
      ),
    ).toBe(rgb255(palette.colorLongInsert))
  })

  // 255 is "mapping quality unavailable", not a score of 255; on the ramp it
  // would read as a genuine high score.
  test('mapq 255 leaves the ramp for the neutral unavailable swatch', () => {
    const data = makeData({ mapq: 255 })
    expect(readColorCategory(0, data, 'mapq')).toBe('mapqUnavailable')
    expect(getReadColor(0, data, 'mapq', palette)).toBe(
      rgb255(palette.colorPairLR),
    )
  })
})

// The `firstOfPairStrand` COLOR field and the `firstOfPairStrand` GROUPING
// dimension have to answer the same question about the same read: a read painted
// reverse belongs in the reverse section. They used to spell the fragment-strand
// rule twice under a comment promising they matched — this one read `strand`,
// the group key read SAM_FLAG_REVERSE — which agrees on every BAM and disagrees
// on a flagless synteny block. Both now call the shared `firstOfPairStrand`, and
// this pins that end to end rather than trusting the comment.
describe('firstOfPairStrand: color and grouping agree', () => {
  function feat(strand: number, flags: number) {
    return new SimpleFeature({
      uniqueId: 'r',
      refName: 'ctgA',
      start: 0,
      end: 100,
      strand,
      flags,
    })
  }

  test.each([
    ['read1 forward', 1, 0x40],
    ['read1 reverse', -1, 0x40],
    // read2 maps opposite its fragment, so a reverse read2 is a forward fragment
    ['read2 reverse', -1, 0x10 | 0x80],
    ['read2 forward', 1, 0x80],
    // no SAM flags at all: a PAF/synteny block, where the flag read reported
    // every reverse block as a forward fragment
    ['synteny reverse block', -1, 0],
    ['synteny forward block', 1, 0],
  ])('%s', (_label, strand, flags) => {
    const category = readColorCategory(
      0,
      makeData({ strand, flags }),
      'firstOfPairStrand',
    )
    const groups = partitionFeatures([feat(strand, flags)], {
      field: 'firstOfPairStrand',
    })
    expect(groups[0]!.key).toBe(category === 'revStrand' ? '-1' : '1')
  })
})

// `rgbaPrefix255` is `rgba255` split at the alpha so a painter resolving one per
// instance converts one number instead of four. The two spellings have to agree
// byte for byte, and nothing else makes them: the sweep covers the rounding
// boundaries and the alphas a fade actually produces.
describe('rgbaPrefix255 rejoins into rgba255', () => {
  const COLORS: [number, number, number][] = [
    [0, 0, 0],
    [1, 1, 1],
    [0.5, 0.5, 0.5],
    // 0.4980... rounds to 127 and 0.502 to 128, which is where a floor instead
    // of a round would show
    [0.498, 0.502, 0.2],
    [0.2, 0.6039215686274509, 0.8],
  ]
  const ALPHAS = [0, 0.004, 0.25, 0.4000000059604645, 0.5, 0.999, 1]
  test.each(COLORS)('%p through every alpha', (r, g, b) => {
    for (const alpha of ALPHAS) {
      expect(`${rgbaPrefix255([r, g, b])}${alpha})`).toBe(
        rgba255([r, g, b], alpha),
      )
    }
  })
})
