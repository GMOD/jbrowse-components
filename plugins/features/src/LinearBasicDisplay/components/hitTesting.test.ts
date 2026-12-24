import { LABEL_FONT_SIZE } from '../../RenderFeatureDataRPC/constants.ts'
import {
  makeAminoAcidOverlayItem,
  makeFeatureData,
  makeFlatbushItem,
  makeSubfeatureInfo,
} from '../../RenderFeatureDataRPC/testUtils.ts'
import {
  buildFeatureFlatbushIndex,
  buildSubfeatureFlatbushIndex,
  labelHit,
  performMultiRegionHitDetection,
  regionBpPerPx,
} from './hitTesting.ts'
import { placeDisplayLabels } from './labelPositioning.ts'

import type {
  AminoAcidOverlayItem,
  FeatureDataResult,
  FlatbushItem,
  SubfeatureInfo,
} from '../../RenderFeatureDataRPC/rpcTypes.ts'
import type { FlatbushRegionIndexes, VisibleBlock } from './hitTesting.ts'
import type { LabelPlacementContext } from './labelPositioning.ts'

function makeItem(
  featureId: string,
  startBp: number,
  endBp: number,
  topPx: number,
  bottomPx: number,
): FlatbushItem {
  return makeFlatbushItem({
    featureId,
    startBp,
    endBp,
    topPx,
    bottomPx,
    featureHeightPx: bottomPx - topPx,
  })
}

function makeSub(
  featureId: string,
  parentFeatureId: string,
  startBp: number,
  endBp: number,
  topPx: number,
  bottomPx: number,
): SubfeatureInfo {
  return makeSubfeatureInfo({
    featureId,
    parentFeatureId,
    startBp,
    endBp,
    topPx,
    bottomPx,
  })
}

function makeData(
  flatbushItems: FlatbushItem[],
  subfeatureInfos: SubfeatureInfo[] = [],
  aminoAcidOverlay?: AminoAcidOverlayItem[],
): FeatureDataResult {
  return makeFeatureData({ flatbushItems, subfeatureInfos, aminoAcidOverlay })
}

function makeRegion(
  displayedRegionIndex: number,
  start: number,
  end: number,
  screenStartPx: number,
  screenEndPx: number,
  reversed?: boolean,
): VisibleBlock {
  return {
    refName: 'ctgA',
    displayedRegionIndex,
    start,
    end,
    reversed,
    assemblyName: 'volvox',
    screenStartPx,
    screenEndPx,
  }
}

function buildIndexes(
  laidOutDataMap: Map<number, FeatureDataResult>,
  regions: VisibleBlock[],
): Map<number, FlatbushRegionIndexes> {
  const out = new Map<number, FlatbushRegionIndexes>()
  for (const vr of regions) {
    const data = laidOutDataMap.get(vr.displayedRegionIndex)
    if (data) {
      out.set(vr.displayedRegionIndex, {
        feature: buildFeatureFlatbushIndex(
          data.flatbushItems,
          regionBpPerPx(vr),
        ),
        subfeature: buildSubfeatureFlatbushIndex(data.subfeatureInfos),
      })
    }
  }
  return out
}

const DEFAULT_LABELS: LabelPlacementContext = {
  showLabels: true,
  showDescriptions: false,
  showSubfeatureLabels: false,
  fontSize: LABEL_FONT_SIZE,
}

// Labels are hit where the display placed them, so the hit test is handed
// the placement the display would draw.
function hit(
  laidOutDataMap: Map<number, FeatureDataResult>,
  regions: VisibleBlock[],
  mouseXPx: number,
  yPos: number,
  labels: LabelPlacementContext = DEFAULT_LABELS,
) {
  const right = Math.max(0, ...regions.map(r => r.screenEndPx))
  return performMultiRegionHitDetection(
    laidOutDataMap,
    buildIndexes(laidOutDataMap, regions),
    regions,
    mouseXPx,
    yPos,
    {
      placement: placeDisplayLabels(regions, laidOutDataMap, labels, right),
      dataMap: laidOutDataMap,
      fontSize: labels.fontSize,
    },
  )
}

