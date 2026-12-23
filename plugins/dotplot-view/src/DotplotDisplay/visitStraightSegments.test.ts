import {
  CIGAR_D,
  CIGAR_M,
  CIGAR_UNALIGNED,
  parseCigar2,
  visitCigarPairedIndelSegments,
} from '@jbrowse/cigar-utils'

import {
  MAX_JOINT_OFF_LINE_PX,
  MAX_RUN_PX,
  visitStraightSegments,
} from './visitStraightSegments.ts'

interface Zoom {
  bpPerPx0: number
  bpPerPx1: number
  rev1?: number
  rev2?: number
}

interface Segment {
  op: number
  x1: number
  x2: number
  y1: number
  y2: number
}

// in px, from the middle of a genome
function walk(
  visit: typeof visitCigarPairedIndelSegments,
  cigar: string,
  { bpPerPx0, bpPerPx1, rev1 = 1, rev2 = 1 }: Zoom,
) {
  const out: Segment[] = []
  visit(
    parseCigar2(cigar),
    1e9,
    2e9,
    bpPerPx0,
    bpPerPx1,
    rev1,
    rev2,
    (op, bp1Start, bp1End, bp2Start, bp2End) => {
      out.push({
        op,
        x1: (bp1Start - 1e9) / bpPerPx0,
        x2: (bp1End - 1e9) / bpPerPx0,
        y1: (bp2Start - 2e9) / bpPerPx1,
        y2: (bp2End - 2e9) / bpPerPx1,
      })
    },
  )
  return out
}

function distance(x: number, y: number, s: Segment) {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const t = ((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy || 1)
  const along = Math.min(1, Math.max(0, t))
  return Math.hypot(s.x1 + along * dx - x, s.y1 + along * dy - y)
}

// How far the walk's joints lie from the segments that replaced it, the walk
// split among them at the corners both share.
function worstJoint(cigar: string, zoom: Zoom) {
  const walked = walk(visitCigarPairedIndelSegments, cigar, zoom)
  const straight = walk(visitStraightSegments, cigar, zoom)
  let worst = 0
  let k = 0
  for (const s of straight) {
    expect([walked[k]!.x1, walked[k]!.y1]).toEqual([s.x1, s.y1])
    while (walked[k]!.x2 !== s.x2 || walked[k]!.y2 !== s.y2) {
      worst = Math.max(worst, distance(walked[k]!.x2, walked[k]!.y2, s))
      k++
    }
    k++
  }
  expect(k).toBe(walked.length)
  return { worst, walked: walked.length, straight: straight.length }
}

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('matches with small indels either way are one line', () => {
  const cigar = '900M40D900M40I'.repeat(50)
  const zoom = { bpPerPx0: 1000, bpPerPx1: 1000 }
  expect(walk(visitCigarPairedIndelSegments, cigar, zoom)).toHaveLength(51)
  expect(walk(visitStraightSegments, cigar, zoom)).toEqual([
    {
      op: CIGAR_M,
      x1: 0,
      x2: expect.closeTo(92),
      y1: 0,
      y2: expect.closeTo(92),
    },
  ])
})

// Each step turns by far less than the bound, so a test of the newest joint
// alone would run one line across the whole arc.
test('a slow bend is cut wherever a joint would leave the line', () => {
  const cigar = Array.from({ length: 200 }, (_, i) => `1000M${i + 1}D`).join('')
  const zoom = { bpPerPx0: 1000, bpPerPx1: 1000 }
  const { worst, straight, walked } = worstJoint(cigar, zoom)
  expect(worst).toBeLessThanOrEqual(MAX_JOINT_OFF_LINE_PX + 1e-9)
  expect(worst).toBeGreaterThan(MAX_JOINT_OFF_LINE_PX / 2)
  expect(straight).toBeGreaterThan(5)
  expect(straight).toBeLessThan(walked / 5)
})

test('no joint leaves its line, on any walk at any zoom', () => {
  const random = mulberry32(5)
  let joined = 0
  for (let i = 0; i < 100; i++) {
    const cigar = Array.from({ length: 200 }, () => {
      const op = random() < 0.5 ? 'I' : 'D'
      return `${1 + Math.floor(random() * 500)}M${1 + Math.floor(random() ** 8 * 900)}${op}`
    }).join('')
    const zoom = {
      bpPerPx0: 10 ** (random() * 4),
      bpPerPx1: 10 ** (random() * 4),
      rev1: random() < 0.5 ? 1 : -1,
      rev2: random() < 0.5 ? 1 : -1,
    }
    const { worst, straight, walked } = worstJoint(cigar, zoom)
    expect(worst).toBeLessThanOrEqual(MAX_JOINT_OFF_LINE_PX + 1e-6)
    joined += walked - straight
  }
  expect(joined).toBeGreaterThan(1000)
})

test('a rendered indel and an unaligned stretch each end the line', () => {
  const zoom = { bpPerPx0: 10, bpPerPx1: 10 }
  const ops = (cigar: string) =>
    walk(visitStraightSegments, cigar, zoom).map(s => s.op)
  expect(ops('500M500M20D500M500M')).toEqual([CIGAR_M, CIGAR_D, CIGAR_M])
  expect(ops('500M500M600D400I500M')).toEqual([
    CIGAR_M,
    CIGAR_UNALIGNED,
    CIGAR_M,
  ])
})

// A megabase of matches and mismatches at 50 px a base is 50 million px of one
// straight line, which a float32 cannot place to a pixel.
test('a line zoomed far into is cut into lengths a float32 can place', () => {
  const zoom = { bpPerPx0: 1 / 50, bpPerPx1: 1 / 50 }
  const segments = walk(visitStraightSegments, '999=1X'.repeat(1000), zoom)
  const longestOp = Math.hypot(999 * 50, 999 * 50)
  for (const { x1, x2, y1, y2 } of segments) {
    expect(Math.hypot(x2 - x1, y2 - y1)).toBeLessThan(MAX_RUN_PX + longestOp)
  }
  expect(segments[0]!.x1).toBe(0)
  expect(segments.at(-1)!.x2).toBeCloseTo(50e6, 0)
})
