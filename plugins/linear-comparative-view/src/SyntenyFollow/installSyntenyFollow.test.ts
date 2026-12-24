import {
  bpToOffset,
  compareBpOffsets,
  moveTo,
} from '@jbrowse/core/util/Base1DUtils'
import Base1DView from '@jbrowse/core/util/Base1DViewModel'
import { types } from '@jbrowse/mobx-state-tree'

import { packSyntenyFeatureData } from '../LinearSyntenyDisplay/testUtils.ts'
import { followAnchorWindows } from './followAnchorWindow.ts'
import { EMPTY_FOLLOW_REPORT } from './followHost.ts'
import { installSyntenyFollow } from './installSyntenyFollow.ts'
import { requestCigarMap } from './requestCigarMap.ts'

import type { LinearSyntenyDisplayModel } from '../LinearSyntenyDisplay/model.ts'
import type { FeatureBlock } from '../LinearSyntenyDisplay/testUtils.ts'
import type { FollowReport } from './followHost.ts'
import type { FollowPair } from './installSyntenyFollow.ts'
import type { ContentBlock } from '@jbrowse/core/util/blockTypes'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('./requestCigarMap.ts', () => ({
  requestCigarMap: jest.fn(() => new Promise(() => {})),
}))

// A UNIT HARNESS, where every other follow test that drives both passes is in
// jbrowse-web. The case needs an assembly with a contig BETWEEN two that map,
// and every volvox fixture is ctgA and ctgB laid next to each other — an
// interval spanning both has no filler in it, so the amplification this file
// exists for is invisible at that scale whatever the rows do.
//
// Nine chromosomes of a megabase each, the same layout in every row, so an
// interval spanning two of them is exactly as many contigs wide as the gap
// between them.
const CONTIG = 1_000_000
const CONTIGS = 9
const WIDTH = 800

// Base1DView is the whole of what the follow reads off a row: the blocks it is
// showing, the layout it can be placed within, and moveTo's two actions. The
// throttle the real `coarseDynamicBlocks` carries is the one thing most of
// these tests do not want — so the two clocks run together until a test calls
// `holdCoarseBlocks`, which latches them where they are and leaves later
// placements moving the live ones alone. That is a drag between settles, which
// is the only state the frame pass can be seen in.
const Row = Base1DView.volatile(() => ({
  heldBlocks: undefined as ContentBlock[] | undefined,
  navigations: 0,
}))
  .views(self => ({
    get coarseDynamicBlocks() {
      return self.heldBlocks ?? self.dynamicBlocks.contentBlocks
    },
  }))
  .actions(self => ({
    holdCoarseBlocks() {
      self.heldBlocks = [...self.dynamicBlocks.contentBlocks]
    },
    releaseCoarseBlocks() {
      self.heldBlocks = undefined
    },
    // the one LGV action the settled pass reaches, since the rung below the
    // spread navigates rather than positions
    navTo({
      refName,
      start,
      end,
    }: {
      refName: string
      start: number
      end: number
    }) {
      const { displayedRegions } = self
      const a = bpToOffset({ refName, coord: start, displayedRegions })
      const b = bpToOffset({ refName, coord: end, displayedRegions })
      if (!a || !b) {
        throw new Error('not in this row')
      }
      // ORDERED, which is what `resolveNavEndpoint` does with `r.reversed` and
      // what `spanBounds` does with `compareBpOffsets`: a reversed region puts
      // a span's end left of its start, and `moveTo` computes a negative
      // bpPerPx from a backwards pair rather than refusing
      const backwards = compareBpOffsets(a, b) > 0
      moveTo(self, backwards ? b : a, backwards ? a : b)
      self.navigations += 1
    },
    // navTo's fallback, which is what the follow reaches for a span on a contig
    // the row is not displaying: `showRegions` with the one region the
    // locstring named, and a bare locstring names no orientation
    // eslint-disable-next-line @typescript-eslint/require-await
    async navToLocString(locString: string) {
      const [refName, range] = locString.split(':')
      const [start, end] = range!.split('-').map(Number)
      if (start! > CONTIG) {
        throw new Error(`${locString} is past the end of ${refName}`)
      }
      const { assemblyName } = self.displayedRegions[0]!
      self.setDisplayedRegions([
        { refName: refName!, start: 0, end: CONTIG, assemblyName },
      ])
      const { displayedRegions } = self
      moveTo(
        self,
        bpToOffset({ refName: refName!, coord: start!, displayedRegions }),
        bpToOffset({ refName: refName!, coord: end!, displayedRegions }),
      )
      return true
    },
  }))