test('hits feature at correct coordinates', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    320,
    10,
  )
  expect(result!.feature.featureId).toBe('gene1')
})

test('misses when clicking outside feature bounds', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    10,
    10,
  )
  expect(result).toBeUndefined()
})

test('misses when clicking below feature', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    320,
    25,
  )
  expect(result).toBeUndefined()
})

test('returns correct displayedRegionIndex', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  const result = hit(
    new Map([[7, data]]),
    [makeRegion(7, 0, 10000, 0, 800)],
    320,
    10,
  )
  expect(result).toBeDefined()
  if (result) {
    expect(result.displayedRegionIndex).toBe(7)
  }
})

test('skips regions where mouseX is outside screen bounds', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  const laidOutDataMap = new Map([[0, data]])
  const region = makeRegion(0, 0, 10000, 100, 500)

  expect(hit(laidOutDataMap, [region], 50, 10)).toBeUndefined()
  expect(hit(laidOutDataMap, [region], 250, 10)).toBeDefined()
})

test('hits subfeature when within subfeature bounds', () => {
  const parent = makeItem('gene1', 1000, 5000, 0, 30)
  const sub = makeSub('mRNA1', 'gene1', 2000, 3000, 5, 15)
  const data = makeData([parent], [sub])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    200,
    10,
  )
  expect(result!.feature.featureId).toBe('gene1')
  expect(result!.subfeature!.featureId).toBe('mRNA1')
})

test('overlapping same-row subfeatures: topmost (last painted) wins', () => {
  // The body registers first and the LTR paints on top, so the hit has to resolve
  // to the LTR rather than whichever match Flatbush yields first.
  const parent = makeItem('repeat1', 1000, 5000, 0, 20)
  const body = makeSub('body', 'repeat1', 1000, 5000, 0, 20)
  const ltr = makeSub('ltr', 'repeat1', 1000, 2000, 0, 20)
  const data = makeData([parent], [body, ltr])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    120, // ≈1500bp, inside both the body (1000-5000) and the LTR (1000-2000)
    10,
  )
  expect(result!.subfeature!.featureId).toBe('ltr')
})

test('overlapping features: the hit feature keeps its own topmost subfeature', () => {
  // Collapsed mode packs both genes onto row 0, so the topmost subfeature at this
  // point is gene2's while the feature resolves to gene1; gene1's own transcript
  // still has to be the one reported.
  const gene2 = makeItem('gene2', 1500, 6000, 0, 20)
  const gene1 = makeItem('gene1', 1000, 5000, 0, 20)
  const mrna1 = makeSub('mRNA1', 'gene1', 1000, 5000, 0, 20)
  const mrna2 = makeSub('mRNA2', 'gene2', 1500, 6000, 0, 20)
  const data = makeData([gene2, gene1], [mrna1, mrna2])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    160, // ≈2000bp, inside both genes and both transcripts
    10,
  )
  expect(result!.feature.featureId).toBe('gene1')
  expect(result!.subfeature!.featureId).toBe('mRNA1')
})

