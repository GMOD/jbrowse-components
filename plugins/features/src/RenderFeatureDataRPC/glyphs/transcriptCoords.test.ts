import { transcriptPosition } from '../../LinearBasicDisplay/transcriptPosition.ts'
import { mockDisplayConfig } from '../testUtils.ts'
import { findGlyph } from './findGlyph.ts'
import { transcriptCoords } from './transcriptCoords.ts'

import type { Feature } from '@jbrowse/core/util'

function mockFeature(opts: {
  type: string
  start: number
  end: number
  strand?: number
  exception?: string
  originCut?: 'start' | 'end'
  subfeatures?: Feature[]
}): Feature {
  const { type, start, end, strand = 1, subfeatures = [], ...rest } = opts
  const data: Record<string, unknown> = {
    type,
    start,
    end,
    strand,
    subfeatures,
    ...rest,
  }
  return {
    get: (key: string) => data[key],
    id: () => `${type}-${start}-${end}`,
    toJSON: () => data,
    parent: () => undefined,
  } as unknown as Feature
}

const config = mockDisplayConfig()

function coordsOf(feature: Feature) {
  return transcriptCoords(findGlyph(feature, config)({ feature, config }))
}

function exonsOf(feature: Feature) {
  return coordsOf(feature)?.exons
}

function hgvsAt(feature: Feature, bpPos: number) {
  const coords = coordsOf(feature)
  return coords && transcriptPosition(coords, bpPos)?.hgvs
}

function exonTranscript(strand: number) {
  return mockFeature({
    type: 'mRNA',
    start: 0,
    end: 500,
    strand,
    subfeatures: [
      mockFeature({ type: 'exon', start: 0, end: 100, strand }),
      mockFeature({ type: 'exon', start: 200, end: 300, strand }),
      mockFeature({ type: 'exon', start: 400, end: 500, strand }),
      mockFeature({ type: 'CDS', start: 50, end: 450, strand }),
    ],
  })
}