function row(assemblyName: string) {
  const view = Row.create({ bpPerPx: 2500 })
  view.setVolatileWidth(WIDTH)
  view.setDisplayedRegions(
    Array.from({ length: CONTIGS }, (_, i) => ({
      refName: `chr${i + 1}`,
      start: 0,
      end: CONTIG,
      assemblyName,
    })),
  )
  return view
}

// an MST node, since the frame pass asks `isAlive` of the display it picked
const Display = types
  .model('TestSyntenyDisplay', {})
  .volatile(() => ({ featureData: undefined as unknown }))
  .actions(self => ({
    setFeatureData(data: unknown) {
      self.featureData = data
    },
  }))

function display(blocks: FeatureBlock[], hasCigar = false) {
  const node = Display.create()
  node.setFeatureData(packSyntenyFeatureData(blocks, { hasCigar }))
  return node as unknown as LinearSyntenyDisplayModel
}

// A whole contig of one row against a whole contig of the next.
function pairing(refName: string, mateRefName: string) {
  return {
    refName,
    start: 0,
    end: CONTIG,
    mateRefName,
    mateStart: 0,
    mateEnd: CONTIG,
  }
}

interface HostRow {
  displayedRegions: readonly unknown[]
  bpPerPx: number
}

const Host = types
  .model('TestSyntenyFollowHost', {})
  .volatile(() => ({
    followSynteny: true,
    ratio: undefined as 1 | undefined,
    followReport: EMPTY_FOLLOW_REPORT,
    followAnchorIndex: 0,
    followPairs: [] as FollowPair[],
    views: [] as HostRow[],
  }))
  .actions(self => ({
    setFollowPairs(pairs: FollowPair[]) {
      self.followPairs = pairs
    },
    setViews(views: HostRow[]) {
      self.views = views
    },
    setSameScale(arg: boolean) {
      self.ratio = arg ? 1 : undefined
    },
    setFollowReport(report: Partial<FollowReport>) {
      self.followReport = { ...self.followReport, ...report }
    },
    setFollowAnchorIndex(idx: number) {
      self.followAnchorIndex = idx
    },
  }))

// `getNotificationSink` walks to the first parent carrying `rpcManager` and
// `configuration`
const Session = types
  .model('TestSyntenyFollowSession', { host: Host })
  .volatile(() => ({
    rpcManager: {},
    configuration: {},
    assemblyManager: {
      get: (assemblyName: string) => ({
        getRegionForRefName: (refName: string) => ({
          assemblyName,
          refName,
          start: 0,
          end: CONTIG,
        }),
      }),
    },
  }))
  .actions(() => ({
    notifyError(message: string) {
      throw new Error(message)
    },
  }))

function hostFor(assemblies = ['a', 'b', 'c']) {
  const session = Session.create({ host: {} })
  session.host.setViews(
    assemblies.map(() => ({ displayedRegions: [], bpPerPx: 1 })),
  )
  return session.host
}

// put the row on an interval of its own layout, in bp
function place(view: ReturnType<typeof row>, start: number, end: number) {
  view.setBpPerPx((end - start) / WIDTH)
  view.scrollTo(Math.round(start / view.bpPerPx))
}

const shown = (view: ReturnType<typeof row>) => [
  ...new Set(view.dynamicBlocks.contentBlocks.map(b => b.refName)),
]

