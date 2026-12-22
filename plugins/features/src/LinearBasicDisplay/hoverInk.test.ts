import { setConf } from '@jbrowse/core/configuration'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { SimpleFeature } from '@jbrowse/core/util'
import { originTailId } from '@jbrowse/core/util/originCut'

import { LITERAL } from '../RenderFeatureDataRPC/colorClasses.ts'
import { packRenderArrays } from '../RenderFeatureDataRPC/packRenderArrays.ts'
import {
  labelsMap,
  makeFeatureData,
  makeFlatbushItem,
  makeSubfeatureInfo,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { createLoadedDisplay, rightClick } from './testEnv.ts'

import type {
  ArrowData,
  LineData,
  RectData,
} from '../RenderFeatureDataRPC/packRenderArrays.ts'

const ctgA = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10_000 }

function rect(
  over: Partial<RectData> & Pick<RectData, 'start' | 'end' | 'y' | 'height'>,
): RectData {
  return {
    color: 0xff_80_40_ff,
    colorClass: LITERAL,
    strand: 0,
    flatbushIdx: 0,
    labelRowsAbove: 0,
    ...over,
  }
}

/**
 * One gene of two transcripts at bp 1000-2000, and a tall spacer whose rows
 * give the fixed-height display something to scroll. `GENE1` is baked 200px wide against a
 * 100px-wide gene, so the name overhangs its glyph the way the packer reserved.
 */
function geneData() {
  const rects = [
    rect({ start: 1000, end: 1500, y: 0, height: 10, childOrdinal: 0 }),
    rect({ start: 1600, end: 2000, y: 15, height: 10, childOrdinal: 1 }),
    rect({ start: 3000, end: 3200, y: 0, height: 300, flatbushIdx: 1 }),
  ]
  return makeFeatureData({
    ...packRenderArrays(rects, [], [], 0, Number.MAX_SAFE_INTEGER),
    flatbushItems: [
      makeFlatbushItem({
        featureId: 'g1',
        startBp: 1000,
        endBp: 2000,
        topPx: 0,
        bottomPx: 25,
        featureHeightPx: 25,
        name: 'GENE1',
      }),
      makeFlatbushItem({
        featureId: 'spacer',
        startBp: 3000,
        endBp: 3200,
        topPx: 0,
        bottomPx: 300,
        featureHeightPx: 300,
      }),
    ],
    subfeatureInfos: [
      makeSubfeatureInfo({
        featureId: 't0',
        parentFeatureId: 'g1',
        childOrdinal: 0,
        startBp: 1000,
        endBp: 1500,
        topPx: 0,
        bottomPx: 10,
      }),
      makeSubfeatureInfo({
        featureId: 't1',
        parentFeatureId: 'g1',
        childOrdinal: 1,
        startBp: 1600,
        endBp: 2000,
        topPx: 15,
        bottomPx: 25,
      }),
    ],
    floatingLabelsData: labelsMap({
      g1: {
        featureId: 'g1',
        minX: 1000,
        maxX: 2000,
        topY: 0,
        featureHeight: 25,
        nameLabel: { text: 'GENE1', textWidth: 200 },
      },
    }),
    labelKinds: { name: true, description: false, subfeature: false },
    featureCount: 2,
  })
}

// bpPerPx 10 over an 800px viewport starting at bp 0, so the gene's 1000-2000
// lands on 100-200 and every expectation below reads off that.
function setUp() {
  const { display, view, session } = createLoadedDisplay({
    config: { heightMode: 'fixed' },
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [{ data: geneData() }],
  })
  view.settleCoarseBlocks()
  return { display, view, session }
}

test("a hovered feature's box spans its glyph and the name overhanging it", () => {
  const { display } = setUp()
  expect(display.hoverInk).toEqual([])

  display.setHover('g1', undefined, ['GENE1'])

  // 100-200 is the glyph, 100-300 the name; 0-25 the two transcript rows, and
  // the name's row runs to 38.
  expect(display.hoverInk).toEqual([
    { left: 100, top: 0, width: 200, height: 38 },
  ])
})

test('a subfeature hover lights that transcript alone', () => {
  const { display } = setUp()

  display.setHover('g1', 't1', ['t1'])

  expect(display.hoverInk).toEqual([
    { left: 160, top: 15, width: 40, height: 10 },
  ])
})

// The chrome clips nothing, so a box taller than the canvas would paint over
// the track below; the scroll-locked layer this replaces clipped it.
test('a box taller than the canvas stops at its bottom edge', () => {
  const { display } = setUp()

  display.setHover('spacer', undefined, ['spacer'])

  // The packer puts the spacer's row under the gene's, at y 50, and its 300px
  // box runs well past the canvas.
  expect(display.renderState.canvasHeight).toBe(100)
  expect(display.hoverInk).toEqual([
    { left: 300, top: 50, width: 20, height: 50 },
  ])
})

