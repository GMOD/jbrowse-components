import { SvgCanvas } from '@jbrowse/core/util/SvgCanvas'
import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'

import {
  CATEGORY_MARK_HEIGHT_PX,
  MIN_CATEGORY_MARK_WIDTH_PX,
  MIN_OFFSCREEN_MATE_WIDTH_PX,
  OFFSCREEN_MATE_HEIGHT_PX,
  drawOffscreenMates,
  offscreenMateAt,
} from './drawOffscreenMates.ts'

import type { OffscreenMateData } from '../LinearSyntenyRPC/collectOffscreenMates.ts'
import type {
  OffscreenMateContext,
  OffscreenMateDataset,
  OffscreenMateLane,
  OffscreenMatePaint,
} from './drawOffscreenMates.ts'

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

// One char is 6px wide here, which is enough to make "does the label fit"
// deterministic without a real text engine.
const CHAR_PX = 6

// What a label reaches above its baseline, which is what the row budget reserves
// — the same 10px-font approximation `labelBaselines` works from.
const LABEL_ASCENT_PX = 8

function fakeCtx() {
  const rects: Rect[] = []
  // The same rects grouped by the style each fill() was made under, which is
  // what says whether marks of one color went down as one path
  const fills: { style: OffscreenMateContext['fillStyle']; rects: Rect[] }[] =
    []
  const texts: { text: string; x: number; y: number }[] = []
  const strokes: { text: string; x: number; y: number }[] = []
  // Recorded on fill(), not on rect(), so a path built and never filled records
  // nothing — which is the whole failure mode of drawing the strip as one path.
  let pending: Rect[] = []
  const ctx: OffscreenMateContext = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textBaseline: 'alphabetic',
    lineWidth: 0,
    lineJoin: 'miter',
    beginPath() {
      pending = []
    },
    rect(x: number, y: number, w: number, h: number) {
      pending.push({ x, y, w, h })
    },
    fill() {
      rects.push(...pending)
      fills.push({ style: ctx.fillStyle, rects: pending })
      pending = []
    },
    stroke() {},
    fillText(text: string, x: number, y: number) {
      texts.push({ text, x, y })
    },
    strokeText(text: string, x: number, y: number) {
      strokes.push({ text, x, y })
    },
    measureText(text: string) {
      return { width: text.length * CHAR_PX }
    },
  }
  return {
    rects,
    fills,
    texts,
    strokes,
    ctx,
  }
}

// `contigBp` is what the contig carries over the whole fetch, which the
// per-contig floor reads: it defaults to the spans handed in, and a test whose
// subject is one sliver of a real block passes the block's own total.
function data(
  spans: [number, number][],
  names: string[] = spans.map(() => 'other'),
  mates: [number, number][] = spans,
  contigBp?: number,
): OffscreenMateData {
  const dict = [...new Set(names)]
  return {
    mateRefNameDict: dict,
    counts: Uint32Array.from(dict, () => spans.length),
    alignedBp: Float64Array.from(dict, name =>
      contigBp === undefined
        ? spans.reduce(
            (sum, s, i) => (names[i] === name ? sum + (s[1] - s[0]) : sum),
            0,
          )
        : contigBp,
    ),
    starts: Float64Array.from(spans.map(s => s[0])),
    ends: Float64Array.from(spans.map(s => s[1])),
    mateRefNameIds: Uint32Array.from(names, n => dict.indexOf(n)),
    // unclamped here, since these spans are already inside their region — what
    // the two measure differently is `collectOffscreenMates`'s own test
    lengths: Float32Array.from(spans.map(s => s[1] - s[0])),
    // the mate's own coordinates, which these tests only need to be parallel
    // and ordered — where a click lands is `offscreenMateAt`'s own test
    mateStarts: Float64Array.from(mates.map(s => s[0])),
    mateEnds: Float64Array.from(mates.map(s => s[1])),
  }
}

// Lane, band and colors in one object: every lane in these tests is drawn in the
// band it is hit-tested against, and `offscreenMateAt` takes the union of the
// two anyway.
const params = {
  bpPerPx: 10,
  offsetPx: 0,
  width: 100,
  height: 50,
  side: 'top' as const,
  mateBand: { lo: -Infinity, hi: Infinity },
  markColor: 'red',
  labelColor: 'blue',
  haloColor: 'white',
}

// The band is the drawing unit, so the entry point takes every lane at once.
// Overrides split the way the two arguments do: the ruler and the axis per lane,
// the box and the colors per band.
function draw(
  ctx: OffscreenMateContext,
  lanes: (Partial<OffscreenMateLane> & { datasets: OffscreenMateDataset[] })[],
  over: Partial<OffscreenMateLane & OffscreenMatePaint> = {},
) {
  drawOffscreenMates(
    ctx,
    lanes.map(lane => ({ ...params, ...over, ...lane })),
    { ...params, ...over },
  )
}

test('a mark sits on the query axis at the alignment position', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 400]])] }])
  expect(rects).toEqual([{ x: 10, y: 0, w: 30, h: OFFSCREEN_MATE_HEIGHT_PX }])
})

// The whole risk in the feature: a mark spanning the band asserts an alignment
// to whatever sits directly under it, which is what these do NOT know.
test('a mark stops well short of the far row', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 400]])] }])
  expect(rects[0]!.h).toBeLessThan(params.height / 2)
})

test('and takes at most a third of a band too short for its full height', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 400]])] }], { height: 9 })
  expect(rects[0]!.h).toBe(3)
})

test('the pan offset moves it, as it moves a ribbon', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ offsetPx: 5, datasets: [data([[100, 400]])] }])
  expect(rects[0]!.x).toBe(5)
})

// One anchor at the edge of a block that is 100kb in total: the block earns the
// strip, and its smallest piece is drawn where it is rather than nowhere.
test('a sub-pixel alignment is still a mark', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 101]], undefined, undefined, 100_000)] }])
  expect(rects[0]!.w).toBe(MIN_OFFSCREEN_MATE_WIDTH_PX)
})

// ...but the contig it belongs to has to be worth the ink. Every mark is at
// least 1.5px however small its alignment, so a contig with a couple of stray
// anchors draws as much as one with a block, and at a wide enough window that
// is the whole strip. The floor is in PIXELS, so it lifts with the window.
test('a contig whose sequence is worth less than a mark draws none', () => {
  const { ctx, rects } = fakeCtx()
  // 30bp of contig at 10bp/px is 3px of sequence under a 4px floor
  draw(ctx, [{ datasets: [data([[100, 130]], ['ctgB'])] }])
  expect(rects).toEqual([])
})