// A CHROMOSOMAL FUSION, which is the shape that puts a row's two answers on
// contigs that are not neighbours: the anchor's chr1 and chr2 are the next
// row's chr1 and chr3, so placing that row on both also puts chr2 on its screen
// — filler, and unavoidable, since a row lays its regions end to end.
//
// The level beyond it is where that matters. Read back off the blocks, the
// filler is a window like any other, and here it has an alignment of its own to
// a chromosome six along.
describe('a spread carried up a three-row stack', () => {
  function stack() {
    const rows = [row('a'), row('b'), row('c')]
    const levels = [
      {
        linearSyntenyDisplays: [
          display([pairing('chr1', 'chr1'), pairing('chr2', 'chr3')]),
        ],
      },
      {
        linearSyntenyDisplays: [
          display([
            pairing('chr1', 'chr1'),
            pairing('chr3', 'chr3'),
            // the filler's own alignment, and the whole of the amplification
            pairing('chr2', 'chr9'),
          ]),
        ],
      },
    ]
    const host = hostFor()
    host.setFollowPairs(
      levels.map((level, i) => ({
        level,
        stayingView: rows[i] as unknown as LinearGenomeViewModel,
        movingView: rows[i + 1] as unknown as LinearGenomeViewModel,
        toMate: true,
      })),
    )
    installSyntenyFollow(host)
    return rows
  }

  test('the middle row is placed across the gap between its two answers', () => {
    const [, middle] = stack()
    expect(shown(middle!)).toEqual(['chr1', 'chr2', 'chr3'])
  })

  test('the far row follows the contigs that mapped, not the ones on screen', () => {
    const [, middle, far] = stack()
    // the middle row really is showing three contigs — the assertion below is
    // about what the level beyond it READS, not about what it displays
    expect(
      followAnchorWindows(middle!.dynamicBlocks.contentBlocks),
    ).toHaveLength(3)
    expect(shown(far!)).toEqual(['chr1', 'chr2', 'chr3'])
  })

  test('the anchor is left where it was', () => {
    const [anchor] = stack()
    expect(shown(anchor!)).toEqual(['chr1', 'chr2'])
  })
})