test('a hovered feature scrolled off the canvas lights nothing', () => {
  const { display } = setUp()
  display.setHover('g1', undefined, ['GENE1'])
  expect(display.hoverInk).toHaveLength(1)

  display.setScrollTop(200)

  expect(display.scrollTop).toBe(200)
  expect(display.hoverInk).toEqual([])
})

// The box comes off `renderDataMap`, so it travels with a glyph still easing
// toward its row; taking the settled `laidOutDataMap` would park it on the
// destination and wait there.
test('the box follows the rows a Y morph is still moving', () => {
  const { display } = setUp()
  display.setHover('g1', undefined, ['GENE1'])

  display.beginYMorph(new Map([['g1', 40]]), 0)
  display.setMorphProgress(0)

  expect(display.hoverInk).toEqual([
    { left: 100, top: 40, width: 200, height: 38 },
  ])

  display.setMorphProgress(1)
  expect(display.hoverInk[0]!.top).toBe(0)
})

test("the open context menu's target stays lit with the hover cleared", () => {
  const { display } = setUp()
  const item = display.laidOutDataMap.get(0)!.flatbushItems[0]!

  rightClick(display, item)

  expect(display.hoveredFeature).toBeUndefined()
  expect(display.hoverInk).toEqual([
    { left: 100, top: 0, width: 200, height: 38 },
  ])
})

test('pinnedInk lights one box per pinned feature', () => {
  const { display } = setUp()
  expect(display.pinnedInk).toEqual([])

  display.setFeatureHighlights([
    { refName: 'ctgA', featureId: 'g1' },
    { refName: 'ctgA', featureId: 'spacer' },
  ])

  expect(display.pinnedInk).toEqual([
    { left: 100, top: 0, width: 200, height: 38 },
    { left: 300, top: 50, width: 20, height: 50 },
  ])
})

// A pin resolves off the fetched data, which reaches further than the regions
// the view shows; only the shown ones are walked for ink.
test('a pinned feature on another reference sequence lights nothing', () => {
  const { display } = setUp()
  display.setRpcData(
    1,
    makeFeatureData({
      ...packRenderArrays(
        [rect({ start: 1000, end: 2000, y: 0, height: 10 })],
        [],
        [],
        0,
        Number.MAX_SAFE_INTEGER,
      ),
      flatbushItems: [
        makeFlatbushItem({
          featureId: 'gB',
          startBp: 1000,
          endBp: 2000,
          topPx: 0,
          bottomPx: 10,
        }),
      ],
      featureCount: 1,
    }),
    { ...ctgA, refName: 'ctgB' },
  )

  display.setFeatureHighlights([{ refName: 'ctgB', featureId: 'gB' }])

  expect(display.highlightedFeatureIdSet.has('gB')).toBe(true)
  expect(display.pinnedInk).toEqual([])
})

// The accent box says which features an unapplied solo has collected. Applying
// it leaves only those features on screen, which says it without a box.
test('soloInk lights the collection while the solo is pending, and drops it once applied', () => {
  const { display, view } = setUp()
  expect(display.soloInk).toEqual([])

  display.toggleSoloFeature('g1')

  expect(display.soloInk).toEqual([
    { left: 100, top: 0, width: 200, height: 38 },
  ])

  display.applySolo()
  // The solo is a fetch input, so the applied view is what the refetch brings
  // back: the box has to be gone once those features are all that is drawn.
  display.setRpcData(0, geneData(), ctgA)
  view.settleCoarseBlocks()

  expect(display.soloApplied).toBe(true)
  expect(display.soloInk).toEqual([])
})

test("selectionInk boxes the session's selected feature", () => {
  const { display, session } = setUp()
  expect(display.selectionInk).toEqual([])

  const g1 = new SimpleFeature({
    uniqueId: 'g1',
    refName: 'ctgA',
    start: 1000,
    end: 2000,
  })
  session.setSelection(g1, display.parentTrack.configuration.trackId)

  expect(display.selectedFeatureId).toBe('g1')
  expect(display.selectionInk).toEqual([
    { left: 100, top: 0, width: 200, height: 38 },
  ])
})

test('a feature selected in another track boxes nothing, whatever its id', () => {
  const { display, session } = setUp()
  session.setSelection(
    new SimpleFeature({
      uniqueId: 'g1',
      refName: 'ctgA',
      start: 1000,
      end: 2000,
    }),
    'another-track',
  )

  expect(display.selectedFeatureId).toBeUndefined()
  expect(display.selectionInk).toEqual([])
})

