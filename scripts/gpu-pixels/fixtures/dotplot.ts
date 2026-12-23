import { parseCigar2 } from '../../../packages/cigar-utils/src/mismatchParser.ts'
import * as dotplot from '../../../plugins/dotplot-view/src/DotplotDisplay/shaders/dotplot.generated.ts'
import { visitStraightSegments } from '../../../plugins/dotplot-view/src/DotplotDisplay/visitStraightSegments.ts'
import { CLEAR, abgr, defineFixture, rgba } from '../fixture.ts'

const SIZE = 120
const LINE_WIDTH = 2.5
const ALPHA = 0.5
const BLUE = [40, 90, 200] as const

type Segment = readonly [number, number, number, number]

/** Px from a point to a segment. */
function distance(x: number, y: number, [ax, ay, bx, by]: Segment) {
  const dx = bx - ax
  const dy = by - ay
  const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)
  const along = Math.min(1, Math.max(0, t))
  return Math.hypot(ax + along * dx - x, ay + along * dy - y)
}

// 100 kb of matches with a 40 bp indel every 900 bp, at 1 kb/px across: the
// walk closes a segment about every pixel, each a few hundredths of a pixel off
// the line through both ends.
const cigar = parseCigar2('900M40D900M40I'.repeat(53))
const ALIGNMENTS = [
  { x: 6, y: 20, bpPerPx1: 1050 },
  { x: 18, y: 8, bpPerPx1: 2000 },
]

const segments = ALIGNMENTS.map(({ x, y, bpPerPx1 }) => {
  const out: Segment[] = []
  visitStraightSegments(
    cigar,
    x * 1000,
    y * bpPerPx1,
    1000,
    bpPerPx1,
    1,
    1,
    (_op, x1, x2, y1, y2) => {
      out.push([x1 / 1000, y1 / bpPerPx1, x2 / 1000, y2 / bpPerPx1])
    },
  )
  return out
})
const drawn = segments.flat()
const lines = segments.map((s): Segment => {
  const last = s.at(-1)!
  return [s[0]![0], s[0]![1], last[2], last[3]]
})
const ink = rgba(BLUE, ALPHA)

export default [
  defineFixture({
    name: 'dotplot-cigar-half-opacity',
    slang: 'plugins/dotplot-view/src/DotplotDisplay/shaders/dotplot.slang',
    about:
      'two alignments walked along their CIGARs at half opacity: each is one stroke, blended once',
    mod: dotplot,
    width: SIZE,
    height: SIZE,
    count: drawn.length,
    instances: {
      x1: drawn.map(s => s[0]),
      y1: drawn.map(s => s[1]),
      x2: drawn.map(s => s[2]),
      y2: drawn.map(s => s[3]),
      color: drawn.map(() => abgr(BLUE)),
    },
    uniforms: dpr => ({
      resolution: [SIZE, SIZE] as [number, number],
      scale: [1, 1] as [number, number],
      offset: [0, 0] as [number, number],
      lineWidth: LINE_WIDTH,
      alpha: ALPHA,
      devicePixelRatio: dpr,
    }),
    reference: (x, y) =>
      lines.some(s => distance(x, y, s) <= LINE_WIDTH / 2) ? ink : CLEAR,
    translucent: ALPHA,
    budget: { twice: 0, holes: 0, meanErr: 0.05 },
  }),
]