// ...and comes back on the way in, which is where there is room for it: the
// same 30bp against a tenth of the bp per pixel is 30px of sequence.
test('...and draws them again once the window is narrow enough', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ bpPerPx: 1, datasets: [data([[100, 130]], ['ctgB'])] }], {
    width: 1000,
  })
  expect(rects).toHaveLength(1)
})

// The floor is per contig, not per dataset: two tracks, or the worker's marks
// and the band's, can each hold 3px of one contig, which the tooltip sums to 6.
test('a contig split across datasets is floored on its sum', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [
    {
      datasets: [data([[100, 130]], ['ctgB']), data([[300, 330]], ['ctgB'])],
    },
  ])
  expect(rects).toHaveLength(2)
})

// The strong contig in the same lane is untouched by its neighbour's fate.
test('...while a contig that earns it keeps its marks at that window', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [
    {
      datasets: [
        data(
          [
            [100, 130],
            [200, 800],
          ],
          ['ctgB', 'ctgC'],
        ),
      ],
    },
  ])
  expect(rects).toHaveLength(1)
  expect(rects[0]!.x).toBe(20)
})

test('one off each side of the window is skipped, the one between is not', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [
    {
      datasets: [
        data([
          [0, 50],
          [400, 500],
          [20000, 20100],
        ]),
      ],
    },
  ])
  expect(rects).toHaveLength(2)
  expect(rects.map(r => r.x)).toEqual([0, 40])
})

test('nothing to say draws nothing', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [data([])] }])
  expect(rects).toHaveLength(0)
})

test('a collapsed band draws nothing rather than a zero-height row', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 400]])] }], { height: 0 })
  expect(rects).toHaveLength(0)
})

// The marks are the background and the labels are the finding, so the greys are
// not the same grey: a strip at full `text.secondary` read as the loudest thing
// in a band of 0.2-alpha ribbons.
test('the marks are painted fainter than the names over them', () => {
  const styles: string[] = []
  const { ctx } = fakeCtx()
  const spy = new Proxy(ctx, {
    set(target, prop, value: unknown) {
      if (prop === 'fillStyle') {
        styles.push(`${value}`)
      }
      return Reflect.set(target, prop, value)
    },
  })
  draw(spy, [{ datasets: [data([[0, 1000]], ['ctgB'])] }], { width: 1000 })
  expect(styles).toEqual([params.markColor, params.labelColor])
})

// Both lanes want the same rows whenever their stretches cover the same pixels,
// which on a band this short is more rows than there are. Ordered by x alone the
// top strip took every one of them and the bottom strip's marks were never
// named at all, at any zoom.
test('a short band names both strips rather than all of one', () => {
  const { ctx, texts } = fakeCtx()
  const wide = (name: string) => data([[0, 10000]], [name])
  draw(
    ctx,
    [
      { datasets: [wide('q1'), wide('q2'), wide('q3')] },
      { side: 'bottom', datasets: [wide('t1'), wide('t2'), wide('t3')] },
    ],
    { width: 1000, height: 50 },
  )
  const named = texts.map(t => t.text)
  expect(named.some(n => n.startsWith('q'))).toBe(true)
  expect(named.some(n => n.startsWith('t'))).toBe(true)
})

test('a mark wide enough carries the contig it points at', () => {
  const { ctx, texts } = fakeCtx()
  draw(ctx, [{ datasets: [data([[0, 1000]], ['ctgB'])] }])
  expect(texts).toEqual([{ text: 'ctgB', x: 38, y: 16 }])
})

// A NAME MAY OVERHANG THE MARKS IT NAMES. Containing it inside the stretch
// dropped a chromosome's worth of alignments for a name a few pixels too long,
// and it ran before the strongest-first sort, so the contest never saw them.
// What a reader reads is the marks under a name's centre, which is already true
// of two names a row apart.
test('a stretch narrower than its name carries it anyway', () => {
  const { ctx, rects, texts } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 300]], ['ctgB'])] }])
  expect(rects).toHaveLength(1)
  // 20px of marks under a 24px name, centred on them
  expect(texts).toEqual([{ text: 'ctgB', x: 8, y: 16 }])
})

// ...to a point: past half the name the middle of it is over marks that are not
// its own, and the name stops meaning the thing under it.
test('a mark under half the name goes unlabelled, and still drawn', () => {
  const { ctx, rects, texts } = fakeCtx()
  draw(ctx, [{ datasets: [data([[100, 200]], ['ctgB'])] }])
  expect(rects).toHaveLength(1)
  expect(texts).toEqual([])
})

// The overhang is the only thing that can leave the window, and a name drawn
// past the edge is a name nobody reads.
test('an overhanging name stays inside the window', () => {
  const left = fakeCtx()
  draw(left.ctx, [{ datasets: [data([[0, 200]], ['ctgB'])] }])
  expect(left.texts).toEqual([{ text: 'ctgB', x: 0, y: 16 }])

  const right = fakeCtx()
  draw(right.ctx, [{ datasets: [data([[800, 1000]], ['ctgB'])] }])
  expect(right.texts).toEqual([{ text: 'ctgB', x: 76, y: 16 }])
})

// Overhanging names are what collide now, so the box a placed name holds is the
// TEXT, not the stretch it names: two stretches that do not touch can still
// want the same pixels.
test('two overhangs that meet take a row each', () => {
  const { ctx, texts } = fakeCtx()
  draw(ctx, [
    {
      datasets: [
        data(
          [
            [100, 300],
            [350, 550],
          ],
          ['ctgB', 'ctgC'],
        ),
      ],
    },
  ])
  expect(texts.map(t => t.text)).toEqual(['ctgB', 'ctgC'])
  expect(texts.map(t => t.y)).toEqual([16, 28])
})

test('a run of marks to one contig says its name once, not per mark', () => {
  const { ctx, texts } = fakeCtx()
  draw(ctx, [
    {
      datasets: [
        data(
          [
            [0, 1000],
            [1000, 2000],
          ],
          ['ctgB', 'ctgB'],
        ),
      ],
    },
  ])
  expect(texts).toHaveLength(1)
})