// The grape/peach/cacao report. A window that runs off the end of one contig
// into the next is an ordinary navigation, and its two answers can be anywhere
// in the moving row — measured live at 13.9Mb of answer inside a 137.6Mb row,
// with two whole chromosomes on screen that nothing reaches. The reader's words
// were "there is nothing that row 1 connects to from there".
describe('a straddle whose answers are far apart', () => {
  function stack(mateOfSecond: string) {
    const rows = [row('a'), row('b')]
    // most of chr1 and the head of chr2, the shape a navigation near a contig
    // end produces on its own
    place(rows[0]!, 200_000, 1_100_000)
    const host = hostFor()
    host.setFollowPairs([
      {
        level: {
          linearSyntenyDisplays: [
            display([pairing('chr1', 'chr1'), pairing('chr2', mateOfSecond)]),
          ],
        },
        stayingView: rows[0] as unknown as LinearGenomeViewModel,
        movingView: rows[1] as unknown as LinearGenomeViewModel,
        toMate: true,
      },
    ])
    installSyntenyFollow(host)
    return { rows, host }
  }

  test('the anchor is reading as two contigs, which is what starts this', () => {
    const { rows } = stack('chr9')
    expect(followAnchorWindows(rows[0]!.coarseDynamicBlocks)).toHaveLength(2)
  })

  test('the row is placed on the contig the reader is on, not across the gap', async () => {
    const { rows, host } = stack('chr9')
    // the settled pass resolves through a promise before it navigates
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(shown(rows[1]!)).toEqual(['chr1'])
    // named, both sides: scrolling the anchor onto chr2 is how the reader sees
    // the answer this refused, and nothing else would tell them it is there
    expect(host.followReport.partial).toEqual({
      following: 'chr1',
      elsewhere: ['chr2'],
    })
  })

  // The refusal's own advice, taken. `state.spread` is written only by the
  // multi-contig rung, which a one-contig panel does not reach, so the report
  // outlived the panel it was about: the header went on naming chr1 and telling
  // the reader to scroll onto chr2 while they were already there — and the row
  // really was following chr2, by the fallback below the rung.
  test('scrolling onto the contig it named stops naming it', async () => {
    const { rows, host } = stack('chr9')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(host.followReport.partial).toEqual({
      following: 'chr1',
      elsewhere: ['chr2'],
    })

    place(rows[0]!, 1_100_000, 1_500_000)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(followAnchorWindows(rows[0]!.coarseDynamicBlocks)).toHaveLength(1)
    // the row really is following chr2 now — chr9 is what chr2 maps to
    expect(shown(rows[1]!)).toEqual(['chr9'])
    expect(host.followReport.partial).toBeUndefined()
  })

  test('and it spreads as before when the two answers are neighbours', async () => {
    const { rows, host } = stack('chr2')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(shown(rows[1]!)).toEqual(['chr1', 'chr2'])
    expect(host.followReport.partial).toBeUndefined()
  })

  // The refusal is measured over a window set, so it dies with it. Zoomed into
  // one contig the rung is out of reach, nothing re-decides, and a refusal left
  // standing went on naming a region the anchor no longer spans — ahead of
  // `approximate` in the header's wording, so it was also the sentence the
  // reader saw.
  test('the report clears once the anchor is back on one contig', async () => {
    const { rows, host } = stack('chr9')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(host.followReport.partial).toBeDefined()
    place(rows[0]!, 200_000, 600_000)
    expect(followAnchorWindows(rows[0]!.coarseDynamicBlocks)).toHaveLength(1)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(host.followReport.partial).toBeUndefined()
  })

  // The frame pass follows the settle's DECISION, not its window: the decision
  // names a contig, and half a second of drag can carry that contig off screen.
  // Frozen there, the row stopped following for the rest of the drag.
  test('the row keeps following when the kept contig scrolls away mid-drag', async () => {
    const rows = [row('a'), row('b')]
    const host = hostFor()
    host.setFollowPairs([
      {
        level: {
          linearSyntenyDisplays: [
            display([
              pairing('chr1', 'chr1'),
              pairing('chr2', 'chr9'),
              pairing('chr3', 'chr3'),
            ]),
          ],
        },
        stayingView: rows[0] as unknown as LinearGenomeViewModel,
        movingView: rows[1] as unknown as LinearGenomeViewModel,
        toMate: true,
      },
    ])
    place(rows[0]!, 200_000, 1_100_000)
    rows[0]!.holdCoarseBlocks()
    installSyntenyFollow(host)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(host.followReport.partial).toEqual({
      following: 'chr1',
      elsewhere: ['chr2'],
    })
    expect(shown(rows[1]!)).toEqual(['chr1'])

    place(rows[0]!, 1_200_000, 2_100_000)
    expect(shown(rows[0]!)).toEqual(['chr2', 'chr3'])
    // chr2's own answer, which is where the widest window now points
    expect(shown(rows[1]!)).toEqual(['chr9'])
  })
})

// The settle clears its multi-contig decision whenever the anchor shows one
// contig, so a drag that carries a second contig on screen reaches the frame
// pass undecided. Undecided read as spread, and the row was thrown across every
// contig between the two answers until the settle refused and put it back.
test('a drag onto a second contig decides the spread before placing across it', async () => {
  const rows = [row('a'), row('b')]
  const host = hostFor()
  host.setFollowPairs([
    {
      level: {
        linearSyntenyDisplays: [
          display([pairing('chr1', 'chr1'), pairing('chr2', 'chr9')]),
        ],
      },
      stayingView: rows[0] as unknown as LinearGenomeViewModel,
      movingView: rows[1] as unknown as LinearGenomeViewModel,
      toMate: true,
    },
  ])
  place(rows[0]!, 200_000, 900_000)
  installSyntenyFollow(host)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(shown(rows[1]!)).toEqual(['chr1'])

  rows[0]!.holdCoarseBlocks()
  place(rows[0]!, 300_000, 1_100_000)
  expect(shown(rows[0]!)).toEqual(['chr1', 'chr2'])
  // placed from chr1's window at the anchor's scale, which reaches into the
  // head of its neighbour, rather than across to chr9, chr2's answer
  expect(shown(rows[1]!)).toEqual(['chr1', 'chr2'])
})

function twoRows(displays: LinearSyntenyDisplayModel[]) {
  const rows = [row('a'), row('b')]
  const host = hostFor()
  host.setFollowPairs([
    {
      level: { linearSyntenyDisplays: displays },
      stayingView: rows[0] as unknown as LinearGenomeViewModel,
      movingView: rows[1] as unknown as LinearGenomeViewModel,
      toMate: true,
    },
  ])
  return { rows, host }
}