// A subfeature names the record's id however deep it sits. Named after the
// intermediate container instead, it draws and labels as before and simply never
// resolves — no hover, no highlight scope, no subfeature rows on the menu.
test('pairs a subfeature named after the record, at any nesting depth', () => {
  const record = makeItem('match1', 1000, 5000, 0, 20)
  const nested = makeSub('part1', 'match1', 2000, 3000, 0, 20)
  const result = hit(
    new Map([[0, makeData([record], [nested])]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    200, // ≈2500bp, inside both
    10,
  )
  expect(result!.subfeature!.featureId).toBe('part1')
})

test('drops a subfeature naming a container instead of the record', () => {
  const record = makeItem('match1', 1000, 5000, 0, 20)
  // 'inner' is a container between the record and this part, and the gate pairs
  // on the record's id alone.
  const nested = makeSub('part1', 'inner', 2000, 3000, 0, 20)
  const result = hit(
    new Map([[0, makeData([record], [nested])]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    200,
    10,
  )
  expect(result!.feature.featureId).toBe('match1')
  expect(result!.subfeature).toBeUndefined()
})

test('returns no subfeature when outside subfeature but inside feature', () => {
  const parent = makeItem('gene1', 1000, 5000, 0, 30)
  const sub = makeSub('mRNA1', 'gene1', 2000, 3000, 5, 15)
  const data = makeData([parent], [sub])
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    120,
    25,
  )
  expect(result!.feature.featureId).toBe('gene1')
  expect(result!.subfeature).toBeUndefined()
})

test('returns no hit when laidOutDataMap is empty', () => {
  const result = hit(new Map(), [makeRegion(0, 0, 10000, 0, 800)], 400, 10)
  expect(result).toBeUndefined()
})

test('returns no hit when no visible regions', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  const result = hit(new Map([[0, data]]), [], 400, 10)
  expect(result).toBeUndefined()
})

test('multi-region selects correct region', () => {
  const data1 = makeData([makeItem('geneA', 100, 400, 0, 20)])
  const data2 = makeData([makeItem('geneB', 100, 400, 0, 20)])
  const laidOutDataMap = new Map([
    [0, data1],
    [1, data2],
  ])
  const regions = [
    makeRegion(0, 0, 1000, 0, 400),
    makeRegion(1, 0, 1000, 400, 800),
  ]

  const hitR0 = hit(laidOutDataMap, regions, 100, 10)
  expect(hitR0).toBeDefined()
  if (hitR0) {
    expect(hitR0.feature.featureId).toBe('geneA')
    expect(hitR0.displayedRegionIndex).toBe(0)
  }

  const hitR1 = hit(laidOutDataMap, regions, 500, 10)
  expect(hitR1).toBeDefined()
  if (hitR1) {
    expect(hitR1.feature.featureId).toBe('geneB')
    expect(hitR1.displayedRegionIndex).toBe(1)
  }
})

test('adjacent regions: shared boundary pixel goes to the later region', () => {
  // regionA ends and regionB starts at screen px 400, and the mouse there must
  // hit regionB or every boundary click steals into the earlier region.
  const dataA = makeData([makeItem('geneA', 0, 1000, 0, 20)])
  const dataB = makeData([makeItem('geneB', 0, 1000, 0, 20)])
  const laidOutDataMap = new Map([
    [0, dataA],
    [1, dataB],
  ])
  const regions = [
    makeRegion(0, 0, 1000, 0, 400),
    makeRegion(1, 0, 1000, 400, 800),
  ]

  const boundary = hit(laidOutDataMap, regions, 400, 10)
  expect(boundary).toBeDefined()
  if (boundary) {
    expect(boundary.feature.featureId).toBe('geneB')
    expect(boundary.displayedRegionIndex).toBe(1)
  }
})

test('multi-region continues to next region when first has no hit', () => {
  // Region 0 is within X range but has no feature at Y=999; region 1 has one.
  const data1 = makeData([makeItem('geneA', 100, 400, 0, 20)])
  const data2 = makeData([makeItem('geneB', 100, 400, 0, 20)])
  const laidOutDataMap = new Map([
    [0, data1],
    [1, data2],
  ])
  const regions = [
    makeRegion(0, 0, 1000, 0, 800),
    makeRegion(1, 0, 1000, 0, 800),
  ]

  expect(hit(laidOutDataMap, regions, 100, 999)).toBeUndefined()
  const h = hit(laidOutDataMap, regions, 100, 10)
  expect(h).toBeDefined()
  if (h) {
    expect(h.feature.featureId).toBe('geneA')
    expect(h.displayedRegionIndex).toBe(0)
  }
})

function makeAa(
  aminoAcid: string,
  startBp: number,
  endBp: number,
  proteinIndex: number,
): AminoAcidOverlayItem {
  return makeAminoAcidOverlayItem({
    aminoAcid,
    startBp,
    endBp,
    proteinIndex,
  })
}

test('returns the amino-acid codon under the cursor', () => {
  const data = makeData(
    [makeItem('gene1', 1000, 5000, 0, 20)],
    [],
    [makeAa('M', 1000, 1003, 0), makeAa('K', 1003, 1006, 1)],
  )
  // 0.10025 frac of 10000bp ≈ 1002.5bp → inside the first codon (1000-1003)
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    80,
    10,
  )
  expect(result).toBeDefined()
  if (result) {
    expect(result.feature.featureId).toBe('gene1')
    expect(result.peptide?.aminoAcid).toBe('M')
  }
})

test('no peptide when feature hit but no codon under cursor', () => {
  const data = makeData(
    [makeItem('gene1', 1000, 5000, 0, 20)],
    [],
    [makeAa('M', 1000, 1003, 0)],
  )
  // 4000bp is inside the feature but past the only codon
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    320,
    10,
  )
  expect(result).toBeDefined()
  if (result) {
    expect(result.feature.featureId).toBe('gene1')
    expect(result.peptide).toBeUndefined()
  }
})