// Zooming into a block is enough to reach this: the stretch then runs past both
// edges, its own midpoint is off screen, and the contig the whole window maps to
// was the one contig never named. The fit test read that off-screen width too,
// so the label passed it and drew where nothing could show it.
test('a stretch wider than the window is named inside the window', () => {
  const { ctx, texts } = fakeCtx()
  draw(ctx, [{ datasets: [data([[0, 100000]], ['ctgB'])] }])
  expect(texts).toHaveLength(1)
  expect(texts[0]!.x).toBeGreaterThanOrEqual(0)
  expect(texts[0]!.x + 'ctgB'.length * CHAR_PX).toBeLessThanOrEqual(
    params.width,
  )
})

// One edge is the same bug: a stretch starting off the left is centred left of
// where the reader can see, by half of whatever fell off.
test('a stretch running off one edge is named over the part in view', () => {
  const { ctx, texts } = fakeCtx()
  draw(ctx, [{ offsetPx: 50, datasets: [data([[0, 1000]], ['ctgB'])] }])
  // 0..1000bp at 10bp/px panned 50px is -50..50, so the visible half is 0..50
  expect(texts).toEqual([{ text: 'ctgB', x: 13, y: 16 }])
})

// ...and the fit test is asked about the same part, so a stretch with only a
// sliver in view goes unlabelled rather than carrying a name wider than it.
test('a stretch with only a sliver in view goes unlabelled', () => {
  const { ctx, rects, texts } = fakeCtx()
  draw(ctx, [{ offsetPx: 95, datasets: [data([[0, 1000]], ['ctgB'])] }])
  expect(rects).toHaveLength(1)
  expect(texts).toEqual([])
})

test('the hit test answers the contig under the pointer', () => {
  const layout = { ...params, datasets: [data([[100, 400]], ['ctgB'])] }
  expect(offscreenMateAt(layout, 20, 3)?.refName).toBe('ctgB')
})

// Draw and hit test read one layout, so this is the shape the bug cannot take —
// pinned anyway, because a second code path here is the obvious "optimization".
test('every drawn mark is hittable at its own left edge', () => {
  const { ctx, rects } = fakeCtx()
  const layout = {
    ...params,
    datasets: [
      data(
        [
          [0, 200],
          [400, 900],
        ],
        ['ctgB', 'ctgC'],
      ),
    ],
  }
  draw(ctx, [layout])
  expect(rects).toHaveLength(2)
  for (const r of rects) {
    expect(offscreenMateAt(layout, r.x + 0.5, 1)).toBeDefined()
  }
})

test('below the mark is not a hit, which is where the ribbons are', () => {
  const layout = { ...params, datasets: [data([[100, 400]], ['ctgB'])] }
  expect(
    offscreenMateAt(layout, 20, OFFSCREEN_MATE_HEIGHT_PX + 1),
  ).toBeUndefined()
})

// ...and it answers that without looking at one. The strip is a few pixels of a
// band ~100 tall, so nearly every pointer position asked about is below it, and
// this runs ahead of the ribbon pick on every hover frame. Laying out the level
// first to answer "no" made a hover cost 6.4ms on a 50k-mark level; the
// rejection is what makes it independent of how much the level fetched, and it
// is a property a rewrite loses while every other test here stays green.
test('a hover below the strip reads no alignment at all', () => {
  const only = data([[100, 400]], ['ctgB'])
  let reads = 0
  const watched = {
    ...params,
    datasets: [
      {
        ...only,
        starts: new Proxy(only.starts, {
          get(target, prop) {
            if (typeof prop === 'string' && /^\d+$/.test(prop)) {
              reads++
            }
            return (target as unknown as Record<string, unknown>)[
              prop as string
            ]
          },
        }),
      },
    ],
  }
  expect(
    offscreenMateAt(watched, 20, OFFSCREEN_MATE_HEIGHT_PX + 1),
  ).toBeUndefined()
  expect(reads).toBe(0)
  // and the counter counts, so the zero above is a fact rather than a broken probe
  offscreenMateAt(watched, 20, 3)
  expect(reads).toBeGreaterThan(0)
})

test('beside every mark is not a hit', () => {
  const layout = { ...params, datasets: [data([[100, 400]], ['ctgB'])] }
  expect(offscreenMateAt(layout, 60, 3)).toBeUndefined()
})

// Overlapping marks composite into one grey, so nothing is literally on top:
// a reader pointing at a column of stacked marks is asking about the block in
// it, not about the scrap that landed on the same pixel. The alignment the
// answer names is the longest one under the pointer, whichever order the
// anchors arrived in.
test('where two overlap, the hit is the longer alignment', () => {
  const overlap = (names: string[]) => ({
    ...params,
    datasets: [
      data(
        [
          [100, 400],
          [150, 350],
        ],
        names,
      ),
    ],
  })
  expect(offscreenMateAt(overlap(['ctgB', 'ctgC']), 20, 3)?.refName).toBe(
    'ctgB',
  )
  expect(offscreenMateAt(overlap(['ctgC', 'ctgB']), 20, 3)?.refName).toBe(
    'ctgC',
  )
})

// The merge is per stretch, not per contig: grape chr5 syntenic to two separate
// peach segments is two things a reader wants pointed at, not one.
test('one contig in two separate places is named in both', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [
      {
        datasets: [
          data(
            [
              [0, 1000],
              [8000, 9000],
            ],
            ['ctgB', 'ctgB'],
          ),
        ],
      },
    ],
    { width: 1000 },
  )
  expect(texts.map(t => t.x)).toEqual([38, 838])
})

// Draw order is the adapter's, which says nothing about position, so the merge
// sorts before it walks. Same two stretches, handed over back to front.
test('the stretches are found whatever order the anchors arrived in', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [
      {
        datasets: [
          data(
            [
              [8000, 9000],
              [0, 1000],
            ],
            ['ctgB', 'ctgB'],
          ),
        ],
      },
    ],
    { width: 1000 },
  )
  expect(texts.map(t => t.x)).toEqual([38, 838])
})