describe('a window wider than the block it is placed by', () => {
  test("asks for that block's CIGAR map, so a zoom into it has one", async () => {
    jest.mocked(requestCigarMap).mockClear()
    const { rows, host } = twoRows([
      display(
        [
          {
            refName: 'chr1',
            start: 300_000,
            end: 700_000,
            mateRefName: 'chr1',
            mateStart: 300_000,
            mateEnd: 700_000,
          },
        ],
        true,
      ),
    ])
    place(rows[0]!, 0, CONTIG)
    installSyntenyFollow(host)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(host.followReport.approximate).toBe(true)
    expect(requestCigarMap).toHaveBeenCalledTimes(1)
    expect(jest.mocked(requestCigarMap).mock.calls[0]![0].feat).toMatchObject({
      refName: 'chr1',
      start: 300_000,
      end: 700_000,
    })
  })

  test("a block refetched at the other tier asks for that tier's map", async () => {
    // a v2 PIF gives one alignment's coarse and fine rows one id, and the
    // coarse row's CIGAR is a fold of the fine one
    const answerNow = () => Promise.resolve({ map: 'any' }) as never
    jest
      .mocked(requestCigarMap)
      .mockClear()
      .mockImplementationOnce(answerNow)
      .mockImplementationOnce(answerNow)
    const blocks = [
      {
        id: 'same-id',
        refName: 'chr1',
        start: 300_000,
        end: 700_000,
        mateRefName: 'chr1',
        mateStart: 300_000,
        mateEnd: 700_000,
      },
    ]
    const track = Display.create()
    track.setFeatureData(
      packSyntenyFeatureData(blocks, { hasCigar: true, lodTier: 'coarse' }),
    )
    const { rows, host } = twoRows([
      track as unknown as LinearSyntenyDisplayModel,
    ])
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    place(rows[0]!, 0, CONTIG)
    installSyntenyFollow(host)
    await tick()
    track.setFeatureData(
      packSyntenyFeatureData(blocks, { hasCigar: true, lodTier: 'fine' }),
    )
    await tick()
    expect(
      jest.mocked(requestCigarMap).mock.calls.map(([{ feat }]) => feat.lodTier),
    ).toEqual(['coarse', 'fine'])
  })

  test('a slow map for a block the pick has left does not replace the one it is on', async () => {
    const answers: ((value: unknown) => void)[] = []
    const answerLater = () =>
      new Promise(resolve => answers.push(resolve)) as never
    jest
      .mocked(requestCigarMap)
      .mockClear()
      .mockImplementationOnce(answerLater)
      .mockImplementationOnce(answerLater)
    const block = (start: number, end: number) => ({
      refName: 'chr1',
      start,
      end,
      mateRefName: 'chr1',
      mateStart: start,
      mateEnd: end,
    })
    const { rows, host } = twoRows([
      display([block(100_000, 400_000), block(500_000, 900_000)], true),
    ])
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    place(rows[0]!, 0, 450_000)
    installSyntenyFollow(host)
    await tick()
    place(rows[0]!, 450_000, CONTIG)
    await tick()
    expect(requestCigarMap).toHaveBeenCalledTimes(2)
    answers[1]!({ map: 'second' })
    await tick()
    answers[0]!({ map: 'first' })
    await tick()
    place(rows[0]!, 420_000, CONTIG)
    await tick()
    expect(requestCigarMap).toHaveBeenCalledTimes(2)
  })
})