test('bpPos is floored to an integer even when the mouse pixel maps to a fractional base', () => {
  const data = makeData([makeItem('gene1', 1000, 5000, 0, 20)])
  // 81px of an 800px-wide, 10000bp region -> bpPos 1012.5, a fractional base the
  // HGVS formatter would render as `c.93.66`.
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    81,
    10,
  )
  expect(result).toBeDefined()
  if (result) {
    expect(result.bpPos).toBe(1012)
    expect(Number.isInteger(result.bpPos)).toBe(true)
  }
})

// The only encoding LGV emits: start < end, with the flip in `reversed`.
test('handles reversed region with explicit flag', () => {
  // Reversed flag set + start<end: mouseX=500 maps to vr.end - 0.625*span = 3750
  const data = makeData([makeItem('gene1', 3000, 4000, 0, 20)])
  const region = makeRegion(0, 0, 10000, 0, 800, true)
  const result = hit(new Map([[0, data]]), [region], 500, 10)
  expect(result!.feature.featureId).toBe('gene1')
})

// Reversed, base b paints across pixels ((end-b-1)/bpPerPx, (end-b)/bpPerPx], so
// the coordinate a pixel inverts to lands in (b, b+1] and flooring it names b+1.
test('reversed base zoom resolves each pixel column to the base painted there', () => {
  // 10bp across 100px, flipped: base 1009 is leftmost, 1000 rightmost.
  const data = makeData([makeItem('gene1', 1000, 1010, 0, 20)])
  const region = makeRegion(0, 1000, 1010, 0, 100, true)
  const bpAt = (x: number) => {
    const result = hit(new Map([[0, data]]), [region], x, 10)
    return result?.bpPos
  }
  expect(bpAt(0)).toBe(1009)
  expect(bpAt(5)).toBe(1009)
  expect(bpAt(9.9)).toBe(1009)
  expect(bpAt(10)).toBe(1008)
  expect(bpAt(99.9)).toBe(1000)
})

test('at base zoom the hit box ends a pad past the feature, not a base past it', () => {
  // 20px per base: the feature paints 2000..4000px, its pad 4px either side.
  const data = makeData([makeItem('gene1', 100, 200, 0, 20)])
  const region = makeRegion(0, 0, 500, 0, 10000)
  const hitAt = (x: number) =>
    hit(new Map([[0, data]]), [region], x, 10)?.feature.featureId
  expect(hitAt(1998)).toBe('gene1')
  expect(hitAt(4002)).toBe('gene1')
  expect(hitAt(4010)).toBeUndefined()
  expect(hitAt(4019)).toBeUndefined()
})

test("the strand arrow's tip, 7px past the 3' end, answers hover", () => {
  // 1bp per px: the feature paints 100..200px, its arrow 200..207px.
  const plus = makeFlatbushItem({
    featureId: 'plus',
    startBp: 100,
    endBp: 200,
    bottomPx: 20,
    strand: 1,
  })
  const region = makeRegion(0, 0, 1000, 0, 1000)
  const hitAt = (item: FlatbushItem, x: number) =>
    hit(new Map([[0, makeData([item])]]), [region], x, 10)?.feature.featureId
  expect(hitAt(plus, 206)).toBe('plus')
  expect(hitAt(plus, 96)).toBe('plus')
  expect(hitAt(plus, 94)).toBeUndefined()
  const minus = { ...plus, featureId: 'minus', strand: -1 }
  expect(hitAt(minus, 94)).toBe('minus')
  expect(hitAt(minus, 206)).toBeUndefined()
})