// Grey-on-anything: the label sits below the mark, over whatever the renderer
// painted. Without the halo it is legible on a white band and invisible on a
// pale ribbon, which is the state every fixture here is in — so this pins the
// stroke rather than trusting the picture.
test('a label is haloed before it is filled', () => {
  const { ctx, texts, strokes } = fakeCtx()
  draw(ctx, [{ datasets: [data([[0, 1000]], ['ctgB'])] }])
  expect(strokes).toEqual(texts)
  expect(strokes).toHaveLength(1)
})

// The export runs this same function against SvgCanvas rather than a real
// context, which is the first draw path in the repo to call `ctx.measureText`
// (see SvgCanvas's own note on it) — so a missing method here is a figure with
// no marks in it, and nothing else would report that.
test('the same draw emits marks and labels through SvgCanvas', () => {
  const svg = new SvgCanvas()
  drawOffscreenMates(
    svg,
    [{ ...params, width: 1000, datasets: [data([[0, 1000]], ['ctgB'])] }],
    params,
  )
  const out = svg.getSerializedSvg()
  // one path for the whole strip, not a <rect> per alignment
  expect(out).toContain('<path')
  expect(out).not.toContain('<rect')
  // haloed: the stroked copy under the filled one, as on screen
  expect(out.match(/<text/g)).toHaveLength(2)
  expect(out).toContain('ctgB')
})

// SvgCanvas measures off an advance table, and the label merge, fit and
// centring all turn on the width, so the export takes the measurer the screen
// used rather than the context's own.
test('a measure passed in decides the SvgCanvas labels, not the table', () => {
  const svg = new SvgCanvas()
  drawOffscreenMates(
    svg,
    [{ ...params, width: 1000, datasets: [data([[0, 1000]], ['ctgB'])] }],
    { ...params, measure: () => 5000 },
  )
  expect(svg.getSerializedSvg()).not.toContain('<text')
})

// The case the whole feature exists for is one query segment with SEVERAL
// counterparts — peach chr1 has about three grape chromosomes over each of its
// segments — so those stretches cover the same pixels by construction. On one
// baseline they land within a few pixels of each other and the last one's halo
// erases the two before it, which is a figure naming one contig where three
// apply, with nothing to say two are missing.
function interleaved(contigs: string[], n = 300) {
  const spans: [number, number][] = []
  const names: string[] = []
  for (let i = 0; i < n; i++) {
    spans.push([i * 1000, i * 1000 + 900])
    names.push(contigs[i % contigs.length]!)
  }
  return data(spans, names)
}

test('three contigs over one stretch are named on three rows, not one', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [{ bpPerPx: 300, datasets: [interleaved(['ctgAAA', 'ctgBBB', 'ctgCCC'])] }],
    { width: 1500, height: 100 },
  )
  expect(texts.map(t => t.text).sort()).toEqual(['ctgAAA', 'ctgBBB', 'ctgCCC'])
  expect(new Set(texts.map(t => t.y)).size).toBe(3)
})

// ...and a fourth has nowhere left to go, so it is dropped rather than drawn
// over a name already there.
test('a stretch with no free row goes unlabelled', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [
      {
        bpPerPx: 300,
        datasets: [interleaved(['ctgAAA', 'ctgBBB', 'ctgCCC', 'ctgDDD'])],
      },
    ],
    { width: 1500, height: 100 },
  )
  expect(texts).toHaveLength(3)
  const boxes = texts.map(t => ({ ...t, w: t.text.length * CHAR_PX }))
  for (const a of boxes) {
    for (const b of boxes) {
      if (a !== b && a.y === b.y) {
        expect(a.x >= b.x + b.w || b.x >= a.x + a.w).toBe(true)
      }
    }
  }
})

// WHICH THREE, once more stretches want a row than the band has rows. Taken
// left to right the answer was whichever sat furthest left, so at
// whole-genome zoom a single scrap of an alignment outranked the chromosome
// most of the window aligns to. These four cover the same pixels and arrive
// weakest first, so arrival order and length order disagree on every one.
test('when the rows run out, the strongest stretches take them', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [
      {
        datasets: [
          data(
            [
              [2000, 8000],
              [0, 10000],
              [0, 10000],
              [1000, 9000],
              [0, 10000],
              [1000, 9000],
              [2000, 8000],
            ],
            [
              'ctgDDD',
              'ctgCCC',
              'ctgBBB',
              'ctgBBB',
              'ctgAAA',
              'ctgAAA',
              'ctgAAA',
            ],
          ),
        ],
      },
    ],
    { width: 1000, height: 50 },
  )
  expect(texts.map(t => t.text)).toEqual(['ctgAAA', 'ctgBBB', 'ctgCCC'])
  // and the strongest takes the row nearest its own edge
  expect(texts.map(t => t.y)).toEqual([16, 28, 40])
})

// A stretch is what its alignments add up to, not its widest one: a syntenic
// block broken into a hundred pieces by rearrangement is the strongest thing
// in the window and draws as a hundred narrow marks.
test('a stretch ranks on every alignment in it, not its longest', () => {
  const { ctx, texts } = fakeCtx()
  const pieces: [number, number][] = []
  for (let i = 0; i < 20; i++) {
    pieces.push([i * 500, i * 500 + 400])
  }
  draw(
    ctx,
    [
      {
        datasets: [
          data(
            pieces,
            pieces.map(() => 'ctgMANY'),
          ),
          data([[2000, 8000]], ['ctgONE']),
        ],
      },
    ],
    { width: 1000, height: 18 },
  )
  expect(texts.map(t => t.text)).toEqual(['ctgMANY'])
})

// A compact band has no room to stack into, and the rows must not run past it
// into the view below.
test('a short band keeps the labels on one row', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [{ bpPerPx: 300, datasets: [interleaved(['ctgAAA', 'ctgBBB', 'ctgCCC'])] }],
    { width: 1500, height: 18 },
  )
  expect(new Set(texts.map(t => t.y)).size).toBe(1)
  expect(texts).toHaveLength(1)
})

// TWO SYNTENY TRACKS ON ONE LEVEL PAINT ONE STRIP. Placed per display, each
// starts again at the first row and their names land on top of each other —
// which is the defect `placeLabels` exists to prevent, arriving through the
// caller's loop instead of through the geometry.
test('two displays over one stretch are named on two rows, not one', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [{ datasets: [data([[0, 1000]], ['ctgB']), data([[0, 1000]], ['ctgC'])] }],
    { width: 1000 },
  )
  expect(texts.map(t => t.text)).toEqual(['ctgB', 'ctgC'])
  expect(new Set(texts.map(t => t.y)).size).toBe(2)
})