// The contig vote's incumbent is where the last settle placed the row, so a
// row that held over an unaligned window chooses the next window's contig
// afresh rather than on the say of the block it held past.
test('a row that held over an unaligned window keeps no incumbent', async () => {
  const blocks = [
    { refName: 'chr1', start: 0, end: 300_000 },
    { refName: 'chr1', start: 500_000, end: 800_000 },
    { refName: 'chr1', start: 800_000, end: 1_000_000 },
    { refName: 'chr1', start: 450_000, end: 500_000 },
  ]
  const mates = [
    ['chr5', 0, 300_000],
    ['chr6', 0, 300_000],
    ['chr5', 500_000, 700_000],
    ['chr5', 400_000, 450_000],
  ] as const
  const answerAfter = async (walk: [number, number][]) => {
    const { rows, host } = twoRows([
      display(
        blocks.map((block, i) => ({
          ...block,
          mateRefName: mates[i]![0],
          mateStart: mates[i]![1],
          mateEnd: mates[i]![2],
        })),
      ),
    ])
    installSyntenyFollow(host)
    for (const [start, end] of walk) {
      place(rows[0]!, start, end)
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    return { shown: shown(rows[1]!), unaligned: host.followReport.unaligned }
  }
  const fresh = await answerAfter([[450_000, 1_000_000]])
  expect(fresh.shown).toContain('chr6')
  const held = await answerAfter([
    [50_000, 250_000],
    [320_000, 440_000],
  ])
  expect(held.unaligned).toBe(true)
  expect(
    (
      await answerAfter([
        [50_000, 250_000],
        [320_000, 440_000],
        [450_000, 1_000_000],
      ])
    ).shown,
  ).toEqual(fresh.shown)
})

// a PAF made against a longer build puts mates past the end of the contig
describe('a mate past the end of its contig', () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  const overhanging = (refName: string, mateRefName: string) => ({
    ...pairing(refName, mateRefName),
    mateStart: CONTIG / 2,
    mateEnd: CONTIG * 1.5,
  })

  test('holds the row and says so, and an overhang is still followed', async () => {
    const { rows, host } = twoRows([display([overhanging('chr1', 'chr5')])])
    place(rows[0]!, 300_000, 700_000)
    installSyntenyFollow(host)
    await settle()
    expect(host.followReport.unaligned).toBe(false)
    expect(shown(rows[1]!)).toContain('chr5')

    const at = () => rows[1]!.dynamicBlocks.contentBlocks.map(b => b.start)
    const pan = async (start: number) => {
      place(rows[0]!, start, start + 200_000)
      await settle()
      expect(host.followReport.unaligned).toBe(true)
      return at()
    }
    const held = await pan(600_000)
    expect(await pan(650_000)).toEqual(held)
    expect(await pan(700_000)).toEqual(held)
  })

  test('holds a row spread across several of them', async () => {
    const past = (refName: string) => ({
      ...pairing(refName, refName),
      mateStart: CONTIG * 1.5,
      mateEnd: CONTIG * 2,
    })
    const { rows, host } = twoRows([display([past('chr1'), past('chr2')])])
    place(rows[0]!, 0, CONTIG * 2)
    installSyntenyFollow(host)
    await settle()
    expect(host.followReport.unaligned).toBe(true)
    expect(rows[1]!.displayedRegions).toHaveLength(CONTIGS)
  })
})

