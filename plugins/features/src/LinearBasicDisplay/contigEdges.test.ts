import {
  makeFeatureData,
  makeFlatbushItem,
  packStackedGenes,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { fittedLabelBox } from './components/labelPositioning.ts'
import { maxBottom } from './layoutQueries.ts'
import { OFFSCREEN_Y } from './rowPlacement.ts'
import { createLoadedDisplay } from './testEnv.ts'

import type { RegionWithData } from './components/labelPositioning.ts'
import type { TestRegion } from './testEnv.ts'

type Gene = Parameters<typeof packStackedGenes>[0][number]
type ShownRegion = TestRegion & { reversed?: boolean }

const gene = (name: string, startBp: number, endBp: number): Gene => ({
  featureId: name,
  startBp,
  endBp,
  isoforms: 1,
})

const LONG = 'LONGGENENAME'

const region = (
  refName: string,
  start: number,
  genes: Gene[],
  reversed = false,
): ShownRegion => ({
  refName,
  start,
  end: start + 300,
  reversed,
  data: packStackedGenes(genes),
})

// At 1 bp/px, a last contig filling the view out.
function show(regions: ShownRegion[], config: Record<string, unknown> = {}) {
  const { display, view } = createLoadedDisplay({
    config: { heightMode: 'fixed', ...config },
    view: { bpPerPx: 1, offsetPx: 0 },
    regions: [...regions, { refName: 'ctgZ', start: 0, end: 300 }],
  })
  view.settleCoarseBlocks()
  display.endAnimation()
  return { display, view }
}

type Shown = ReturnType<typeof show>

function namesOf({ display }: Shown) {
  return display.labelPlacement.flatMap(({ featureId, labels }) =>
    labels.map(l => ({ featureId, ...fittedLabelBox(l, 11) })),
  )
}

// Each body where its region clips it.
function bodiesOf({ display, view }: Shown) {
  return view.visibleBlocks.flatMap((block: RegionWithData) =>
    (
      display.laidOutDataMap.get(block.displayedRegionIndex)?.flatbushItems ??
      []
    ).map(item => {
      const px = [item.startBp, item.endBp].map(bp =>
        block.reversed
          ? block.screenStartPx + block.end - bp
          : block.screenStartPx + bp - block.start,
      )
      return {
        featureId: item.featureId,
        left: Math.max(Math.min(...px), block.screenStartPx),
        right: Math.min(Math.max(...px), block.screenEndPx),
        top: item.topPx,
        bottom: item.topPx + item.featureHeightPx,
      }
    }),
  )
}

// The pairs of a name and another gene's name or body that print over each
// other.
function overprints(shown: Shown) {
  const names = namesOf(shown)
  const meets = (
    a: { left: number; right: number; top: number; bottom: number },
    b: { left: number; right: number; top: number; bottom: number },
  ) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  return names.flatMap((name, i) =>
    [...names.slice(i + 1), ...bodiesOf(shown)]
      .filter(o => o.featureId !== name.featureId && meets(name, o))
      .map(o => `${name.featureId} over ${o.featureId}`),
  )
}

const topOf = ({ display }: Shown, index: number, id: string) =>
  display.laidOutDataMap
    .get(index)!
    .flatbushItems.find(item => item.featureId === id)!.topPx

describe('a name running past its region', () => {
  test.each<[string, ShownRegion[]]>([
    [
      'the next contig',
      [
        region('ctgA', 0, [gene(LONG, 270, 280)]),
        region('ctgB', 0, [gene('SECOND', 5, 25)]),
      ],
    ],
    [
      'a contig past an empty one',
      [
        region('ctgA', 0, [gene('LONGGENENAME'.repeat(6), 290, 298)]),
        region('ctgB', 0, []),
        region('ctgC', 0, [gene('SECOND', 5, 25)]),
      ],
    ],
    [
      "a circular contig's start shown after its end",
      [
        region('ctgA', 9700, [gene(LONG, 9970, 9980)]),
        region('ctgA', 0, [gene('SECOND', 5, 25)]),
      ],
    ],
    [
      'two flipped contigs',
      [
        region('ctgB', 0, [gene(LONG, 20, 30)], true),
        region('ctgA', 0, [gene('SECOND', 275, 295)], true),
      ],
    ],
    [
      'a forward contig after a flipped one',
      [
        region('ctgA', 0, [gene(LONG, 20, 30)], true),
        region('ctgB', 0, [gene('SECOND', 5, 25)]),
      ],
    ],
    [
      'a flipped contig after a forward one',
      [
        region('ctgA', 0, [gene(LONG, 270, 280)]),
        region('ctgB', 0, [gene('SECOND', 275, 295)], true),
      ],
    ],
    [
      'a contig between two regions of its own',
      [
        region('ctgA', 0, [gene(LONG, 270, 280)]),
        region('ctgB', 0, [gene('SECOND', 5, 25), gene(`${LONG}B`, 270, 280)]),
        region('ctgA', 5000, [gene('THIRD', 5005, 5025)]),
      ],
    ],
    [
      'the same sequence shown again',
      [0, 1].map(() =>
        region('ctgA', 0, [gene('SECOND', 5, 25), gene(LONG, 270, 280)]),
      ),
    ],
  ])('stacks clear of %s, and stays drawn', (_label, regions) => {
    const shown = show(regions)
    expect(overprints(shown)).toEqual([])
    expect(new Set(namesOf(shown).map(n => n.featureId))).toEqual(
      new Set(
        regions.flatMap(r => r.data!.flatbushItems!.map(f => f.featureId)),
      ),
    )
  })

  it('shares a row with a contig it does not reach a gene of', () => {
    const shown = show([
      region('ctgA', 0, [gene(LONG, 270, 280)]),
      region('ctgB', 0, [gene('SECOND', 200, 220)]),
    ])
    expect(topOf(shown, 0, LONG)).toBe(topOf(shown, 1, 'SECOND'))
  })

  it('clears a gene the region end cuts, whose name starts at the edge', () => {
    const shown = show([
      region('ctgA', 0, [gene(LONG, 270, 5000)]),
      region('ctgB', 0, [gene('SECOND', 5, 25)]),
    ])
    expect(overprints(shown)).toEqual([])
    expect(namesOf(shown)).toHaveLength(2)
  })

  it('stacks clear within a section', () => {
    const stranded = (name: string, a: number, b: number, strand: number) => ({
      ...gene(name, a, b),
      strand,
    })
    const shown = show(
      [
        region('ctgA', 0, [
          stranded(LONG, 270, 280, 1),
          stranded(`${LONG}R`, 270, 280, -1),
        ]),
        region('ctgB', 0, [
          stranded('SECOND', 5, 25, 1),
          stranded('THIRD', 5, 25, -1),
        ]),
      ],
      { facet: 'strand' },
    )
    expect(shown.display.facet).toBeDefined()
    expect(overprints(shown)).toEqual([])
    expect(namesOf(shown)).toHaveLength(4)
  })
})

// Two genes under a px wide at the end of a contig, where the box of each was
// cut to nothing and both took the top row.
it.each([false, true])(
  'stacks genes overlapping in the last px of a contig, flipped: %s',
  reversed => {
    const [startBp, endBp] = reversed ? [0, 1] : [299, 300]
    const contig = (refName: string) =>
      region(
        refName,
        0,
        [
          gene(`${refName}-A`, startBp, endBp),
          gene(`${refName}-B`, startBp, endBp),
        ],
        reversed,
      )
    // ctgA twice, so its regions share rows with names hidden too
    const shown = show([contig('ctgA'), contig('ctgB'), contig('ctgA')])
    for (const named of [true, false]) {
      shown.display.setShowNames(named)
      for (const [i, refName] of ['ctgA', 'ctgB'].entries()) {
        expect(topOf(shown, i, `${refName}-A`)).not.toBe(
          topOf(shown, i, `${refName}-B`),
        )
      }
    }
  },
)

// The view draws the middle region whether or not it has arrived, so the last
// region of ctgA sits past it.
describe('a name running past regions of a contig with one missing between', () => {
  const missing: ShownRegion = { refName: 'ctgA', start: 1000, end: 1300 }
  it.each<[string, ShownRegion]>([
    ['not fetched', missing],
    ['holding nothing', region('ctgA', 1000, [])],
  ])('stacks clear of the next contig, the region %s', (_label, middle) => {
    const { display, view } = createLoadedDisplay({
      config: { heightMode: 'fixed' },
      regions: [
        region('ctgA', 0, [gene('FIRST', 20, 60)]),
        middle,
        region('ctgA', 2000, [gene(LONG, 2270, 2280)]),
        region('ctgB', 0, [gene('SECOND', 5, 25)]),
      ],
    })
    view.setWidth(1200)
    view.setNewView(1, 0)
    view.settleCoarseBlocks()
    display.endAnimation()
    const shown = { display, view }
    expect(namesOf(shown)).toHaveLength(3)
    expect(overprints(shown)).toEqual([])
  })
})

// Chromosomes 1 to 3 of hg38 in a whole-genome view. SF3B1's name runs into
// chromosome 3 and ends within a name's clearance of SETD2, which was refused
// the top row for its name alone and slid a third of a row down.
it('stacks genes of one height in whole rows across contigs', () => {
  const genes: Record<string, [string, number, number][]> = {
    chr2: [
      ['SF3B1', 197389783, 197435028],
      ['IDH1', 208236228, 208255071],
    ],
    chr3: [
      ['VHL', 10141777, 10153667],
      ['MLH1', 36993517, 37050846],
      ['CTNNB1', 41199504, 41240443],
      ['SETD2', 47016435, 47164113],
      ['BAP1', 52401007, 52410008],
    ],
  }
  const lengths = {
    chr1: 248956422,
    chr2: 242193529,
    chr3: 198295559,
    rest: 2398824322,
  }
  const bpPerPx = 3088269832 / 1388
  const { display } = createLoadedDisplay({
    config: { heightMode: 'fixed' },
    view: { bpPerPx, offsetPx: 0 },
    regions: Object.entries(lengths).map(([refName, end]) => ({
      refName,
      start: 0,
      end,
      data: packStackedGenes(
        (genes[refName] ?? []).map(([name, startBp, endBp]) =>
          gene(name, startBp, endBp),
        ),
      ),
    })),
  })
  // the view held the zoom, or SF3B1's name would not reach
  expect(display.layoutInputs.bpPerPx).toBe(bpPerPx)
  const items = [...display.laidOutDataMap.values()].flatMap(
    data => data.flatbushItems,
  )
  expect(items).toHaveLength(7)
  const tops = new Set(items.map(item => item.topPx))
  expect([...tops].filter(top => top % 30 !== 0)).toEqual([])
})

// Each gene starts within a name's clearance of where the last one ends.
it('stacks genes of one height in whole rows in one contig', () => {
  const genes = [gene('A', 0, 99), gene('B', 100, 199), gene('C', 200, 299)]
  const shown = show([region('ctgA', 0, genes)])
  expect(genes.map(g => topOf(shown, 0, g.featureId))).toEqual([0, 30, 0])
})

// LONG's name reaches ctgB, so both contigs share rows.
it.each([0, 2])(
  'a gene %i bp into a contig shares a row with one ending the last contig',
  startBp => {
    const shown = show([
      region('ctgA', 0, [gene('END', 100, 300), gene(LONG, 250, 280)]),
      region('ctgB', 0, [gene('START', startBp, 200)]),
    ])
    expect(topOf(shown, 0, LONG)).toBe(30)
    expect(topOf(shown, 1, 'START')).toBe(topOf(shown, 0, 'END'))
  },
)

describe('one feature drawn in two places', () => {
  it('keeps one row where its sequence is shown twice', () => {
    const genes = [gene('A', 0, 200), gene('B', 100, 290), gene(LONG, 250, 280)]
    const shown = show([region('ctgA', 0, genes), region('ctgA', 0, genes)])
    for (const { featureId } of genes) {
      expect(topOf(shown, 0, featureId)).toBe(topOf(shown, 1, featureId))
    }
  })

  it('keeps one row across a circular origin', () => {
    const shown = show([
      region('ctgA', 9700, [gene(LONG, 9970, 10_000)]),
      region('ctgA', 0, [
        { ...gene(`${LONG}-origin`, 0, 80), name: LONG },
        gene('SECOND', 20, 60),
      ]),
    ])
    expect(topOf(shown, 0, LONG)).toBe(topOf(shown, 1, `${LONG}-origin`))
    expect(topOf(shown, 1, 'SECOND')).not.toBe(topOf(shown, 0, LONG))
  })

  // 4 px of the gene show in the second copy, too few to name it there.
  it.each<[string, ShownRegion[]]>([
    [
      'the next copy',
      [
        region('ctgA', 0, [gene(LONG, 270, 300)]),
        region('ctgA', 296, [gene(LONG, 270, 300), gene('SECOND', 300, 360)]),
      ],
    ],
    [
      'a flipped copy',
      [
        { ...region('ctgA', 0, [gene(LONG, 296, 340)]), end: 304 },
        region(
          'ctgA',
          0,
          [gene(LONG, 296, 340), gene('SECOND', 230, 294)],
          true,
        ),
      ],
    ],
  ])('keeps its name clear of a gene beside %s, a sliver', (_copy, regions) => {
    const shown = show(regions)
    expect(
      namesOf(shown)
        .map(n => n.featureId)
        .sort(),
    ).toEqual([LONG, 'SECOND'])
    expect(overprints(shown)).toEqual([])
  })

  // 30 marks on one pixel fold into a pile. The second copy of the sequence
  // shows only four of them, too few to fold.
  it('folds a pile in the copy showing all of it and stacks the rest in the other', () => {
    const marks = (n: number) =>
      makeFeatureData({
        flatbushItems: Array.from({ length: n }, (_, i) =>
          makeFlatbushItem({
            featureId: `m${i}`,
            type: 'SNV',
            startBp: 199.5 - i / 100,
            endBp: 200,
            densityFade: true,
          }),
        ),
      })
    const { display } = show([
      { refName: 'ctgA', start: 0, end: 300, data: marks(30) },
      { refName: 'ctgA', start: 0, end: 300, data: marks(4) },
    ])
    const tops = (index: number) =>
      display.laidOutDataMap.get(index)!.flatbushItems.map(item => item.topPx)
    expect(new Set(tops(0))).toEqual(new Set([0]))
    expect(new Set(tops(1)).size).toBe(4)
    expect(tops(1)).not.toContain(OFFSCREEN_Y)
  })
})

// A name costs a neighbour rows only where it is drawn, and a body never does:
// its region clips it.
it('packs every contig as if alone with the names hidden', () => {
  const genes = (seed: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const start = (i * 97 + seed * 31) % 280
      return { ...gene(`${seed}-${i}`, start, start + 20 + i), strand: 1 }
    })
  const rows = (shown: Shown, index: number) =>
    shown.display.laidOutDataMap
      .get(index)!
      .flatbushItems.map(item => item.topPx)
  const together = show([1, 2, 3].map(n => region(`ctg${n}`, 0, genes(n))))
  together.display.setShowNames(false)
  for (const n of [1, 2, 3]) {
    const alone = show([region(`ctg${n}`, 0, genes(n))])
    alone.display.setShowNames(false)
    expect(rows(together, n - 1)).toEqual(rows(alone, 0))
  }
})