// The rest of this file builds rects only.
describe('a family other than rect still inks', () => {
  const stroke = { color: 0xff_20_20_20, colorClass: LITERAL, flatbushIdx: 0 }

  function primitiveOnly(over: { lines?: LineData[]; arrows?: ArrowData[] }) {
    return makeFeatureData({
      ...packRenderArrays(
        [],
        over.lines ?? [],
        over.arrows ?? [],
        0,
        Number.MAX_SAFE_INTEGER,
      ),
      flatbushItems: [
        makeFlatbushItem({
          featureId: 'g1',
          startBp: 1000,
          endBp: 2000,
          bottomPx: 10,
          featureHeightPx: 10,
        }),
      ],
    })
  }

  function inkOf(data: ReturnType<typeof primitiveOnly>) {
    const { display, view } = createLoadedDisplay({
      config: { heightMode: 'fixed' },
      view: { bpPerPx: 10, offsetPx: 0 },
      regions: [{ data }],
    })
    view.settleCoarseBlocks()
    display.setHover('g1', undefined, [])
    return display.hoverInk
  }

  it('boxes a feature drawn as an intron line', () => {
    const ink = inkOf(
      primitiveOnly({
        lines: [
          {
            ...stroke,
            start: 1000,
            end: 2000,
            y: 5,
            height: 10,
            direction: 1,
            labelRowsAbove: 0,
          },
        ],
      }),
    )
    expect(ink).toHaveLength(1)
    // 100-200 is the span; the half-stroke either side is the line's own ink
    expect(ink[0]).toMatchObject({ left: 97.5, width: 105 })
  })

  it('boxes a feature drawn as a strand arrow', () => {
    const ink = inkOf(
      primitiveOnly({
        arrows: [
          {
            ...stroke,
            x: 2000,
            y: 5,
            height: 10,
            widthBp: 1000,
            direction: 1,
            labelRowsAbove: 0,
          },
        ],
      }),
    )
    expect(ink).toHaveLength(1)
    // the arrowhead sits just past the span's 200px end
    expect(ink[0]).toMatchObject({ left: 200, width: 7 })
  })
})

test('the tooltip drops a row the drawn name already says', () => {
  const { display } = setUp()

  display.setHover('g1', undefined, ['GENE1', 'exon 2/3'])
  expect(display.shownTooltipLines).toEqual(['exon 2/3'])

  display.setHover('g1', undefined, ['GENE1'])
  expect(display.shownTooltipLines).toBeUndefined()
})

// The label rows are placed a scroll bucket past the canvas either way, so a
// name can be placed and out of sight.
test('the tooltip keeps a name scrolled off the canvas', () => {
  const { display } = setUp()
  const data = geneData()
  data.floatingLabelsData.set('spacer', {
    featureId: 'spacer',
    minX: 3000,
    maxX: 3200,
    topY: 0,
    featureHeight: 300,
    nameLabel: { text: 'SPACER', textWidth: 40 },
  })
  display.setRpcData(0, data, ctgA)

  display.setHover('spacer', undefined, ['SPACER'])
  expect(display.shownTooltipLines).toEqual(['SPACER'])

  display.setScrollTop(300)
  expect(display.shownTooltipLines).toBeUndefined()
})

test('tooltip.show off opens no tooltip, and the hover stays', () => {
  const { display } = setUp()
  display.setHover('g1', undefined, ['exon 2/3'])
  expect(display.shownTooltipLines).toEqual(['exon 2/3'])

  setConf(display, ['tooltip', 'show'], false)
  expect(display.shownTooltipLines).toBeUndefined()
  expect(display.featureIdUnderMouse).toBe('g1')
})

test('the tooltip keeps a name its label does not draw', () => {
  const { display } = setUp()
  display.setShowNames(false)
  display.setShowDescriptions(false)

  display.setHover('g1', undefined, ['GENE1'])
  expect(display.shownTooltipLines).toEqual(['GENE1'])
})

// A ring of the circular view draws these records itself, so an overlay
// label's size has to travel on the record.
test('a floating label record carries its own overlay size', () => {
  const { display } = setUp()
  const data = geneData()
  data.floatingLabelsData.set('t0', {
    featureId: 't0',
    minX: 1000,
    maxX: 1500,
    topY: 0,
    featureHeight: 8,
    parentFeatureId: 'g1',
    subfeatureLabel: {
      text: 'VP1',
      textWidth: 20,
      isOverlay: true,
    },
  })
  display.setRpcData(0, data, ctgA)

  const label = display
    .floatingLabels(resolvePalette())
    .find(l => l.featureId === 't0')
  expect(label).toMatchObject({ text: 'VP1', fontSize: 9 })
})