// ...and the scan crosses the displays for the same reason: which of two
// tracks the longer alignment came off is not something a reader can see.
test('where two displays overlap, the hit is the longer alignment', () => {
  const layout = {
    ...params,
    datasets: [data([[100, 400]], ['ctgB']), data([[150, 350]], ['ctgC'])],
  }
  expect(offscreenMateAt(layout, 20, 3)?.refName).toBe('ctgB')
})

// A band with no room for the first baseline gets no labels rather than a row
// drawn past its bottom edge, which only the canvas and the export clip were
// keeping out of the view below.
test('a band too short for a baseline is marks alone', () => {
  const { ctx, rects, texts } = fakeCtx()
  draw(ctx, [{ datasets: [data([[0, 1000]], ['ctgB'])] }], {
    height: 12,
    width: 1000,
  })
  expect(rects).toHaveLength(1)
  expect(texts).toEqual([])
})

// The mirror strip: the alignments anchored on the TARGET row whose query end is
// on a contig the row above is not showing. Same geometry against the other
// row's ruler, hanging off the other edge — and it has to STOP short of the row
// below it for the same reason the query strip does, in the other direction.
test('a target-axis mark hangs off the bottom edge', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ side: 'bottom', datasets: [data([[100, 400]])] }])
  expect(rects).toEqual([
    {
      x: 10,
      y: params.height - OFFSCREEN_MATE_HEIGHT_PX,
      w: 30,
      h: OFFSCREEN_MATE_HEIGHT_PX,
    },
  ])
})

// Above its marks, not below them: a label at the top strip's offset would sit
// in the middle of the band naming marks at the bottom of it.
test('a target-axis label sits above its marks', () => {
  const { ctx, texts, rects } = fakeCtx()
  draw(ctx, [{ side: 'bottom', datasets: [data([[0, 1000]], ['ctgB'])] }])
  expect(texts).toHaveLength(1)
  expect(texts[0]!.y).toBeLessThan(rects[0]!.y)
})

test('the two strips do not overlap in a band they share', () => {
  const { ctx, rects } = fakeCtx()
  const datasets = [data([[100, 400]])]
  draw(ctx, [{ datasets }, { side: 'bottom', datasets }])
  const [top, bottom] = rects
  expect(top!.y + top!.h).toBeLessThan(bottom!.y)
})

// The marks cannot collide — they hang off opposite edges — but the LABELS stack
// inward from those edges and meet in the middle. Placed a strip at a time they
// were blind to each other: on this band both lanes offered the same three
// baselines, so a query name and a target name landed on exactly the same
// pixels and the second one's halo erased the first.
test('a name from one strip never lands on a name from the other', () => {
  const { ctx, texts } = fakeCtx()
  const names = (prefix: string) =>
    data(
      Array.from({ length: 3 }, () => [0, 10000] as [number, number]),
      [`${prefix}1`, `${prefix}2`, `${prefix}3`],
    )
  draw(
    ctx,
    [{ datasets: [names('q')] }, { side: 'bottom', datasets: [names('t')] }],
    { width: 1000, height: 50 },
  )
  // every name that made it on is on its own row, whichever strip it came from
  expect(new Set(texts.map(t => t.y)).size).toBe(texts.length)
})

// ...and the row budget is measured from the strip's OWN edge. Read off the top
// strip's arithmetic, an 80px band — what a four-level stack auto-scales to —
// put the two third rows 6px apart, and a 40px band put the bottom strip's third
// row at y=6: above the band's own top edge, and over the OTHER strip's marks.
test.each([40, 50, 80, 100])('...on a %ipx band too', height => {
  const { ctx, texts, rects } = fakeCtx()
  const names = (prefix: string) =>
    data(
      Array.from({ length: 3 }, () => [0, 10000] as [number, number]),
      [`${prefix}1`, `${prefix}2`, `${prefix}3`],
    )
  draw(
    ctx,
    [{ datasets: [names('q')] }, { side: 'bottom', datasets: [names('t')] }],
    { width: 1000, height },
  )
  expect(texts.length).toBeGreaterThan(0)
  expect(new Set(texts.map(t => t.y)).size).toBe(texts.length)
  for (const t of texts) {
    // inside the band, and clear of every mark it could be printed over
    expect(t.y).toBeLessThanOrEqual(height)
    expect(t.y - LABEL_ASCENT_PX).toBeGreaterThanOrEqual(0)
    for (const r of rects) {
      expect(t.y - LABEL_ASCENT_PX >= r.y + r.h || t.y <= r.y).toBe(true)
    }
  }
})

test('the hit test answers inside the bottom strip and not above it', () => {
  const layout = {
    ...params,
    side: 'bottom' as const,
    datasets: [data([[100, 400]], ['ctgB'])],
  }
  expect(offscreenMateAt(layout, 20, params.height - 1)?.refName).toBe('ctgB')
  expect(
    offscreenMateAt(layout, 20, params.height - OFFSCREEN_MATE_HEIGHT_PX - 2),
  ).toBeUndefined()
})

// The same rejection the top strip makes, in the other direction: a pointer over
// the ribbons is the overwhelmingly common case and must not lay out a mark to
// find that out.
test('a hover above the bottom strip reads no alignment at all', () => {
  const only = data([[100, 400]], ['ctgB'])
  let reads = 0
  const watched = {
    ...params,
    side: 'bottom' as const,
    datasets: [
      {
        ...only,
        starts: new Proxy(only.starts, {
          get(target, prop) {
            if (typeof prop === 'string' && /^\d+$/.test(prop)) {
              reads++
            }
            return (target as unknown as Record<string, unknown>)[
              prop as string
            ]
          },
        }),
      },
    ],
  }
  expect(offscreenMateAt(watched, 20, 3)).toBeUndefined()
  expect(reads).toBe(0)
  offscreenMateAt(watched, 20, params.height - 1)
  expect(reads).toBeGreaterThan(0)
})