// About 519 bp/px, three loci filling the view. RPL27 runs into the first from
// the left and FRY into the second, each drawing a few px.
describe('a gene the edge of a displayed region clips', () => {
  const loci = [
    { refName: 'chr17', start: 43_000_000, end: 43_180_000 },
    { refName: 'chr13', start: 32_280_000, end: 32_460_000 },
    { refName: 'chr17', start: 7_620_000, end: 7_675_200 },
  ]
  const BRCA1 = gene('BRCA1', 43_044_294, 43_125_364)
  const RPL27 = gene('RPL27', 42_998_418, 43_002_959)
  const FRY = gene('FRY', 32_031_000, 32_283_500)
  const TP53 = gene('TP53', 7_668_420, 7_687_490)
  const inView = (genes: Gene[], reversed = false) => {
    const regions = loci.map(({ refName, start, end }) => ({
      refName,
      start,
      end,
      reversed,
      data: packStackedGenes(
        genes.filter(g => g.startBp < end && g.endBp > start),
      ),
    }))
    const { display, view } = createLoadedDisplay({
      config: { heightMode: 'fixed' },
      view: { bpPerPx: 519, offsetPx: 0 },
      regions: reversed ? regions.toReversed() : regions,
    })
    view.settleCoarseBlocks()
    display.endAnimation()
    expect(display.layoutInputs.bpPerPx).toBe(519)
    return { display, view }
  }

  it('is named from that edge in the first region, and clear of the divider in the next', () => {
    const shown = inView([RPL27, BRCA1, FRY, TP53])
    const left = Object.fromEntries(
      namesOf(shown).map(n => [n.featureId, Math.round(n.left)]),
    )
    expect(left).toMatchObject({ RPL27: 0, FRY: 351 })
    expect(overprints(shown)).toEqual([])
  })

  it('is named from that edge in a flipped first region', () => {
    const cut = gene('CUT', 7_672_000, 7_690_000)
    const shown = inView([BRCA1, FRY, cut], true)
    expect(namesOf(shown)).toContainEqual(
      expect.objectContaining({ featureId: 'CUT', left: 0 }),
    )
    expect(overprints(shown)).toEqual([])
  })

  // 4 px at 519 bp/px, a px short of a name
  it.each([
    ['left', 'first', gene('CUT', 42_990_000, 43_002_076)],
    ['right', 'first', gene('CUT', 43_177_924, 43_190_000)],
    ['left', 'last', gene('CUT', 7_610_000, 7_622_076)],
    ['right', 'last', gene('CUT', 7_673_124, 7_690_000)],
  ])(
    'goes unnamed as a sliver at the %s end of the %s region, and no note says the fit hid it',
    (_end, _region, cut) => {
      const { display, view } = inView([BRCA1, FRY, cut])
      expect(
        namesOf({ display, view })
          .map(n => n.featureId)
          .sort(),
      ).toEqual(['BRCA1', 'FRY'])
      display.setHeightMode('fit')
      display.setHeight(300)
      expect(display.fitNote).toBeUndefined()
      expect(display.labelFitHints.names).toBeUndefined()
    },
  )

  it('is named at the right end of the last region, clear of its neighbour', () => {
    const shown = inView([
      BRCA1,
      FRY,
      TP53,
      gene('WRAP53', 7_671_000, 7_704_000),
    ])
    const names = namesOf(shown)
    expect(names.map(n => n.featureId).sort()).toEqual([
      'BRCA1',
      'FRY',
      'TP53',
      'WRAP53',
    ])
    expect(overprints(shown)).toEqual([])
  })
})