test("a gene's arrow answers hover below the repeat gate", () => {
  const item = makeFlatbushItem({
    featureId: 'gene',
    startBp: 100,
    endBp: 110,
    bottomPx: 20,
    strand: 1,
    gene: true,
  })
  const region = makeRegion(0, 0, 1000, 0, 1000)
  const hitAt = (i: FlatbushItem, x: number) =>
    hit(new Map([[0, makeData([i])]]), [region], x, 10)?.feature.featureId
  expect(hitAt(item, 116)).toBe('gene')
  expect(hitAt({ ...item, gene: false }, 116)).toBeUndefined()
})

test('forward base zoom resolves each pixel column to the base painted there', () => {
  const data = makeData([makeItem('gene1', 1000, 1010, 0, 20)])
  const region = makeRegion(0, 1000, 1010, 0, 100)
  const bpAt = (x: number) => {
    const result = hit(new Map([[0, data]]), [region], x, 10)
    return result?.bpPos
  }
  expect(bpAt(0)).toBe(1000)
  expect(bpAt(9.9)).toBe(1000)
  expect(bpAt(10)).toBe(1001)
  expect(bpAt(99.9)).toBe(1009)
})

function makeDataWithLabel(
  flatbushItems: FlatbushItem[],
  labelTextWidth: number,
): FeatureDataResult {
  const data = makeData(flatbushItems)
  const item = flatbushItems[0]!
  return {
    ...data,
    floatingLabelsData: new Map([
      [
        item.featureId,
        {
          featureId: item.featureId,
          minX: item.startBp,
          maxX: item.endBp,
          topY: 0,
          featureHeight: item.bottomPx - item.topPx,
          nameLabel: {
            text: 'longname',
            color: '#000',
            textWidth: labelTextWidth,
          },
        },
      ],
    ]),
    labelKinds: { name: true, description: false, subfeature: false },
  }
}

test('hit pad expands hit area on both sides of small features', () => {
  // 1 bp/px, feature 1000-1010. HIT_PAD_PX=4 so hit zone is 996..1014.
  const data = makeData([makeItem('gene1', 1000, 1010, 0, 20)])
  const region = makeRegion(0, 0, 2000, 0, 2000) // 1 bp/px
  expect(hit(new Map([[0, data]]), [region], 997, 10)?.feature.featureId).toBe(
    'gene1',
  )
  expect(hit(new Map([[0, data]]), [region], 1013, 10)?.feature.featureId).toBe(
    'gene1',
  )
  expect(hit(new Map([[0, data]]), [region], 990, 10)).toBeUndefined()
  expect(hit(new Map([[0, data]]), [region], 1020, 10)).toBeUndefined()
})

test('hit pad expands un-stranded features equally', () => {
  const data = makeData([makeItem('region1', 500, 502, 0, 20)])
  const region = makeRegion(0, 0, 2000, 0, 2000) // 1 bp/px
  expect(hit(new Map([[0, data]]), [region], 498, 10)?.feature.featureId).toBe(
    'region1',
  )
  expect(hit(new Map([[0, data]]), [region], 505, 10)?.feature.featureId).toBe(
    'region1',
  )
})

// The 20px-tall feature's name hangs below it, from 22px down.
const LABEL_LINE_Y = 27

test('a label is hit past its feature, on its own line', () => {
  const data = makeDataWithLabel([makeItem('gene1', 1000, 1100, 0, 20)], 200)
  const at = (y: number) =>
    hit(new Map([[0, data]]), [makeRegion(0, 0, 10000, 0, 800)], 250, y)
  expect(at(LABEL_LINE_Y)?.feature.featureId).toBe('gene1')
  expect(at(10)).toBeUndefined()
})