describe('a whole-genome row', () => {
  async function wholeGenome() {
    const { rows, host } = twoRows([
      display(
        Array.from({ length: CONTIGS }, (_, i) =>
          pairing(`chr${i + 1}`, `chr${i + 1}`),
        ),
      ),
    ])
    place(rows[0]!, 0, CONTIG * CONTIGS)
    installSyntenyFollow(host)
    await new Promise(resolve => setTimeout(resolve, 0))
    return { rows, host }
  }

  // a gesture on the row would take the anchor, so this is only something
  // else moving it, which the anchor's next move undoes
  test('moved by something other than a gesture waits for the anchor', async () => {
    const { rows } = await wholeGenome()
    expect(shown(rows[1]!)).toHaveLength(CONTIGS)
    place(rows[1]!, 0, CONTIG)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(shown(rows[1]!)).toEqual(['chr1'])

    place(rows[0]!, 0, CONTIG * CONTIGS - 1)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(shown(rows[1]!)).toHaveLength(CONTIGS)
  })

  test('an anchor pan places the row', async () => {
    const { rows } = await wholeGenome()
    place(rows[0]!, 0, CONTIG * 3)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(shown(rows[1]!)).toEqual(['chr1', 'chr2', 'chr3'])
  })

  // mates half their contigs' length, so the union the row is spread across is
  // narrower than the anchor's window
  test("a spread row keeps the anchor's scale under same bp per pixel", async () => {
    const half = (i: number) => ({
      ...pairing(`chr${i}`, `chr${i}`),
      mateEnd: CONTIG / 2,
    })
    const { rows, host } = twoRows([display([half(1), half(2)])])
    host.setViews(rows)
    host.setSameScale(true)
    place(rows[0]!, 0, CONTIG * 2)
    installSyntenyFollow(host)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(rows[1]!.bpPerPx).toBeCloseTo(rows[0]!.bpPerPx)

    host.setSameScale(false)
    place(rows[0]!, 0, CONTIG * 2 + 1)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(rows[1]!.bpPerPx).toBeLessThan(rows[0]!.bpPerPx * 0.8)
  })

  test('an anchor zoomed into one contig moves the row before the next settle', async () => {
    const { rows } = await wholeGenome()
    rows[0]!.holdCoarseBlocks()
    rows[1]!.holdCoarseBlocks()
    place(rows[0]!, 200_000, 600_000)
    const [block] = rows[1]!.dynamicBlocks.contentBlocks
    expect(shown(rows[1]!)).toEqual(['chr1'])
    expect(block!.start).toBeCloseTo(200_000, -2)
    expect(block!.end).toBeCloseTo(600_000, -2)
  })
})

// the other rung, which navigates rather than positions
describe('a row moved off a single-contig answer by something other than a gesture', () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))

  async function placed() {
    const { rows, host } = twoRows([
      display([
        {
          refName: 'chr1',
          start: 300_000,
          end: 700_000,
          mateRefName: 'chr1',
          mateStart: 300_000,
          mateEnd: 700_000,
        },
      ]),
    ])
    place(rows[0]!, 0, CONTIG)
    installSyntenyFollow(host)
    await settle()
    await settle()
    return { rows, host }
  }

  test('stays until the anchor moves, then follows it', async () => {
    const { rows } = await placed()
    const before = rows[1]!.offsetPx
    place(rows[1]!, 0, CONTIG * CONTIGS)
    await settle()
    await settle()
    expect(rows[1]!.offsetPx).not.toBe(before)

    place(rows[0]!, 0, CONTIG - 1)
    await settle()
    await settle()
    expect(rows[1]!.offsetPx).toBeCloseTo(before, -1)
  })
})

// The frame pass places the moving row through the drag, and the settle that
// follows compared its answer against the row's coarse blocks, which refresh on
// their own throttle after the anchor's and so still named where the row was
// before the drag. Every settle then re-navigated a row already on its answer.
test('a settle after a drag the frame pass placed does not navigate again', async () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  const { rows, host } = twoRows([display([pairing('chr1', 'chr1')])])
  place(rows[0]!, 400_000, 500_000)
  installSyntenyFollow(host)
  await settle()
  await settle()
  const navigations = rows[1]!.navigations

  rows[0]!.holdCoarseBlocks()
  rows[1]!.holdCoarseBlocks()
  place(rows[0]!, 420_000, 520_000)
  rows[0]!.releaseCoarseBlocks()
  await settle()
  await settle()

  expect(rows[1]!.navigations).toBe(navigations)
  expect(rows[1]!.dynamicBlocks.contentBlocks[0]!.start).toBeCloseTo(
    420_000,
    -3,
  )
})

// Mid-drag the anchor's coarse blocks lag its live ones, and the moving row's
// own refresh wakes the settle in between: planned from the lagging window, it
// sent the row back to where the anchor was half a second ago.
test('a settle mid-drag plans from where the anchor is, not where it was', async () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  const { rows, host } = twoRows([display([pairing('chr1', 'chr1')])])
  place(rows[0]!, 400_000, 500_000)
  installSyntenyFollow(host)
  await settle()
  await settle()
  const navigations = rows[1]!.navigations

  rows[0]!.holdCoarseBlocks()
  rows[1]!.holdCoarseBlocks()
  place(rows[0]!, 420_000, 520_000)
  rows[1]!.releaseCoarseBlocks()
  await settle()
  await settle()

  expect(rows[1]!.navigations).toBe(navigations)
  expect(rows[1]!.dynamicBlocks.contentBlocks[0]!.start).toBeCloseTo(
    420_000,
    -3,
  )
})