// The first region fills the view; the second arrives once a pan reaches it.
it('holds placed genes still as a pan brings the next region in', () => {
  const { display, view } = createLoadedDisplay({
    config: { heightMode: 'fixed' },
    regions: [
      { refName: 'ctgA', start: 0, end: 1000 },
      {
        refName: 'ctgB',
        start: 0,
        end: 1000,
        data: packStackedGenes([gene('SECOND', 5, 25), gene('THIRD', 30, 90)]),
      },
    ],
  })
  view.setWidth(800)
  view.setNewView(1, 1100)
  const [ctgA] = view.displayedRegions
  const placed = () =>
    display.laidOutDataMap.get(1)!.flatbushItems.map(item => item.topPx)
  expect(display.viewportWithinLoadedData).toBe(true)
  const before = placed()

  view.scrollTo(700)
  expect(display.viewportWithinLoadedData).toBe(false)
  display.setRpcData(0, packStackedGenes([gene(LONG, 970, 980)]), ctgA)
  expect(placed()).toEqual(before)
  expect(topOf({ display, view }, 0, LONG)).toBeGreaterThan(0)
})

// ctgA is the first region of both views, so nothing about it says the view
// moved but the store emptying between them.
it('draws a genome the same whatever order it arrives in, opened from a locus on its first contig', () => {
  const genome = Array.from({ length: 8 }, (_, n) => ({
    assemblyName: 'volvox',
    refName: `ctg${'ABCDEFGH'[n]!}`,
    start: 0,
    end: 100,
  }))
  const genes = genome.map(({ refName }) =>
    packStackedGenes([
      gene(`${refName}-1`, 5, 15),
      gene(`${refName}-2-LONG`, 40, 60),
      gene(`${refName}-3-LONG`, 80, 95),
    ]),
  )
  const topsOf = (order: number[]) => {
    const { display, view } = createLoadedDisplay({
      config: { heightMode: 'fixed' },
      regions: [region('ctgA', 5000, [gene('LOCUS', 5010, 5100)])],
    })
    view.setWidth(800)
    view.settleCoarseBlocks()
    expect(display.viewportWithinLoadedData).toBe(true)
    expect(topOf({ display, view }, 0, 'LOCUS')).toBe(0)

    view.setDisplayedRegions(genome)
    view.setNewView(1, 0)
    expect(display.rpcDataMap.size).toBe(0)
    for (const n of order) {
      display.setRpcData(n, genes[n]!, view.displayedRegions[n])
    }
    return genome.map((_, n) =>
      display.laidOutDataMap.get(n)!.flatbushItems.map(item => item.topPx),
    )
  }
  const inOrder = topsOf([0, 1, 2, 3, 4, 5, 6, 7])
  expect(topsOf([0, 5, 2, 7, 4, 1, 6, 3])).toEqual(inOrder)
  expect(topsOf([7, 6, 5, 4, 3, 2, 1, 0])).toEqual(inOrder)
})