// The zoom this rule exists for. One block of anchors spreads with the zoom, so
// at a 4 Mb window its marks are tens of pixels apart — which a fixed 20px merge
// broke into slivers, none of them wide enough to hold the contig name, and the
// strip then named nothing at all at exactly the zoom a reader asks what they
// are looking at.
test('one block spread across the window is named once rather than not at all', () => {
  const { ctx, texts } = fakeCtx()
  draw(
    ctx,
    [
      {
        datasets: [
          data(
            [
              [0, 200],
              [600, 800],
              [1200, 1400],
              [1800, 2000],
            ],
            Array.from({ length: 4 }, () => 'ctgB'),
          ),
        ],
      },
    ],
    { width: 1000 },
  )
  expect(texts).toEqual([{ text: 'ctgB', x: 88, y: 16 }])
})

// ...and the tolerance is the NAME, not a number of pixels: the same two marks
// at the same distance are one stretch for a name that could not have fitted
// between them and two for a name that could. No fixed gap answers both.
test('the merge tolerance scales with the name it is tolerating a gap for', () => {
  const spans: [number, number][] = [
    [0, 200],
    [800, 1000],
  ]
  const short = fakeCtx()
  draw(short.ctx, [{ datasets: [data(spans, ['ctgB', 'ctgB'])] }], {
    width: 1000,
  })
  expect(short.texts.map(t => t.text)).toEqual(['ctgB', 'ctgB'])

  const long = fakeCtx()
  draw(
    long.ctx,
    [{ datasets: [data(spans, ['ctgBBBBBBBBB', 'ctgBBBBBBBBB'])] }],
    {
      width: 1000,
    },
  )
  expect(long.texts.map(t => t.text)).toEqual(['ctgBBBBBBBBB'])
})

// A mark stands for an alignment to a contig the facing row is not showing, and
// coloring it that contig's own ribbon color is what says the alignment moved
// rather than vanished — see `offscreenMateMarkColorFor`, which decides WHEN.
describe('marks colored by the contig they name', () => {
  const spans: [number, number][] = [
    [100, 400],
    [500, 700],
    [800, 900],
  ]
  const names = ['chr7', 'chr2', 'chr7']

  test('without a color function the strip is one fill in the band grey', () => {
    const { ctx, fills } = fakeCtx()
    draw(ctx, [{ datasets: [data(spans, names)] }])
    expect(fills.map(f => f.style)).toEqual(['red'])
    expect(fills[0]!.rects).toHaveLength(3)
  })

  // One path PER COLOR, for the reason the strip was one path to begin with:
  // the mark color carries alpha, so same-contig marks filled separately
  // composite against each other and the strip darkens with density.
  test('with one, each contig is a single fill of its own color', () => {
    const { ctx, fills } = fakeCtx()
    draw(ctx, [
      {
        datasets: [data(spans, names)],
        markColorFor: (refName: string) => `color:${refName}`,
      },
    ])
    expect(fills.map(f => f.style)).toEqual(['color:chr2', 'color:chr7'])
    expect(fills.map(f => f.rects.length)).toEqual([1, 2])
  })

  // Which is also the order they go down in: colors composite, so the one a
  // dense strip ends on is the one that reads, and the contig the pointer
  // answers with has to be the contig the pixel looks like.
  test('the longest alignment picks the color painted last', () => {
    const { ctx, fills } = fakeCtx()
    const strongLast = [
      [300, 900],
      [100, 200],
    ] as [number, number][]
    draw(ctx, [
      {
        datasets: [data(strongLast, ['chr7', 'chr2'])],
        markColorFor: (refName: string) => `color:${refName}`,
      },
    ])
    expect(fills.map(f => f.style)).toEqual(['color:chr2', 'color:chr7'])
  })

  // A color's rank is its longest alignment anywhere in the lane, so a weak
  // mark of the strongest contig is painted over a longer mark of another.
  // The pointer names what is on top.
  test('the pointer names the color painted on top, not a longer mark under it', () => {
    const lane = {
      ...params,
      datasets: [
        data(
          [
            [100, 110],
            [500, 1500],
            [100, 500],
          ],
          ['chr7', 'chr7', 'chr2'],
        ),
      ],
      markColorFor: (refName: string) => `color:${refName}`,
    }
    expect(offscreenMateAt(lane, 10.5, 3)?.refName).toBe('chr7')
    expect(offscreenMateAt(lane, 30, 3)?.refName).toBe('chr2')
  })

  test('at every pixel the hit names the color painted last there', () => {
    const contigs = ['chrA', 'chrB', 'chrC', 'chrD']
    const spans: [number, number][] = []
    const names: string[] = []
    for (let i = 0; i < 40; i++) {
      const start = (i * 37) % 900
      spans.push([start, start + 10 + ((i * 53) % 300)])
      names.push(contigs[(i * 7) % contigs.length]!)
    }
    const colorFor = (refName: string) => `color:${refName}`
    const lane = {
      ...params,
      datasets: [data(spans, names)],
      markColorFor: colorFor,
    }
    const { ctx, fills } = fakeCtx()
    draw(ctx, [lane])
    for (let x = 0; x <= params.width; x += 0.25) {
      const onTop = fills.findLast(f =>
        f.rects.some(r => x >= r.x && x <= r.x + r.w),
      )?.style
      const hit = offscreenMateAt(lane, x, 3)
      expect([x, hit ? colorFor(hit.refName) : undefined]).toEqual([x, onTop])
    }
  })

  // The two lanes hold contigs of different assemblies, and only one of them is
  // usually keyed the way the ribbons are. They hang off opposite edges, so
  // each paints on its own.
  test('a colored lane and a grey one share a band', () => {
    const { ctx, fills } = fakeCtx()
    draw(ctx, [
      {
        datasets: [data([[100, 400]], ['chr7'])],
        markColorFor: (refName: string) => `color:${refName}`,
      },
      { datasets: [data([[500, 700]], ['chr2'])], side: 'bottom' as const },
    ])
    expect(fills.map(f => f.style)).toEqual(['color:chr7', 'red'])
  })

  // A palette colors contigs of both assemblies, so a color can name a contig
  // in each strip. Ranked across both, the other strip's long alignment put a
  // weak color over a stronger one here, and the pointer named the stronger.
  test('a color both strips use is ranked by its own strip', () => {
    const colorFor = (refName: string) =>
      refName === 'chrB' ? 'color:B' : 'color:X'
    const top = {
      ...params,
      datasets: [
        data(
          [
            [100, 150],
            [100, 400],
          ],
          ['chrA', 'chrB'],
        ),
      ],
      markColorFor: colorFor,
    }
    const { ctx, fills } = fakeCtx()
    draw(ctx, [
      top,
      {
        datasets: [data([[500, 1000]], ['chrZ'])],
        markColorFor: colorFor,
        side: 'bottom' as const,
      },
    ])
    const onTop = fills.findLast(f =>
      f.rects.some(r => r.y === 0 && 12 >= r.x && 12 <= r.x + r.w),
    )?.style
    expect(onTop).toBe('color:B')
    expect(offscreenMateAt(top, 12, 3)?.refName).toBe('chrB')
  })
})

