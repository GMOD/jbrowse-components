import { parseCigar2Typed } from '@jbrowse/cigar-utils'

import { getModTag } from './getModTag.ts'

function read(tags: Record<string, unknown>, seq = 'CGCG') {
  return {
    get: (field: string) =>
      field === 'seq' ? seq : field === 'tags' ? tags : undefined,
  }
}

function bamLikeRead(tags: Record<string, unknown>, seqLength: number) {
  return {
    getTag: (t: string) => tags[t],
    get: (field: string) => (field === 'seq_length' ? seqLength : undefined),
  }
}

test('MM without MN is taken as is', () => {
  expect(getModTag(read({ MM: 'C+m,0;' }))).toBe('C+m,0;')
})

test('MN matching the sequence length keeps MM', () => {
  expect(getModTag(read({ MM: 'C+m,0;', MN: 4 }))).toBe('C+m,0;')
})

test('MN disagreeing with the sequence length drops MM', () => {
  expect(getModTag(read({ MM: 'C+m,0;', MN: 10 }))).toBeUndefined()
})

test('a read with no SEQ fails the MN check', () => {
  expect(getModTag(read({ MM: 'C+m,0;', MN: 4 }, ''))).toBeUndefined()
})

test('MN as SAM text compares numerically', () => {
  expect(getModTag(read({ Mm: 'C+m,0;', MN: '4' }))).toBe('C+m,0;')
})

test('seq_length answers the check without decoding SEQ', () => {
  expect(getModTag(bamLikeRead({ MM: 'C+m,0;', MN: 4 }, 4))).toBe('C+m,0;')
  expect(getModTag(bamLikeRead({ MM: 'C+m,0;', MN: 5 }, 4))).toBeUndefined()
})

// minimap2 -y copies the whole read's MM onto a hard-clipped supplementary
// record and writes no MN, so MM's deltas count bases SEQ no longer holds.
describe('a read clipped at an end', () => {
  // SAM text and the synteny-like sources carry the CIGAR string, BAM and CRAM
  // the packed one, where building the string costs a walk of every op
  const formats = {
    text: (CIGAR: string, tags: Record<string, unknown>) => ({
      get: (field: string) => ({ seq: 'CGCG', tags, CIGAR })[field],
    }),
    packed: (cigar: string, tags: Record<string, unknown>) => ({
      getTag: (t: string) => tags[t],
      get: (field: string) => {
        if (field === 'CIGAR') {
          throw new Error('built the CIGAR string')
        }
        return { seq_length: 4, NUMERIC_CIGAR: parseCigar2Typed(cigar) }[field]
      },
    }),
  }
  const MM = 'C+m,0;'

  describe.each(['text', 'packed'] as const)('%s CIGAR', format => {
    const read = formats[format]

    test.each(['6H4M', '4M6H', '6H1S3M', '3M1S6H', '6H4M6H'])(
      'MM without MN is dropped on %s',
      cigar => {
        expect(getModTag(read(cigar, { MM }))).toBeUndefined()
      },
    )

    test.each(['4M', '2S2M', '2M2S', '1M2D3M'])(
      'MM without MN is kept on %s',
      cigar => {
        expect(getModTag(read(cigar, { MM }))).toBe(MM)
      },
    )

    test('MN decides for itself on a hard-clipped read', () => {
      expect(getModTag(read('6H4M', { MM, MN: 4 }))).toBe(MM)
      expect(getModTag(read('6H4M', { MM, MN: 10 }))).toBeUndefined()
    })
  })
})