// Reversed, a label still draws to the right of its feature on screen.
test('a label is hit right of its feature in a reversed region', () => {
  const data = makeDataWithLabel([makeItem('gene1', 1000, 1100, 0, 20)], 50)
  const regions = [makeRegion(0, 0, 10000, 0, 800, true)]
  const at = (x: number) =>
    hit(new Map([[0, data]]), regions, x, LABEL_LINE_Y)?.feature
  expect(at(730)?.featureId).toBe('gene1')
  expect(at(690)).toBeUndefined()
})

test('labelHit reads the base under the cursor through the label region', () => {
  const item = makeItem('gene1', 1000, 1100, 0, 20)
  const forward = labelHit(item, makeRegion(0, 0, 10000, 0, 800), 750)
  expect(forward).toMatchObject({
    feature: item,
    subfeature: undefined,
    peptide: undefined,
    bpPos: 9375,
    bpPerPx: 12.5,
    displayedRegionIndex: 0,
  })
  expect(labelHit(item, makeRegion(0, 0, 10000, 0, 800, true), 750).bpPos).toBe(
    624,
  )
})

test('a hidden label is not hit', () => {
  const data = makeDataWithLabel([makeItem('gene1', 1000, 1100, 0, 20)], 200)
  const result = hit(
    new Map([[0, data]]),
    [makeRegion(0, 0, 10000, 0, 800)],
    250,
    LABEL_LINE_Y,
    { ...DEFAULT_LABELS, showLabels: false },
  )
  expect(result).toBeUndefined()
})

// 20bp features every 30bp at 10 bp/px: each paints 2px with 1px between, so
// every pad covers its neighbours.
test("a feature under the cursor beats its neighbours' padding", () => {
  const items = Array.from({ length: 10 }, (_, i) =>
    makeItem(`t${i}`, 1000 + i * 30, 1020 + i * 30, 0, 20),
  )
  const region = makeRegion(0, 0, 10000, 0, 1000)
  const hitAt = (x: number) =>
    hit(new Map([[0, makeData(items)]]), [region], x, 10)?.feature.featureId
  items.forEach((item, i) => {
    expect(hitAt((item.startBp + 10) / 10)).toBe(`t${i}`)
  })
  // the gap after t3 runs from 111 to 112px
  expect(hitAt(111.2)).toBe('t3')
  expect(hitAt(111.8)).toBe('t4')
})

const TOP_ROW_Y = 10

function hitIds(items: FlatbushItem[], region: VisibleBlock, xs: number[]) {
  const data = new Map([[0, makeData(items)]])
  return xs.map(x => hit(data, [region], x, TOP_ROW_Y)?.feature.featureId)
}

// 100 bp/px: `small` starts at px 300 and paints 2px, 4px of padding round it.
test.each([false, true])(
  'a small feature painted over a long one keeps its padding, reversed %s',
  reversed => {
    const long = makeItem('long', 10000, 60000, 0, 20)
    const small = makeItem('small', 30001, 30002, 0, 20)
    const region = makeRegion(0, 0, 100000, 0, 1000, reversed)
    const at = (items: FlatbushItem[], px: number[]) =>
      hitIds(
        items,
        region,
        px.map(x => (reversed ? 1000 - x : x)),
      )
    expect(at([long, small], [297, 300, 301, 303, 304])).toEqual(
      Array.from({ length: 5 }, () => 'small'),
    )
    expect(at([long, small], [290, 310])).toEqual(['long', 'long'])
    // painted under it, the small one shows nothing to aim at
    expect(at([small, long], [297, 301, 304])).toEqual(['long', 'long', 'long'])
  },
)

test('small features over a long one each answer their own ink', () => {
  const long = makeItem('long', 0, 100000, 0, 20)
  const small = Array.from({ length: 5 }, (_, i) =>
    makeItem(`s${i}`, 30000 + i * 300, 30010 + i * 300, 0, 20),
  )
  const region = makeRegion(0, 0, 100000, 0, 1000)
  const xs = small.flatMap((_, i) => [300.5 + i * 3, 301.5 + i * 3])
  const ids = small.flatMap((_, i) => [`s${i}`, `s${i}`])
  expect(hitIds(small, region, xs)).toEqual(ids)
  expect(hitIds([long, ...small], region, xs)).toEqual(ids)
})