// The answer arrives after the anchor has moved on and before its coarse
// blocks refresh, so no newer settle has superseded it yet. Navigating on it
// sent the row back to the window the anchor had left.
test('an answer for a window the anchor has left does not navigate', async () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  const { rows, host } = twoRows([display([pairing('chr1', 'chr1')])])
  place(rows[0]!, 400_000, 500_000)
  installSyntenyFollow(host)
  await settle()
  await settle()
  const navigations = rows[1]!.navigations

  rows[0]!.holdCoarseBlocks()
  rows[1]!.holdCoarseBlocks()
  place(rows[0]!, 420_000, 520_000)
  rows[0]!.releaseCoarseBlocks()
  rows[0]!.holdCoarseBlocks()
  place(rows[0]!, 440_000, 540_000)
  await settle()
  await settle()

  expect(rows[1]!.navigations).toBe(navigations)
  expect(rows[1]!.dynamicBlocks.contentBlocks[0]!.start).toBeCloseTo(
    440_000,
    -3,
  )

  rows[0]!.releaseCoarseBlocks()
  await settle()
  await settle()
  expect(rows[1]!.dynamicBlocks.contentBlocks[0]!.start).toBeCloseTo(
    440_000,
    -3,
  )
})

// Unless only a navigation reaches the answer: a staying row that moves away
// and back inside one throttle brings no settle, and held, the row stayed on
// the wrong contig.
test('an answer on a contig the row does not display navigates even after a move', async () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  const { rows, host } = twoRows([
    display([pairing('chr1', 'chr1'), pairing('chr2', 'chr5')]),
  ])
  rows[1]!.setDisplayedRegions([
    { refName: 'chr1', start: 0, end: CONTIG, assemblyName: 'b' },
  ])
  place(rows[0]!, 400_000, 500_000)
  installSyntenyFollow(host)
  await settle()
  await settle()
  expect(shown(rows[1]!)).toEqual(['chr1'])

  rows[0]!.holdCoarseBlocks()
  rows[1]!.holdCoarseBlocks()
  place(rows[0]!, CONTIG + 400_000, CONTIG + 500_000)
  rows[0]!.releaseCoarseBlocks()
  rows[0]!.holdCoarseBlocks()
  place(rows[0]!, CONTIG + 420_000, CONTIG + 520_000)
  await settle()
  await settle()

  expect(shown(rows[1]!)).toEqual(['chr5'])
})

// The settle reads its windows off the live blocks, and the widths it refused
// the spread by came off the coarse ones, which mid-drag name the panel before
// the anchor reached chr2: chr2 measured 0px and the refusal went back to chr1.
test('a spread refused mid-drag goes onto the contig that is widest now', async () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  const { rows, host } = twoRows([
    display([pairing('chr1', 'chr1'), pairing('chr2', 'chr9')]),
  ])
  place(rows[0]!, 200_000, 1_000_000)
  installSyntenyFollow(host)
  await settle()
  await settle()

  rows[0]!.holdCoarseBlocks()
  rows[1]!.holdCoarseBlocks()
  place(rows[0]!, 900_000, 1_700_000)
  rows[1]!.releaseCoarseBlocks()
  rows[0]!.releaseCoarseBlocks()
  await settle()
  await settle()

  expect(host.followReport.partial?.following).toBe('chr2')
  expect(shown(rows[1]!)).toEqual(['chr9'])
})

test('inside an inverted alignment the row keeps its orientation', async () => {
  const { rows, host } = twoRows([
    display([
      {
        refName: 'chr1',
        start: 300_000,
        end: 700_000,
        mateRefName: 'chr1',
        mateStart: 300_000,
        mateEnd: 700_000,
        strand: -1,
      },
    ]),
  ])
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  place(rows[0]!, 400_000, 600_000)
  installSyntenyFollow(host)
  await settle()
  expect(shown(rows[1]!)).toEqual(['chr1'])
  expect(rows[1]!.displayedRegions.some(r => r.reversed)).toBe(false)
})