describe('a part whose label a sibling’s knocks out', () => {
  // An LTR and the body containing it, both labelled from bp 1000, so the
  // body's label lands on the LTR's and is the one dropped.
  const parts = [
    { featureId: 'ltr', endBp: 1500, childOrdinal: 0 },
    { featureId: 'internal', endBp: 2000, childOrdinal: 1 },
  ]

  function repeatData() {
    return makeFeatureData({
      ...packRenderArrays(
        parts.map(({ endBp, childOrdinal }) =>
          rect({ start: 1000, end: endBp, y: 0, height: 10, childOrdinal }),
        ),
        [],
        [],
        0,
        Number.MAX_SAFE_INTEGER,
      ),
      flatbushItems: [
        makeFlatbushItem({
          featureId: 'rep',
          startBp: 1000,
          endBp: 2000,
          topPx: 0,
          bottomPx: 10,
          featureHeightPx: 10,
        }),
      ],
      subfeatureInfos: parts.map(({ featureId, endBp, childOrdinal }) =>
        makeSubfeatureInfo({
          featureId,
          parentFeatureId: 'rep',
          childOrdinal,
          startBp: 1000,
          endBp,
        }),
      ),
      floatingLabelsData: new Map(
        parts.map(({ featureId, endBp }) => [
          featureId,
          {
            featureId,
            minX: 1000,
            maxX: endBp,
            topY: 0,
            featureHeight: 10,
            parentFeatureId: 'rep',
            sharesLabelRow: true,
            subfeatureLabel: {
              text: featureId,
              textWidth: 40,
              isOverlay: true,
            },
          },
        ]),
      ),
      labelKinds: { name: false, description: false, subfeature: true },
      featureCount: 1,
    })
  }

  function setUpRepeat() {
    const { display, view } = createLoadedDisplay({
      config: { heightMode: 'fixed' },
      view: { bpPerPx: 10, offsetPx: 0 },
      regions: [{ data: repeatData() }],
    })
    view.settleCoarseBlocks()
    return display
  }

  it('stays in the tooltip', () => {
    const display = setUpRepeat()
    expect(display.floatingLabels(resolvePalette()).map(l => l.text)).toEqual([
      'ltr',
    ])

    display.setHover('rep', 'internal', ['REP', 'internal'])
    expect(display.shownTooltipLines).toEqual(['REP', 'internal'])

    display.setHover('rep', 'ltr', ['REP', 'ltr'])
    expect(display.shownTooltipLines).toEqual(['REP'])
  })

  it('is boxed without the label it does not draw', () => {
    const display = setUpRepeat()
    display.setHover('rep', 'internal', [])
    expect(display.hoverInk).toEqual([
      { left: 100, top: 0, width: 100, height: 10 },
    ])
  })
})

describe('a feature cut at a circular origin', () => {
  const tail = originTailId('f')

  function pieceData(featureId: string, startBp: number, endBp: number) {
    return {
      ...packRenderArrays(
        [rect({ start: startBp, end: endBp, y: 0, height: 10 })],
        [],
        [],
        0,
        Number.MAX_SAFE_INTEGER,
      ),
      flatbushItems: [
        makeFlatbushItem({
          featureId,
          startBp,
          endBp,
          topPx: 0,
          bottomPx: 10,
          featureHeightPx: 10,
          name: 'F',
        }),
      ],
      floatingLabelsData: labelsMap({
        [featureId]: {
          featureId,
          minX: startBp,
          maxX: endBp,
          topY: 0,
          featureHeight: 10,
          nameLabel: { text: 'F', textWidth: 20 },
        },
      }),
      labelKinds: { name: true, description: false, subfeature: false },
      featureCount: 1,
    }
  }

  function setUpPieces() {
    const { display, view } = createLoadedDisplay({
      config: { heightMode: 'fixed' },
      view: { bpPerPx: 10, offsetPx: 0 },
      regions: [
        { start: 9000, end: 10_000, data: pieceData('f', 9500, 10_000) },
        { start: 0, end: 1000, data: pieceData(tail, 0, 500) },
      ],
    })
    view.settleCoarseBlocks()
    return display
  }

  it.each(['f', tail])('collects both pieces for a solo off %s', id => {
    const display = setUpPieces()
    display.toggleSoloFeature(id)
    expect(display.soloFeatureCount).toBe(1)
    expect(display.soloInk).toHaveLength(2)
  })

  // The contig's end, then its start again: the overlay names the piece
  // before the origin and leaves the piece past it unnamed.
  it('boxes the piece past the origin without the name it does not draw', () => {
    const display = setUpPieces()
    expect(
      display.floatingLabels(resolvePalette()).map(l => l.featureId),
    ).toEqual(['f'])

    display.setHover(tail, undefined, [])
    expect(display.hoverInk).toEqual([expect.objectContaining({ height: 10 })])
  })
})