it("drops a contig's last description by its gap to the next contig, as within one", () => {
  const described = (genes: ReturnType<typeof gene>[], widths: number[]) => {
    const data = packStackedGenes(genes)
    genes.forEach(({ featureId }, i) => {
      data.floatingLabelsData.get(featureId)!.descriptionLabel = {
        text: 'about',
        textWidth: widths[i]!,
      }
    })
    return data
  }
  const kept = (regions: TestRegion[]) => {
    const { display, view } = createLoadedDisplay({ regions })
    view.setWidth(800)
    view.setNewView(1, 0)
    view.settleCoarseBlocks()
    display.setHeightMode('fit')
    const full = maxBottom(display.baseLaidOutDataMap)
    const labels = maxBottom(display.fitLabelsOnlyLayout)
    display.setHeight(Math.round((full + labels) / 2))
    return [...display.fitDescriptionsLayout.values()]
      .flatMap(d => [...d.floatingLabelsData.values()])
      .filter(l => l.descriptionLabel)
      .map(l => l.featureId)
  }
  const all = [gene('b', 270, 275), gene('c', 305, 400), gene('d', 550, 560)]
  const one = kept([
    { refName: 'ctgA', start: 0, end: 800, data: described(all, [150, 50, 1]) },
  ])
  const two = kept([
    { refName: 'ctgA', start: 0, end: 300, data: described([all[0]!], [150]) },
    {
      refName: 'ctgB',
      start: 300,
      end: 800,
      data: described(all.slice(1), [50, 1]),
    },
  ])
  expect(one).toContain('c')
  expect(one).not.toContain('b')
  expect(two).toEqual(one)
})

it('keeps no description that runs past the next feature', () => {
  const data = packStackedGenes([gene('a', 10, 20), gene('b', 60, 400)])
  for (const label of data.floatingLabelsData.values()) {
    label.descriptionLabel = { text: 'about', textWidth: 100 }
  }
  const { display, view } = createLoadedDisplay({
    regions: [{ refName: 'ctgA', start: 0, end: 800, data }],
  })
  view.setWidth(800)
  view.setNewView(1, 0)
  view.settleCoarseBlocks()
  display.setHeightMode('fit')
  const full = maxBottom(display.baseLaidOutDataMap)
  display.setHeight(Math.ceil(full) - 1)
  expect(display.fitStage.level).toBe('descriptions')
  expect(
    [...display.fitStage.layout.get(0)!.floatingLabelsData.values()]
      .filter(l => l.descriptionLabel)
      .map(l => l.featureId),
  ).toEqual(['b'])
})