describe('marks colored by category', () => {
  const BLUE = 0xffff0000
  const GREEN = 0xff00ff00
  const marked = (spans: [number, number][], names: string[], c: number[]) => ({
    ...data(spans, names),
    colors: Uint32Array.from(c),
  })

  // Two types of rearrangement to one chromosome are two colors, where a
  // contig's own color would give them one
  test('each mark has its own color, at the size a color reads at', () => {
    const { ctx, fills } = fakeCtx()
    draw(ctx, [
      {
        datasets: [
          marked(
            [
              [100, 101],
              [500, 900],
            ],
            ['chr7', 'chr7'],
            [BLUE, GREEN],
          ),
        ],
      },
    ])
    expect(fills.map(f => f.style)).toEqual([
      abgrToCssRgba(BLUE),
      abgrToCssRgba(GREEN),
    ])
    expect(fills[0]!.rects[0]).toMatchObject({
      w: MIN_CATEGORY_MARK_WIDTH_PX,
      h: CATEGORY_MARK_HEIGHT_PX,
    })
  })

  test('the pointer reaches the whole height of a taller mark', () => {
    const lane = {
      ...params,
      datasets: [marked([[100, 400]], ['chr7'], [BLUE])],
    }
    expect(offscreenMateAt(lane, 20, CATEGORY_MARK_HEIGHT_PX)?.refName).toBe(
      'chr7',
    )
  })

  test('a strip with one uncolored dataset stays grey and short', () => {
    const { ctx, fills } = fakeCtx()
    draw(ctx, [
      {
        datasets: [
          marked([[100, 400]], ['chr7'], [BLUE]),
          data([[500, 900]], ['chr2']),
        ],
      },
    ])
    expect(fills.map(f => f.style)).toEqual(['red'])
    expect(fills[0]!.rects[0]!.h).toBe(OFFSCREEN_MATE_HEIGHT_PX)
  })
})

// What a CLICK resolves to. The hit test's contig name is a whole chromosome to
// navigate to; these are where on it the hidden alignments actually land.
test('a click answers the mate locus, not just the contig', () => {
  const layout = {
    ...params,
    datasets: [data([[100, 400]], ['ctgB'], [[4000, 4400]])],
  }
  expect(offscreenMateAt(layout, 20, 3)).toEqual({
    refName: 'ctgB',
    locus: { start: 4000, end: 4400 },
    mateCumBp: undefined,
  })
})

// THE CASE THE PER-ALIGNMENT ANSWER GETS WRONG. Marks have a minimum width, so
// at any zoom where a contig has more anchors than the strip has pixels they
// pile into one column — and answering with whichever the backwards scan reached
// first makes the same visible mark go somewhere else at a different window
// width. The union is what the reader clicked.
test('...unioned over every alignment stacked under the pointer', () => {
  const layout = {
    ...params,
    datasets: [
      data(
        [
          [100, 110],
          [100, 110],
        ],
        ['ctgB', 'ctgB'],
        [
          [9000, 9100],
          [4000, 4100],
        ],
        100_000,
      ),
    ],
  }
  expect(offscreenMateAt(layout, 11, 3)).toEqual({
    refName: 'ctgB',
    locus: { start: 4000, end: 9100 },
    mateCumBp: undefined,
  })
})

// ...and only over that contig's. Two contigs' marks overlap in x constantly —
// that is what a segment with several counterparts looks like — and a union
// across them would name one contig and navigate to a span covering a locus on
// the other.
test('...but never across the contigs sharing that column', () => {
  const layout = {
    ...params,
    datasets: [
      data(
        [
          [100, 110],
          [100, 200],
        ],
        ['ctgB', 'ctgC'],
        [
          [9000, 9100],
          [4000, 4200],
        ],
        100_000,
      ),
    ],
  }
  // ctgC holds the longer of the two alignments, so it is what the hover named
  // and what the click follows
  expect(offscreenMateAt(layout, 11, 3)).toEqual({
    refName: 'ctgC',
    locus: { start: 4000, end: 4200 },
    mateCumBp: undefined,
  })
})

test('below the strip a click resolves nothing, like the hover', () => {
  const layout = { ...params, datasets: [data([[100, 400]], ['ctgB'])] }
  expect(
    offscreenMateAt(layout, 20, OFFSCREEN_MATE_HEIGHT_PX + 1),
  ).toBeUndefined()
})

// A COLLAPSED MATE SPAN IS A COORDINATE, not a missing one. It used to come
// back as a bare contig, which is the whole-chromosome answer these coordinates
// exist to replace — and on the `displayed` class that answer is the
// region-replacing navigation, since the caller's scroll branch needs somewhere
// to scroll TO. `OFFSCREEN_MATE_NAV_MIN_BP` frames a zero-width locus the same
// way it frames a narrow one, so the caller needs no third case.
test('a mark whose mate span collapses resolves to the point, not the contig', () => {
  const layout = {
    ...params,
    datasets: [data([[100, 400]], ['ctgB'], [[0, 0]])],
  }
  expect(offscreenMateAt(layout, 20, 3)).toEqual({
    refName: 'ctgB',
    mateCumBp: undefined,
    locus: { start: 0, end: 0 },
  })
})

// A dataset whose entries DO have a place on the facing axis: the same shape,
// plus where each one sits there. Whether it is a mark is then a question about
// where that axis currently is — see `culledRibbonMates`.
function placed(
  spans: [number, number][],
  mateCumBp: [number, number][],
  names?: string[],
  // a culled lane holds whole chromosomes the facing row has scrolled off, so
  // its contigs clear the per-contig floor on any window these tests use
  contigBp = 1_000_000,
): OffscreenMateDataset {
  const starts = Float64Array.from(mateCumBp.map(s => s[0]))
  const ends = Float64Array.from(mateCumBp.map(s => s[1]))
  return {
    ...data(spans, names, undefined, contigBp),
    mateAxis: {
      starts,
      ends,
      lo: Math.min(...starts),
      hi: Math.max(...ends),
    },
  }
}