describe('transcriptCoords', () => {
  it('numbers + strand exons left to right', () => {
    expect(exonsOf(exonTranscript(1))).toEqual([0, 100, 200, 300, 400, 500])
  })

  it('numbers - strand exons from the highest coordinate', () => {
    expect(exonsOf(exonTranscript(-1))).toEqual([400, 500, 200, 300, 0, 100])
  })

  // The coding and untranslated halves of one exon abut, so merging them
  // reconstructs three exons out of the five boxes actually drawn.
  it('merges abutting CDS/UTR rows back into whole exons', () => {
    const transcript = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'five_prime_UTR', start: 0, end: 50 }),
        mockFeature({ type: 'CDS', start: 50, end: 100 }),
        mockFeature({ type: 'CDS', start: 200, end: 300 }),
        mockFeature({ type: 'CDS', start: 400, end: 450 }),
        mockFeature({ type: 'three_prime_UTR', start: 450, end: 500 }),
      ],
    })
    expect(exonsOf(transcript)).toEqual([0, 100, 200, 300, 400, 500])
  })

  // Reported even though "exon 1/1" is worth nothing to show, because the c.
  // coordinate comes off the same walk and is meaningful here.
  it('reports the single exon of an unspliced transcript', () => {
    const transcript = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 100,
      subfeatures: [mockFeature({ type: 'CDS', start: 0, end: 100 })],
    })
    expect(exonsOf(transcript)).toEqual([0, 100])
  })

  // A CDS-only transcript's untranslated overhang is evidenced only by its own
  // bounds, so those cap the outermost exons.
  it('stretches a CDS-only transcript to its own bounds', () => {
    const transcript = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'CDS', start: 50, end: 100 }),
        mockFeature({ type: 'CDS', start: 200, end: 300 }),
        mockFeature({ type: 'CDS', start: 400, end: 450 }),
      ],
    })
    expect(exonsOf(transcript)).toEqual([0, 100, 200, 300, 400, 500])
  })

  // A GFF3 annotates one UTR row and not the other often enough that the
  // reconstruction has to run per side.
  it('stretches to its own bounds on whichever side no row covers', () => {
    const transcript = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'five_prime_UTR', start: 0, end: 50 }),
        mockFeature({ type: 'CDS', start: 50, end: 100 }),
        mockFeature({ type: 'CDS', start: 200, end: 300 }),
        mockFeature({ type: 'CDS', start: 400, end: 450 }),
      ],
    })
    expect(exonsOf(transcript)).toEqual([0, 100, 200, 300, 400, 500])
  })

  // A UTR row spliced across an intron is the only evidence of where the
  // untranslated part runs, so the bounds must NOT bridge it.
  it('leaves a spliced UTR alone rather than bridging it from the bounds', () => {
    const transcript = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'CDS', start: 50, end: 100 }),
        mockFeature({ type: 'CDS', start: 200, end: 300 }),
        mockFeature({ type: 'CDS', start: 400, end: 450 }),
        mockFeature({ type: 'three_prime_UTR', start: 450, end: 500 }),
        mockFeature({ type: 'five_prime_UTR', start: 0, end: 20 }),
        mockFeature({ type: 'five_prime_UTR', start: 30, end: 50 }),
      ],
    })
    expect(exonsOf(transcript)).toEqual([0, 20, 30, 100, 200, 300, 400, 500])
  })

  it('carries the coding extent, and omits it for a non-coding transcript', () => {
    expect(coordsOf(exonTranscript(1))?.coding).toEqual([50, 450])
    const lncRNA = mockFeature({
      type: 'lnc_RNA',
      start: 0,
      end: 300,
      subfeatures: [
        mockFeature({ type: 'exon', start: 0, end: 100 }),
        mockFeature({ type: 'exon', start: 200, end: 300 }),
      ],
    })
    expect(coordsOf(lncRNA)?.coding).toBeUndefined()
  })

  // A match → match_part chain has blocks, not exons, and numbering them would
  // be a lie.
  it('reports nothing for a non-transcript segmented feature', () => {
    const match = mockFeature({
      type: 'match',
      start: 0,
      end: 300,
      subfeatures: [
        mockFeature({ type: 'match_part', start: 0, end: 100 }),
        mockFeature({ type: 'match_part', start: 200, end: 300 }),
      ],
    })
    expect(exonsOf(match)).toBeUndefined()
  })

  it('reports exons for a non-coding transcript that carries exon rows', () => {
    const lncRNA = mockFeature({
      type: 'lnc_RNA',
      start: 0,
      end: 300,
      subfeatures: [
        mockFeature({ type: 'exon', start: 0, end: 100 }),
        mockFeature({ type: 'exon', start: 200, end: 300 }),
      ],
    })
    expect(exonsOf(lncRNA)).toEqual([0, 100, 200, 300])
  })

  it('gives an mRNA with no CDS of its own exon numbers and no n. position', () => {
    const rna = (type: string) =>
      mockFeature({
        type,
        start: 0,
        end: 300,
        subfeatures: [
          mockFeature({ type: 'exon', start: 0, end: 100 }),
          mockFeature({ type: 'exon', start: 200, end: 300 }),
        ],
      })
    const at = (type: string) => transcriptPosition(coordsOf(rna(type))!, 200)
    expect(at('mRNA')).toMatchObject({ exonNumber: 2, hgvs: undefined })
    expect(at('lnc_RNA')).toMatchObject({ exonNumber: 2, hgvs: 'n.101' })
  })

  describe('stop_codon rows, which a GTF writes outside its CDS rows', () => {
    const stop = (strand: number, ...spans: [number, number][]) =>
      spans.map(([start, end]) =>
        mockFeature({ type: 'stop_codon', start, end, strand }),
      )
    const withRows = (strand: number, rows: Feature[]) =>
      mockFeature({
        type: 'transcript',
        start: 0,
        end: 300,
        strand,
        subfeatures: [
          mockFeature({ type: 'exon', start: 0, end: 100, strand }),
          mockFeature({ type: 'exon', start: 200, end: 300, strand }),
          ...rows,
        ],
      })

    it('count as coding on the + strand', () => {
      const t = withRows(1, [
        mockFeature({ type: 'CDS', start: 50, end: 100 }),
        mockFeature({ type: 'CDS', start: 200, end: 210 }),
        ...stop(1, [210, 213]),
      ])
      expect(hgvsAt(t, 212)).toBe('c.63')
      expect(hgvsAt(t, 213)).toBe('c.*1')
    })

    it('count as coding on the - strand', () => {
      const t = withRows(-1, [
        mockFeature({ type: 'CDS', start: 90, end: 100, strand: -1 }),
        mockFeature({ type: 'CDS', start: 200, end: 250, strand: -1 }),
        ...stop(-1, [87, 90]),
      ])
      expect(hgvsAt(t, 249)).toBe('c.1')
      expect(hgvsAt(t, 87)).toBe('c.63')
      expect(hgvsAt(t, 86)).toBe('c.*1')
    })

    it('count as coding when an intron splits the codon', () => {
      const t = withRows(1, [
        mockFeature({ type: 'CDS', start: 50, end: 98 }),
        ...stop(1, [98, 100], [200, 201]),
      ])
      expect(hgvsAt(t, 200)).toBe('c.51')
      expect(hgvsAt(t, 201)).toBe('c.*1')
    })

    it('change nothing where the CDS already holds the stop codon', () => {
      const t = withRows(1, [
        mockFeature({ type: 'CDS', start: 50, end: 100 }),
        mockFeature({ type: 'CDS', start: 200, end: 213 }),
        ...stop(1, [210, 213]),
      ])
      expect(hgvsAt(t, 212)).toBe('c.63')
      expect(hgvsAt(t, 213)).toBe('c.*1')
    })

    it('join the CDS to its UTR where the file has no exon rows', () => {
      const t = mockFeature({
        type: 'transcript',
        start: 0,
        end: 100,
        subfeatures: [
          mockFeature({ type: 'CDS', start: 0, end: 60 }),
          ...stop(1, [60, 63]),
          mockFeature({ type: 'three_prime_UTR', start: 63, end: 100 }),
        ],
      })
      expect(hgvsAt(t, 63)).toBe('c.*1')
    })
  })

  // StringTie writes a `.` strand for a single-exon transcript it cannot orient
  it('reports nothing for a transcript with no strand', () => {
    expect(coordsOf(exonTranscript(0))).toBeUndefined()
  })

  it('reports nothing for a transcript with a part on the other strand', () => {
    const rps12 = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 500,
      strand: -1,
      subfeatures: [
        mockFeature({ type: 'exon', start: 0, end: 100, strand: -1 }),
        mockFeature({ type: 'exon', start: 400, end: 500, strand: 1 }),
      ],
    })
    expect(coordsOf(rps12)).toBeUndefined()
  })

  it('reports nothing for a transcript marked trans-spliced', () => {
    const marked = mockFeature({
      type: 'mRNA',
      start: 0,
      end: 500,
      exception: 'trans-splicing',
      subfeatures: [
        mockFeature({ type: 'exon', start: 0, end: 100 }),
        mockFeature({ type: 'exon', start: 400, end: 500 }),
      ],
    })
    expect(coordsOf(marked)).toBeUndefined()
  })

  it('reports nothing for either piece of a transcript cut at a circular origin', () => {
    const piece = (originCut?: 'start' | 'end') =>
      mockFeature({
        type: 'mRNA',
        start: 0,
        end: 100,
        originCut,
        subfeatures: [mockFeature({ type: 'CDS', start: 0, end: 100 })],
      })
    expect(coordsOf(piece())).toBeDefined()
    expect(coordsOf(piece('end'))).toBeUndefined()
    expect(coordsOf(piece('start'))).toBeUndefined()
  })
})