// THE CLASS THE WORKER CANNOT SEE. Both rows displaying every contig makes the
// fetch-time tally empty by construction, while `overdrawPx` goes on culling
// every ribbon whose mate has scrolled away — which is what stacked whole
// assemblies are, and what left a band drawing almost nothing and saying
// nothing about it.
test('a mate outside the facing row band is a mark', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [
    {
      datasets: [placed([[100, 400]], [[90_000, 90_300]])],
      mateBand: { lo: 0, hi: 1000 },
    },
  ])
  expect(rects).toEqual([{ x: 10, y: 0, w: 30, h: OFFSCREEN_MATE_HEIGHT_PX }])
})

// ...and the same alignment, with that row scrolled onto it, is a RIBBON. The
// two answers come off one comparison so a mark and the ribbon it stands in for
// cannot both be drawn.
test('a mate inside it is left to the ribbon', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [
    {
      datasets: [placed([[100, 400]], [[90_000, 90_300]])],
      mateBand: { lo: 89_000, hi: 91_000 },
    },
  ])
  expect(rects).toEqual([])
})

// Touching the edge counts as inside: the band is the overdraw band, so a ribbon
// reaching it is drawn, and marking it would double the alignment.
test('a mate reaching the band edge is inside it', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [
    {
      datasets: [placed([[100, 400]], [[90_000, 90_300]])],
      mateBand: { lo: 90_300, hi: 99_000 },
    },
  ])
  expect(rects).toEqual([])
})

// Fail closed. A lane with no facing row has no band, and a dataset that knows
// where its mates are cannot say they scrolled off an axis that is not there.
test('no band marks nothing', () => {
  const { ctx, rects } = fakeCtx()
  draw(ctx, [{ datasets: [placed([[100, 400]], [[90_000, 90_300]])] }])
  expect(rects).toEqual([])
})

// The click has somewhere to scroll TO, which the other class does not: that
// row is displaying this contig already. Reported here rather than re-derived at
// the click, since only the dataset knows which class its entry came from.
test('a click on one says the contig is displayed', () => {
  const layout = {
    ...params,
    datasets: [placed([[100, 400]], [[90_000, 90_300]])],
    mateBand: { lo: 0, hi: 1000 },
  }
  expect(offscreenMateAt(layout, 20, 3)).toMatchObject({
    refName: 'other',
    mateCumBp: { start: 90_000, end: 90_300 },
  })
})

// WHERE THE RIBBONS ARE, which is not where the BLOCKS are once
// `placeBlockInRegions` has re-anchored a chain to its visible slice.
// `mateStarts`/`mateEnds` stay the untrimmed extent on purpose (the detail
// panel's) and the mark itself is decided from `mateAxis`, so a click reading
// the block extent went somewhere the mark was never about — on a
// whole-chromosome chain, the midpoint of the CHROMOSOME.
test('a click on a placed mark carries where it is drawn, not the block extent', () => {
  const layout = {
    ...params,
    datasets: [placed([[100, 400]], [[90_000, 90_300]])],
    mateBand: { lo: 0, hi: 1000 },
  }
  expect(offscreenMateAt(layout, 20, 3)).toEqual({
    refName: 'other',
    locus: { start: 100, end: 400 },
    mateCumBp: { start: 90_000, end: 90_300 },
  })
})

// Unioned over the column exactly as `locus` is, and in the facing row's cumBp
// rather than a contig's own bp — a mark stands for every alignment under it.
test('...unioned over the marks stacked under the pointer', () => {
  const layout = {
    ...params,
    datasets: [
      placed(
        [
          [100, 110],
          [100, 110],
        ],
        [
          [90_000, 90_100],
          [95_000, 95_100],
        ],
      ),
    ],
    mateBand: { lo: 0, hi: 1000 },
  }
  expect(offscreenMateAt(layout, 11, 3)).toMatchObject({
    mateCumBp: { start: 90_000, end: 95_100 },
  })
})

// TWO SPACES, ONE CONTIG NAME. A worker lane and a culled lane can both hold
// `ctgB`, and theirs are a contig's own bp and the facing row's cumBp — folded
// into one union the answer is a coordinate in neither.
test('...and never unioned with a lane that has no drawn position', () => {
  const layout = {
    ...params,
    datasets: [
      data([[100, 110]], ['ctgB'], [[4000, 4100]], 100_000),
      placed([[100, 110]], [[90_000, 90_100]], ['ctgB']),
    ],
    mateBand: { lo: 0, hi: 1000 },
  }
  expect(offscreenMateAt(layout, 11, 3)).toEqual({
    refName: 'ctgB',
    locus: { start: 100, end: 4100 },
    mateCumBp: { start: 90_000, end: 90_100 },
  })
})

// ANY placed lane under the pointer, not the last one scanned. Two displays on
// one level put a culled lane BEFORE another display's worker lane, and the
// class used to be whichever the scan reached last — so a contig with a place
// on the facing row took the region-replacing branch on nothing more than lane
// order, throwing away every other chromosome that row was showing. If any of
// the alignments stacked here can be scrolled to, scrolling is the answer.
test('...whichever order the lanes are scanned in', () => {
  const layout = {
    ...params,
    datasets: [
      placed([[100, 110]], [[90_000, 90_100]], ['ctgB']),
      data([[100, 110]], ['ctgB'], [[4000, 4100]], 100_000),
    ],
    mateBand: { lo: 0, hi: 1000 },
  }
  expect(offscreenMateAt(layout, 11, 3)).toMatchObject({
    refName: 'ctgB',
    mateCumBp: { start: 90_000, end: 90_100 },
  })
})

// The other class has no drawn position at all — that is what it is — so the
// caller's region-replacing branch keeps reading `locus`.
test('a mark with no place on the facing axis carries no drawn span', () => {
  const layout = {
    ...params,
    datasets: [data([[100, 400]], ['ctgB'], [[4000, 4400]])],
  }
  expect(offscreenMateAt(layout, 20, 3)!.mateCumBp).toBeUndefined()
})
