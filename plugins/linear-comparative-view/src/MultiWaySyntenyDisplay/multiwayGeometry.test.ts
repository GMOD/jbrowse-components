import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_I,
  CIGAR_M,
  CIGAR_X,
} from '@jbrowse/cigar-utils'
import { categoricalColor } from '@jbrowse/core/ui/colors'
import { SimpleFeature, assembleLocString } from '@jbrowse/core/util'
import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'
import {
  abgrAlpha,
  cssColorToABGR,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { UNIVERSAL_FIELD_PRESETS } from '@jbrowse/core/util/colorScale'
import { RECT_FLAG_INSET } from '@jbrowse/plugin-features'
import {
  CIGAR_OP_D,
  CIGAR_OP_I,
  SyntenyFeature,
  attributeTooltipLines,
  clipFeatureToRegion,
  colorSchemes,
  comparativeFilter,
  createAttributeChannels,
  createComparativeColorFunction,
  writeFeatureChannels,
} from '@jbrowse/synteny-core'

import { drawSyntenyTrack } from '../LinearSyntenyDisplay/drawSyntenyTrack.ts'
import {
  interleaveInstances,
  packClickedOutlineInstances,
} from '../LinearSyntenyDisplay/instanceInterleave.ts'
import {
  INSTANCE_OFFSET_F32,
  INSTANCE_STRIDE_WORDS,
} from '../LinearSyntenyDisplay/shaders/syntenyFillStraight.iface.generated.ts'
import {
  KIND_BASE,
  KIND_CIGAR_D,
  KIND_CIGAR_I,
  KIND_CIGAR_X,
  KIND_MARKER,
} from '../LinearSyntenyRPC/syntenyKinds.ts'
import { liftAlignmentOps, multiWayFeaturesOf } from './MultiWayGetFeatures.ts'
import { NO_OPS } from './alignmentOps.ts'
import { LaneGene } from './geneGlyph.ts'
import { buildLanes, laneGeometry } from './laneStack.ts'
import { laneStackOn } from './laneStage.ts'
import { SPLIT_AT_GAP_BP, frameSpan, groupFeatures } from './layoutMultiWay.ts'
import {
  anchorRuleY,
  buildAnchorRule,
  buildBandCell,
  buildLaneCells,
  buildRibbonGeometry,
  buildTickGeometry,
  glyphHitAt,
  mismatchColor,
  ribbonEnds,
  ribbonFeatureId,
  ribbonInkOnScreen,
  ribbonSides,
  ribbonTooltip,
} from './multiwayGeometry.ts'
import {
  NO_LANE_TRACKS,
  PX_ORIGIN,
  glyphBlockRange,
  ribbonParams,
} from './multiwayRenderTypes.ts'
import { paintedRibbonColor } from './ribbonColorConfigSchema.ts'

import type { AssemblyGap } from './laneGaps.ts'
import type { BuildLanesOpts } from './laneStack.ts'
import type { LaneOpening, RowFrame, Span } from './layoutMultiWay.ts'
import type { MultiWayCell } from './multiwayRenderTypes.ts'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

jest.mock('@jbrowse/core/util', () => {
  const actual = jest.requireActual('@jbrowse/core/util')
  return {
    ...actual,
    assembleLocString: jest.fn(actual.assembleLocString),
  }
})

const WIDTH = 800

function opsOf(pairs: [number, number][]) {
  return Uint32Array.from(pairs.map(([len, op]) => (len << 4) | op))
}

function ops(...pairs: [number, number][]) {
  return opsOf(pairs)
}
const HEIGHT = 240

function ribbonData(cells: Map<string, MultiWayCell>, key: string) {
  const cell = cells.get(key)!
  if (cell.kind !== 'ribbons') {
    throw new Error(`${key} is not a ribbon cell`)
  }
  return cell.data
}

function pairFeature(
  name: string,
  start: number,
  end: number,
  { mate = 'peach', mateRef = 'Pp1', strand = 1 } = {},
) {
  return new SimpleFeature({
    uniqueId: `${name}-${mate}`,
    refName: 'chr1',
    start,
    end,
    strand,
    name,
    assemblyName: 'grape',
    mate: {
      assemblyName: mate,
      refName: mateRef,
      start: start + 1000,
      end: end + 1000,
    },
  })
}

// chr1:0-1000 across the canvas, 0.8 px/bp, clipped like `axisSpan`
const axisSpanOf = (refName: string, start: number, end: number) =>
  refName === 'chr1'
    ? ([
        (Math.min(Math.max(start, 0), 1000) / 1000) * WIDTH,
        (Math.min(Math.max(end, 0), 1000) / 1000) * WIDTH,
      ] as Span)
    : undefined

const peachFrame: RowFrame = {
  refName: 'Pp1',
  min: 1000,
  max: 2000,
  flipped: false,
  alsoOn: [],
  alsoOnMore: 0,
  alsoAt: [],
  fitMin: 1100,
  fitMax: 1400,
}
const cacaoFrame: RowFrame = { ...peachFrame, refName: 'Tc1' }

function stack({
  features,
  assemblyNames = ['grape', 'peach'],
  peach = peachFrame,
  cacao = cacaoFrame,
  contigOf = () => undefined,
  geneLabelPx = 0,
  layerPx = 0,
  anchorRow = 0,
}: {
  features: Feature[]
  assemblyNames?: string[]
  anchorRow?: number
  peach?: RowFrame
  cacao?: RowFrame
  contigOf?: BuildLanesOpts['contigOf']
  geneLabelPx?: number
  layerPx?: number
}) {
  const groups = groupFeatures(features)
  return buildLanes({
    assemblyNames,
    groups,
    anchorSpans: new Map(
      groups.map(g => [
        g.key,
        axisSpanOf('chr1', g.anchor.start, g.anchor.end)!,
      ]),
    ),
    rowFrames: new Map([
      ['peach', peach],
      ['cacao', cacao],
      ['lime', { ...cacaoFrame, refName: 'Lm1' }],
    ]),
    axisSpanOf,
    axisSegmentsOf: (refName: string, start: number, end: number) => {
      const span = axisSpanOf(refName, start, end)
      return span ? [{ start, end, px: span }] : []
    },
    anchorBpPerPx: 1,
    anchorRegionSpans: [axisSpanOf('chr1', 0, 1000)!],
    anchorRow,
    contigOf,
    refNameAliasOf: () => undefined,
    width: WIDTH,
    geometry: laneGeometry(HEIGHT, assemblyNames.length, {
      geneLabelPx,
      layerPx,
    }),
  })
}

/** the anchor's `regions` of chr1 fill the canvas, end to end, as a view lays them */
function regionStack({
  features,
  regions,
  assemblyNames = ['grape', 'peach'],
  anchorRow = 0,
  peach = peachFrame,
}: {
  features: Feature[]
  regions: { start: number; end: number; reversed?: boolean }[]
  assemblyNames?: string[]
  anchorRow?: number
  peach?: RowFrame
}) {
  const bp = regions.reduce((sum, r) => sum + r.end - r.start, 0)
  return laneStackOn(
    {
      layout: {
        displayedRegions: regions.map(r => ({
          assemblyName: 'grape',
          refName: 'chr1',
          ...r,
        })),
        bpPerPx: bp / WIDTH,
        offsetPx: 0,
        wholePx: false,
      },
      originPx: 0,
      width: WIDTH,
      anchorReversed: regions.every(r => !!r.reversed),
      canon: refName => refName,
    },
    {
      assemblyNames,
      anchorRow,
      groups: groupFeatures(features),
      rowFrames: new Map([['peach', peach]]),
      contigOf: () => undefined,
      refNameAliasOf: () => undefined,
      geometry: laneGeometry(HEIGHT, assemblyNames.length),
    },
  )
}

const goldenrod = { css: 'goldenrod', packed: cssColorToABGR('goldenrod') }
const fills = { fill: () => goldenrod, utr: () => goldenrod.packed }
const colors = {
  genes: fills,
  boxes: fills,
  stroke: 'black',
  divider: 'rgba(0,0,0,0.1)',
  sequence: 'grey',
}

describe('the ribbons', () => {
  test('an unnamed alignment group is labelled by its anchor locus, not the id its key falls back to', () => {
    const record = new SimpleFeature({
      uniqueId: 'adapter-internal-17',
      refName: 'chr1',
      start: 500,
      end: 600,
      strand: 1,
      assemblyName: 'grape',
      mate: { assemblyName: 'peach', refName: 'Pp1', start: 1500, end: 1600 },
    })
    const { targets } = buildRibbonGeometry({
      stack: stack({ features: [record] }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(targets.map(t => t.label)).toEqual(['grape chr1:501-600'])
  })

  test('join the anchor span to the mate span end to end, and a reverse pair crossed', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { strand: -1 }),
      ],
    })
    const { cells, layers, targets, groupTarget } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      drawCurves: false,
    })
    expect(layers.map(l => l.key)).toEqual(['ribbons:0'])
    const data = ribbonData(cells, 'ribbons:0')
    expect(data.instanceCount).toBe(2)
    // g1: anchor 80..160 px, mate 1100..1200 in a 1000bp frame → 80..160
    expect([data.bp1[0], data.bp2[0], data.bp4[0], data.bp3[0]]).toEqual([
      80, 160, 80, 160,
    ])
    // g2 reversed: the lower span hands its ends the other way round
    expect([data.bp1[1], data.bp2[1], data.bp4[1], data.bp3[1]]).toEqual([
      240, 320, 320, 240,
    ])
    expect([...data.kinds]).toEqual([KIND_BASE, KIND_BASE])
    expect(data.base0).toBe(0)
    expect(abgrAlpha(data.colors[0]!)).toBe(Math.round(0.3 * 255))
    expect(targets.map(t => t.groupKey)).toEqual(['g1', 'g2'])
    expect(targets[0]!.label).toBe('g1\ngrape chr1:101-200')
    expect([...data.instanceFeatureIdx]).toEqual([
      groupTarget.get('g1'),
      groupTarget.get('g2'),
    ])
    const [layer] = layers
    expect(layer!.yTop).toBe(s.lanes[0]!.glyphTop + s.glyphHeight)
    expect(layer!.height).toBe(s.lanes[1]!.glyphTop - layer!.yTop)
  })

  test('draw an array record of either strand untwisted, in the no-strand color, and never call it inverted', () => {
    const array = (name: string, start: number, end: number, strand: number) =>
      new SimpleFeature({
        ...pairFeature(name, start, end, { strand }).toJSON(),
        type: 'array',
      })
    const s = stack({
      features: [array('g1', 100, 200, 1), array('g2', 300, 400, -1)],
    })
    const { cells, targets, pairs } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      ribbonColorField: 'strand',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    expect([data.bp1[1], data.bp2[1], data.bp4[1], data.bp3[1]]).toEqual([
      240, 320, 240, 320,
    ])
    const none = withAbgrAlpha(
      cssColorToABGR(UNIVERSAL_FIELD_PRESETS.strand.scale.range[2]),
      Math.round(0.3 * 255),
    )
    expect([...data.colors]).toEqual([none, none])
    const pair = pairs.get('ribbons:0')![1]!
    const sides = ribbonSides(s.lanes[0]!, s.lanes[1]!, targets[1]!, pair)
    expect(sides).toHaveLength(2)
    expect(ribbonTooltip('g2', sides, pair.record, {})).not.toContain(
      'Inverted',
    )
  })

  test('share one target per group across every gutter, so a hover lights the group in all of them', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g1', 100, 200, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const { cells, targets } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(targets).toHaveLength(1)
    expect(ribbonData(cells, 'ribbons:0').instanceFeatureIdx[0]).toBe(0)
    expect(ribbonData(cells, 'ribbons:1').instanceFeatureIdx[0]).toBe(0)
  })

  test('bridge a group across a lane that places nothing for it', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200, { mate: 'cacao', mateRef: 'Tc1' }),
        pairFeature('g2', 300, 400),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const { cells, layers, groupTarget } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      drawCurves: false,
    })
    expect(layers.map(l => l.key)).toEqual([
      'ribbons:0',
      'ribbons:0>2',
      'ribbons:1',
    ])
    expect(ribbonData(cells, 'ribbons:0').instanceCount).toBe(1)
    const bridge = ribbonData(cells, 'ribbons:0>2')
    expect(bridge.instanceCount).toBe(1)
    expect(bridge.instanceFeatureIdx[0]).toBe(groupTarget.get('g1'))
    const adjacent = abgrAlpha(ribbonData(cells, 'ribbons:0').colors[0]!)
    expect(adjacent).toBe(Math.round(0.4 * 255))
    expect(abgrAlpha(bridge.colors[0]!)).toBeLessThan(adjacent / 2)
    const [anchorSpan] = s.lanes[0]!.placements.get('g1')!.spans
    const [cacaoSpan] = s.lanes[2]!.placements.get('g1')!.spans
    expect(s.lanes[1]!.placements.has('g1')).toBe(false)
    expect([bridge.bp1[0], bridge.bp2[0]]).toEqual(anchorSpan)
    expect([bridge.bp4[0], bridge.bp3[0]]).toEqual(cacaoSpan)
    expect(cacaoSpan).toEqual([80, 160])
    const layer = layers.find(l => l.key === 'ribbons:0>2')!
    expect(layer.yTop).toBe(s.lanes[0]!.glyphTop + s.glyphHeight)
    expect(layer.height).toBe(s.lanes[2]!.glyphTop - layer.yTop)
  })

  test('bridge a group to the nearest lane below that places it', () => {
    const { layers } = buildRibbonGeometry({
      stack: stack({
        features: [
          pairFeature('g1', 100, 200, { mate: 'cacao', mateRef: 'Tc1' }),
          pairFeature('g1', 100, 200, { mate: 'lime', mateRef: 'Lm1' }),
        ],
        assemblyNames: ['grape', 'peach', 'cacao', 'lime'],
      }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(layers.map(l => l.key)).toEqual([
      'ribbons:0',
      'ribbons:0>2',
      'ribbons:1',
      'ribbons:2',
    ])
  })

  test('do not bridge a nameless record: its group has one mate and no lane it is missing from', () => {
    const nameless = (
      id: string,
      mate: string,
      mateRef: string,
      start: number,
    ) =>
      new SimpleFeature({
        uniqueId: id,
        refName: 'chr1',
        start,
        end: start + 100,
        strand: 1,
        assemblyName: 'grape',
        mate: { assemblyName: mate, refName: mateRef, start: 1500, end: 1600 },
      })
    const s = stack({
      features: [
        nameless('r1', 'peach', 'Pp1', 100),
        nameless('r2', 'cacao', 'Tc1', 300),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1500,
      end: 1600,
      strand: 1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 1600 },
    })
    const { cells, layers } = buildRibbonGeometry({
      stack: s,
      laneLinks: new Map([['peach|cacao', { links: [link], ops: NO_OPS }]]),
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(s.lanes[1]!.placements.has('r2')).toBe(false)
    expect(s.lanes[2]!.placements.has('r2')).toBe(true)
    expect(layers.map(l => l.key)).toEqual(['ribbons:0', 'ribbons:1'])
    expect(ribbonData(cells, 'ribbons:0').instanceCount).toBe(1)
    expect(ribbonData(cells, 'ribbons:1').instanceCount).toBe(1)
  })

  test('a lane pair’s record of bases without a ribbon draws nothing beside its ribbon', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1500,
      end: 1600,
      strand: 1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 1600 },
    })
    const withoutRibbon = new SimpleFeature({
      uniqueId: 'without',
      refName: 'Pp1',
      start: 1500,
      end: 1500,
      type: 'withoutRibbon',
      repeatBpWithoutRibbon: 5000,
      mateRepeatBpWithoutRibbon: 0,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 1500 },
    })
    const { cells, targets } = buildRibbonGeometry({
      stack: s,
      laneLinks: new Map([
        ['peach|cacao', { links: [link, withoutRibbon], ops: NO_OPS }],
      ]),
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(ribbonData(cells, 'ribbons:1').instanceCount).toBe(1)
    expect(targets.map(t => t.feature.id())).not.toContain('without')
  })

  test('a lane pair’s own deletion is the gap between two tiles of its ribbon', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1500,
      end: 1600,
      strand: 1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 1580 },
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: new Map([
        [
          'peach|cacao',
          {
            links: [link],
            ops: new Map([
              ['link', ops([40, CIGAR_M], [20, CIGAR_D], [40, CIGAR_M])],
            ]),
          },
        ],
      ]),
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:1')
    expect([...data.kinds]).toEqual([KIND_BASE, KIND_BASE])
    // Pp1:1540-1560 left open over the one point Tc1:1540, at 0.8 px/bp from 1000
    expect([data.bp2[0], data.bp1[1], data.bp3[0], data.bp4[1]]).toEqual([
      432, 448, 432, 432,
    ])
  })

  test('a mismatch a pixel wide joins its two bases, however far out the lanes are', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1500,
      end: 1600,
      strand: 1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 1600 },
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: new Map([
        [
          'peach|cacao',
          {
            links: [link],
            ops: new Map([
              ['link', ops([50, CIGAR_EQ], [2, CIGAR_X], [48, CIGAR_EQ])],
            ]),
          },
        ],
      ]),
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:1')
    const mark = [...data.kinds].indexOf(KIND_CIGAR_X)
    expect([...data.kinds]).toEqual([KIND_BASE, KIND_CIGAR_X])
    // Pp1:1550-1552 onto Tc1:1550-1552, 1.6 px at 0.8 px/bp
    expect([
      data.bp1[mark],
      data.bp2[mark],
      data.bp4[mark],
      data.bp3[mark],
    ]).toEqual([440, 441.6, 440, 441.6].map(Math.fround))
    expect(data.colors[mark]).toBe(mismatchColor(undefined))
    expect(ribbonInkOnScreen(cells, WIDTH).mismatches).toBe(true)
    expect(ribbonInkOnScreen(cells, 400).mismatches).toBe(false)
  })

  test('a clicked ribbon is outlined along its matches, not at its mismatches', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1200,
      end: 1820,
      strand: 1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1200, end: 1800 },
    })
    const cigar: [number, number][] = [
      [100, CIGAR_EQ],
      [2, CIGAR_X],
      [198, CIGAR_EQ],
      [20, CIGAR_D],
      [100, CIGAR_EQ],
      [2, CIGAR_X],
      [198, CIGAR_EQ],
    ]
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: new Map([
        [
          'peach|cacao',
          { links: [link], ops: new Map([['link', opsOf(cigar)]]) },
        ],
      ]),
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:1')
    const clicked = data.instanceFeatureIdx[0]! + 1
    // Pp1:1200-1500 and Pp1:1520-1820 at 0.8 px/bp, either side of the deletion
    const edges = [160, 400, 416, 656]

    const strokedTops: number[] = []
    let path: number[] = []
    drawSyntenyTrack(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        beginPath() {
          path = []
        },
        closePath() {},
        moveTo(x) {
          path.push(x)
        },
        lineTo() {},
        bezierCurveTo() {},
        fill() {},
        stroke() {
          strokedTops.push(...path)
        },
      },
      data,
      {
        yTop: 0,
        height: 60,
        alpha: 1,
        fadeThinAlignments: true,
        hoveredFeatureId: 0,
        clickedFeatureId: clicked,
        offsetPx0: 0,
        offsetPx1: 0,
        bpPerPx0: 1,
        bpPerPx1: 1,
        drawCurves: false,
      },
      WIDTH,
      1000,
      '#fff',
    )
    expect(strokedTops).toEqual(edges)

    const outline = packClickedOutlineInstances(
      data,
      clicked,
      interleaveInstances(data),
    )
    const packed = new Float32Array(outline.buf)
    expect(
      Array.from({ length: outline.count }, (_, i) => [
        packed[i * INSTANCE_STRIDE_WORDS + INSTANCE_OFFSET_F32.bp1],
        packed[i * INSTANCE_STRIDE_WORDS + INSTANCE_OFFSET_F32.bp2],
      ]).flat(),
    ).toEqual(edges)
  })

  // 25 bp/px on both lanes, as a 10 kb window's 7 bp/px leaves a SNP under a pixel
  test('a mismatch narrower than a pixel draws nothing, and the ribbon around it is one flat band', () => {
    const wide = { min: 1000, max: 21_000 }
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
      peach: { ...peachFrame, ...wide },
      cacao: { ...cacaoFrame, ...wide },
    })
    const cluster: [number, number][] = [
      [1, CIGAR_X],
      [9, CIGAR_EQ],
      [1, CIGAR_X],
      [9, CIGAR_EQ],
      [1, CIGAR_X],
    ]
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1500,
      end: 3500,
      strand: 1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 3500 },
    })
    const build = (cigar: [number, number][]) =>
      buildRibbonGeometry({
        stack: s,
        laneLinks: new Map([
          [
            'peach|cacao',
            { links: [link], ops: new Map([['link', opsOf(cigar)]]) },
          ],
        ]),
        ribbonColor: 'grey',
        drawCurves: false,
      })
    const subPixel = build([
      ...cluster,
      [979, CIGAR_EQ],
      ...cluster,
      [979, CIGAR_EQ],
    ])
    expect([...ribbonData(subPixel.cells, 'ribbons:1').kinds]).toEqual([
      KIND_BASE,
    ])
    expect(ribbonInkOnScreen(subPixel.cells, WIDTH).mismatches).toBe(false)
    const wideOne = build([
      ...cluster,
      [949, CIGAR_EQ],
      [30, CIGAR_X],
      ...cluster,
      [979, CIGAR_EQ],
    ])
    const data = ribbonData(wideOne.cells, 'ribbons:1')
    expect([...data.kinds]).toEqual([KIND_BASE, KIND_CIGAR_X])
    // Pp1:2470-2500, its own 30 bp, at 0.04 px/bp from Pp1:1000
    expect([data.bp1[1], data.bp2[1]]).toEqual([58.8, 60].map(Math.fround))
    expect(ribbonInkOnScreen(wideOne.cells, WIDTH).mismatches).toBe(true)
  })

  test('a reverse anchor record’s insertion lands on the mate walked backwards', () => {
    const record = new SimpleFeature({
      uniqueId: 'r1',
      refName: 'chr1',
      start: 100,
      end: 200,
      strand: -1,
      assemblyName: 'grape',
      mate: { assemblyName: 'peach', refName: 'Pp1', start: 1100, end: 1220 },
    })
    const { cells } = buildRibbonGeometry({
      stack: stack({ features: [record] }),
      anchorOps: new Map([
        ['r1', ops([50, CIGAR_M], [20, CIGAR_I], [50, CIGAR_M])],
      ]),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    expect([...data.kinds]).toEqual([KIND_BASE, KIND_BASE])
    // the anchor meets itself at chr1:150; the mate opens 20 bp between the tiles
    expect([data.bp2[0], data.bp1[1]]).toEqual([120, 120])
    expect(Math.abs(data.bp3[0]! - data.bp4[1]!)).toBe(16)
  })

  // peach reaches Pp1:500-2500, so the band reaching Pp1:300 is cut at Pp1:500,
  // and two abutting match ops draw as that one band
  test.each([
    ['forward', 1, false, [[80, 720, -800, 200]]],
    ['reverse', -1, false, [[80, 720, 200, -800]]],
    ['reverse, flipped', -1, true, [[80, 720, 600, 1600]]],
  ])(
    'a %s record crossing the lane’s reach edge clips its band there',
    (_, strand, flipped, whole) => {
      const tiles = (...cigar: [number, number][]) => {
        const record = new SimpleFeature({
          uniqueId: 'r1',
          refName: 'chr1',
          start: 100,
          end: 900,
          strand,
          assemblyName: 'grape',
          mate: {
            assemblyName: 'peach',
            refName: 'Pp1',
            start: 300,
            end: 1100,
          },
        })
        const data = ribbonData(
          buildRibbonGeometry({
            stack: stack({
              features: [record],
              peach: { ...peachFrame, max: 1400, flipped },
            }),
            anchorOps: new Map([['r1', ops(...cigar)]]),
            laneLinks: undefined,
            ribbonColor: 'grey',
            drawCurves: false,
          }).cells,
          'ribbons:0',
        )
        return Array.from({ length: data.instanceCount }, (_, i) => [
          data.bp1[i],
          data.bp2[i],
          data.bp4[i],
          data.bp3[i],
        ])
      }
      expect(tiles([800, CIGAR_M])).toEqual(whole)
      expect(tiles([400, CIGAR_M], [400, CIGAR_M])).toEqual(whole)
    },
  )

  // g2's record is reverse against the anchor, g1's forward
  test('color by strand reads the record’s strand, at the ribbons’ opacity', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { strand: -1 }),
      ],
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      ribbonColorField: 'strand',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    const alpha = Math.round(0.4 * 255)
    const [forward, reverse] = UNIVERSAL_FIELD_PRESETS.strand.scale.range
    expect(data.colors[0]).toBe(withAbgrAlpha(cssColorToABGR(forward), alpha))
    expect(data.colors[1]).toBe(withAbgrAlpha(cssColorToABGR(reverse), alpha))
  })

  // g2 is an inversion drawn uncrossed; g1 runs forward, drawn crossed
  test('color by strand reads the record, not the drawn twist, on a flipped lane', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { strand: -1 }),
      ],
      peach: { ...peachFrame, flipped: true },
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      ribbonColorField: 'strand',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    const crossed = (i: number) =>
      Math.sign(data.bp2[i]! - data.bp1[i]!) !==
      Math.sign(data.bp3[i]! - data.bp4[i]!)
    expect([crossed(0), crossed(1)]).toEqual([true, false])
    const alpha = Math.round(0.4 * 255)
    const [forward, reverse] = UNIVERSAL_FIELD_PRESETS.strand.scale.range
    expect(data.colors[0]).toBe(withAbgrAlpha(cssColorToABGR(forward), alpha))
    expect(data.colors[1]).toBe(withAbgrAlpha(cssColorToABGR(reverse), alpha))
  })

  test('color by strand paints the range ribbonColor writes', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 400, { strand: -1 }),
      ],
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      ribbonColorField: 'strand',
      paint: { range: ['gold', 'black'] },
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    const alpha = Math.round(0.4 * 255)
    expect(data.colors[0]).toBe(withAbgrAlpha(cssColorToABGR('gold'), alpha))
    expect(data.colors[1]).toBe(withAbgrAlpha(cssColorToABGR('black'), alpha))
  })

  test('color by identity ramps the pair’s attribute and leaves a pair without one at the slot color', () => {
    const s = stack({
      features: [
        new SimpleFeature({
          ...pairFeature('g1', 100, 200).toJSON(),
          identity: 1,
        }),
        pairFeature('g2', 300, 400),
      ],
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      ribbonColorField: 'identity',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    const alpha = Math.round(0.4 * 255)
    expect(abgrAlpha(data.colors[0]!)).toBe(alpha)
    expect(data.colors[1]).toBe(
      withAbgrAlpha(cssColorToABGR('rgb(130,130,130)'), alpha),
    )
    expect(data.colors[0]).not.toBe(data.colors[1])
  })

  test('color by a text column reads the label table, at the ribbons’ opacity', () => {
    const s = stack({
      features: [
        new SimpleFeature({
          ...pairFeature('g1', 100, 200).toJSON(),
          group: 'A1a',
          color: '#4DB5E3',
        }),
        new SimpleFeature({
          ...pairFeature('g2', 300, 400).toJSON(),
          group: 'B1',
        }),
        pairFeature('g3', 500, 600),
      ],
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      ribbonColorField: 'group',
      attributeRanges: {
        group: { labels: ['B1', 'A1a'], colors: { A1a: '#4DB5E3' } },
      },
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:0')
    const alpha = Math.round(0.4 * 255)
    expect(data.colors[0]).toBe(withAbgrAlpha(cssColorToABGR('#4DB5E3'), alpha))
    expect(data.colors[1]).toBe(
      withAbgrAlpha(cssColorToABGR(categoricalColor('B1')), alpha),
    )
    expect(data.colors[2]).toBe(
      withAbgrAlpha(cssColorToABGR('rgb(130,130,130)'), alpha),
    )

    const hidden = ribbonData(
      buildRibbonGeometry({
        stack: s,
        laneLinks: undefined,
        ribbonColor: 'rgb(130,130,130)',
        opacity: { value: 0.4 },
        ribbonColorField: 'group',
        attributeRanges: {
          group: { labels: ['B1', 'A1a'], colors: { A1a: '#4DB5E3' } },
        },
        filter: [{ field: 'group', valid: true }],
        drawCurves: false,
      }).cells,
      'ribbons:0',
    )
    expect(hidden.instanceCount).toBe(2)
    expect(hidden.colors[1]).toBe(data.colors[1])
  })

  test('a ribbon reads its tag as the worker parsed it: NA as no value, decimal text as its number', () => {
    const s = stack({
      features: [
        new SimpleFeature({
          ...pairFeature('g1', 100, 200).toJSON(),
          x: 'INV',
        }),
        new SimpleFeature({
          ...pairFeature('g2', 300, 400).toJSON(),
          x: '0.50',
        }),
        new SimpleFeature({ ...pairFeature('g3', 500, 600).toJSON(), x: 'NA' }),
      ],
    })
    const args = {
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      opacity: { value: 0.4 },
      ribbonColorField: 'x',
      attributeRanges: { x: { labels: ['INV', '0.5'], colors: {} } },
      drawCurves: false,
    }
    const alpha = Math.round(0.4 * 255)
    const data = ribbonData(buildRibbonGeometry(args).cells, 'ribbons:0')
    expect(data.colors[1]).toBe(
      withAbgrAlpha(cssColorToABGR(categoricalColor('0.5')), alpha),
    )
    const kept = ribbonData(
      buildRibbonGeometry({ ...args, filter: [{ field: 'x', valid: true }] })
        .cells,
      'ribbons:0',
    )
    expect(kept.instanceCount).toBe(2)
  })

  test('opacity by a numeric column fades each ribbon by its own pair', () => {
    const s = stack({
      features: [
        new SimpleFeature({ ...pairFeature('g1', 100, 200).toJSON(), ks: 1 }),
        new SimpleFeature({ ...pairFeature('g2', 300, 400).toJSON(), ks: 0 }),
        pairFeature('g3', 500, 600),
      ],
    })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      attributeRanges: { ks: { min: 0, max: 1 } },
      opacity: { field: 'ks', scale: { range: ['0.2', '0.8'] } },
      drawCurves: false,
    })
    const alphas = [...ribbonData(cells, 'ribbons:0').colors].map(abgrAlpha)
    expect(alphas).toEqual([
      Math.round(255 * 0.8),
      Math.round(255 * 0.2),
      Math.round(255 * 0.8),
    ])
  })

  // a table folds a gene's tandem copies into one record, which every one of
  // its ribbons draws from
  test('each tandem copy of a gene names itself, on whichever lane places several', () => {
    const copies = new SimpleFeature({
      uniqueId: 'g1',
      name: 'g1',
      refName: 'chr1',
      start: 100,
      end: 200,
      strand: 1,
      mates: [
        ['peach', 'Pp1', 1100, 1, 'peachA'],
        ['peach', 'Pp1', 1400, -1, 'peachB'],
        ['cacao', 'Tc1', 1200, 1, 'cacao'],
      ].map(([assemblyName, refName, start, orientation, name]) => ({
        assemblyName,
        refName,
        start,
        end: Number(start) + 100,
        orientation,
        name,
      })),
    })
    const { lanes, ...rest } = stack({
      features: [copies],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const { cells, targets, pairs } = buildRibbonGeometry({
      stack: { lanes, ...rest },
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const named = [0, 1].map(row => {
      const key = `ribbons:${row}`
      return Array.from(ribbonData(cells, key).instanceFeatureIdx, (t, i) =>
        ribbonSides(
          lanes[row]!,
          lanes[row + 1]!,
          targets[t]!,
          pairs.get(key)![i],
        ).map(({ placement, orientation }) => [placement.name, orientation]),
      )
    })
    expect(named).toEqual([
      [
        [
          ['g1', 1],
          ['peachA', 1],
        ],
        [
          ['g1', 1],
          ['peachB', -1],
        ],
      ],
      [
        [
          ['peachA', 1],
          ['cacao', 1],
        ],
        [
          ['peachB', -1],
          ['cacao', 1],
        ],
      ],
    ])
  })

  test('a hovered ribbon names the two lanes it joins, then its record’s channels', () => {
    const record = new SimpleFeature({
      ...pairFeature('g1', 100, 200, { strand: -1 }).toJSON(),
      identity: 0.98712,
      mappingQual: 60,
      group: 'A1a',
    })
    const [grape, peach] = stack({ features: [record] }).lanes
    const [groupKey] = grape!.placements.keys()
    const sides = ribbonSides(
      grape!,
      peach!,
      { groupKey, feature: record, label: '' },
      { record, upperRun: 0, lowerRun: 0 },
    )
    const ranges = {
      identity: { min: 0.9, max: 1 },
      mappingQual: { min: 0, max: 60 },
      ks: { min: 0, max: 1 },
      group: { labels: ['A1a'], colors: {} },
    }
    expect(ribbonEnds(sides).map(end => end.assemblyName)).toEqual([
      'grape',
      'peach',
    ])
    expect(ribbonTooltip('unused', sides, record, ranges).split('\n')).toEqual([
      'grape g1 chr1:101-200 (100bp)',
      'peach Pp1:1,101-1,200 (100bp)',
      'Inverted',
      ...attributeTooltipLines({ identity: 0.98712, mappingQual: 60 }),
      'group: A1a',
    ])
    expect(
      ribbonTooltip('g1\ngrape chr1:101-200', [], record, ranges).split('\n'),
    ).toEqual([
      'g1',
      'grape chr1:101-200',
      ...attributeTooltipLines({ identity: 0.98712, mappingQual: 60 }),
      'group: A1a',
    ])
  })

  test('a filter draws only the ribbons that pass it, by length or strand', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g2', 300, 600, { strand: -1 }),
      ],
    })
    const kept = (filter: FieldPredicate[]) => {
      const { cells, targets } = buildRibbonGeometry({
        stack: s,
        laneLinks: undefined,
        ribbonColor: 'grey',
        filter,
        drawCurves: false,
      })
      expect(ribbonData(cells, 'ribbons:0').instanceCount).toBe(targets.length)
      return targets.map(t => t.groupKey)
    }
    expect(kept([])).toEqual(['g1', 'g2'])
    expect(kept([{ field: 'length', gte: 200 }])).toEqual(['g2'])
    expect(kept([{ field: 'strand', equal: 1 }])).toEqual(['g1'])
  })

  test('color by dN/dS or a numeric column ramps it, and a pair without one keeps the slot color', () => {
    const s = stack({
      features: [
        new SimpleFeature({
          ...pairFeature('g1', 100, 200).toJSON(),
          dn: 0.1,
          ds: 0.4,
          ks: 0.2,
        }),
        new SimpleFeature({
          ...pairFeature('g2', 300, 400).toJSON(),
          dn: 0.8,
          ds: 0.4,
          ks: 1.6,
        }),
        pairFeature('g3', 500, 600),
      ],
    })
    const colorsBy = (ribbonColorField: 'dnds' | 'ks') =>
      ribbonData(
        buildRibbonGeometry({
          stack: s,
          laneLinks: undefined,
          ribbonColor: 'rgb(130,130,130)',
          opacity: { value: 0.4 },
          ribbonColorField,
          attributeRanges: {
            dnds: { min: 0.25, max: 2 },
            ks: { min: 0.2, max: 1.6 },
          },
          drawCurves: false,
        }).cells,
        'ribbons:0',
      ).colors
    for (const colors of [colorsBy('dnds'), colorsBy('ks')]) {
      expect(colors[0]).not.toBe(colors[1])
      expect(abgrAlpha(colors[0]!)).toBe(Math.round(0.4 * 255))
      expect(colors[2]).toBe(
        withAbgrAlpha(
          cssColorToABGR('rgb(130,130,130)'),
          Math.round(0.4 * 255),
        ),
      )
    }
  })

  // the gene's two pair rows fold into one group whose feature is the first to arrive
  test.each([
    ['peach row first', true],
    ['cacao row first', false],
  ])(
    'color by a per-pair column reads each gutter’s own pair row, %s',
    (_, peachFirst) => {
      const peachRow = new SimpleFeature({
        ...pairFeature('g1', 100, 200).toJSON(),
        group: 'P',
      })
      const cacaoRow = new SimpleFeature({
        ...pairFeature('g1', 100, 200, {
          mate: 'cacao',
          mateRef: 'Tc1',
        }).toJSON(),
        group: 'C',
      })
      const s = stack({
        features: peachFirst ? [peachRow, cacaoRow] : [cacaoRow, peachRow],
        assemblyNames: ['grape', 'peach', 'cacao'],
      })
      const { cells, targets, pairs } = buildRibbonGeometry({
        stack: s,
        laneLinks: undefined,
        ribbonColor: 'rgb(130,130,130)',
        opacity: { value: 0.4 },
        ribbonColorField: 'group',
        attributeRanges: {
          group: { labels: ['P', 'C'], colors: { P: '#f00', C: '#00f' } },
        },
        drawCurves: false,
      })
      const alpha = Math.round(0.4 * 255)
      const drawn = (key: string) => {
        const data = ribbonData(cells, key)
        expect(data.instanceCount).toBe(1)
        return {
          color: data.colors[0],
          opens: pairs.get(key)![0]!.record,
        }
      }
      expect(drawn('ribbons:0')).toEqual({
        color: withAbgrAlpha(cssColorToABGR('#f00'), alpha),
        opens: peachRow,
      })
      expect(drawn('ribbons:1')).toEqual({
        color: withAbgrAlpha(cssColorToABGR('#00f'), alpha),
        opens: cacaoRow,
      })
      expect(targets).toHaveLength(1)
      const boxFeature = (row: number) =>
        buildLaneCells({
          lane: s.lanes[row]!,
          genes: [],
          glyphHeight: s.glyphHeight,
          width: WIDTH,
          colors,
        }).boxes.hits[0]!.feature
      expect(boxFeature(1)).toBe(peachRow)
      expect(boxFeature(2)).toBe(cacaoRow)
    },
  )

  test('keep a pair too thin to read, which the pass fades by its width as the synteny view does', () => {
    const s = stack({ features: [pairFeature('g1', 100, 101)] })
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(ribbonData(cells, 'ribbons:0').instanceCount).toBe(1)
  })

  test('draw an alignment-level source’s direct records between mate lanes, from the second gutter', () => {
    const s = stack({
      features: [
        pairFeature('g1', 100, 200),
        pairFeature('g1', 100, 200, { mate: 'cacao', mateRef: 'Tc1' }),
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    })
    const link = new SimpleFeature({
      uniqueId: 'link',
      refName: 'Pp1',
      start: 1500,
      end: 1600,
      strand: -1,
      assemblyName: 'peach',
      mate: { assemblyName: 'cacao', refName: 'Tc1', start: 1500, end: 1600 },
    })
    const { cells, targets } = buildRibbonGeometry({
      stack: s,
      laneLinks: new Map([['peach|cacao', { links: [link], ops: NO_OPS }]]),
      ribbonColor: 'grey',
      drawCurves: true,
    })
    const data = ribbonData(cells, 'ribbons:1')
    expect(data.instanceCount).toBe(2)
    expect([data.bp1[1], data.bp2[1], data.bp4[1], data.bp3[1]]).toEqual([
      400, 480, 480, 400,
    ])
    expect(targets[data.instanceFeatureIdx[1]!]!.feature).toBe(link)
    expect(targets[data.instanceFeatureIdx[1]!]!.label).toContain('peach')
  })
})

describe('a gene a table states in two rows, one per half', () => {
  // the anchor gene is whole; each mate lane carries it as two pieces, and the
  // table gives a row to each piece
  const halves = (rows: [number, number] | undefined) =>
    new SimpleFeature({
      uniqueId: 'split',
      name: 'split',
      refName: 'chr1',
      start: 100,
      end: 400,
      strand: 1,
      assemblyName: 'grape',
      mates: ['peach', 'cacao'].flatMap(assemblyName =>
        [1100, 1300].map((start, i) => ({
          assemblyName,
          refName: assemblyName === 'peach' ? 'Pp1' : 'Tc1',
          start,
          end: start + 100,
          orientation: 1,
          name: `half${i}`,
          ...(rows ? { row: rows[i] } : {}),
        })),
      ),
    })
  const ribbonsBetweenMates = (rows: [number, number] | undefined) => {
    const { cells } = buildRibbonGeometry({
      stack: stack({
        features: [halves(rows)],
        assemblyNames: ['grape', 'peach', 'cacao'],
      }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:1')
    return Array.from({ length: data.instanceCount }, (_, i) => [
      data.bp1[i],
      data.bp4[i],
    ])
  }

  test('joins each half to the same half of the next lane', () => {
    const ribbons = ribbonsBetweenMates([7, 8])
    expect(ribbons).toHaveLength(2)
    expect(ribbons.every(([top, bottom]) => top === bottom)).toBe(true)
  })

  test('joins every half to every half where the source keeps no rows', () => {
    expect(ribbonsBetweenMates(undefined)).toHaveLength(4)
  })

  test('the anchor, which is whole, reaches both halves', () => {
    const { cells } = buildRibbonGeometry({
      stack: stack({
        features: [halves([7, 8])],
        assemblyNames: ['grape', 'peach', 'cacao'],
      }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(ribbonData(cells, 'ribbons:0').instanceCount).toBe(2)
  })

  test('joins a single-copy gene to both copies of the next lane, one per row', () => {
    // one row per copy, each naming the same single-copy peach gene
    const mate = (assemblyName: string, start: number, row: number) => ({
      assemblyName,
      refName: assemblyName === 'peach' ? 'Pp1' : 'Tc1',
      start,
      end: start + 300,
      orientation: 1,
      name: `${assemblyName}${start}`,
      row,
    })
    const { cells } = buildRibbonGeometry({
      stack: stack({
        features: [
          new SimpleFeature({
            uniqueId: 'single',
            name: 'single',
            refName: 'chr1',
            start: 100,
            end: 400,
            strand: 1,
            assemblyName: 'grape',
            mates: [
              mate('peach', 1100, 1),
              mate('cacao', 1100, 1),
              mate('peach', 1100, 2),
              mate('cacao', 1500, 2),
            ],
          }),
        ],
        assemblyNames: ['grape', 'peach', 'cacao'],
      }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(ribbonData(cells, 'ribbons:1').instanceCount).toBe(2)
  })
})

describe('a source stating each lane against the anchor alone', () => {
  // peach draws at half the anchor's scale, so its px differ from the anchor's
  const s = stack({
    features: [
      pairFeature('g1', 100, 200),
      pairFeature('g1', 100, 200, { mate: 'cacao', mateRef: 'Tc1' }),
    ],
    assemblyNames: ['grape', 'peach', 'cacao'],
    peach: { ...peachFrame, min: 0, max: 2000 },
  })
  const topEdges = (rowsVsAnchor: boolean) => {
    const { cells } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
      rowsVsAnchor,
    })
    return ['ribbons:0', 'ribbons:1'].map(key => {
      const data = ribbonData(cells, key)
      return [data.bp1[0], data.bp2[0]]
    })
  }

  test('every gutter takes its top edge from the anchor', () => {
    const [first, second] = topEdges(true)
    expect(second).toEqual(first)
  })

  test('a source stating neighbour pairs takes it from the lane above', () => {
    const [first, second] = topEdges(false)
    expect(second).not.toEqual(first)
  })

  // peach, the middle lane, mid-flip: its map mirrors it about the canvas
  const state = {
    canvasWidth: WIDTH,
    canvasHeight: HEIGHT,
    viewMap: { scale: 1, offset: 0 },
    scrollTopPx: 0,
    hoveredFeatureId: 0,
    clickedFeatureId: 0,
    laneMaps: new Map([[1, { scale: -1, offset: WIDTH }]]),
    groundColor: 'white',
    layers: new Map(),
    laneTracks: NO_LANE_TRACKS,
  }

  test('the gutter under a moving lane keeps its top edge on the anchor', () => {
    const { layers } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
      rowsVsAnchor: true,
    })
    const below = layers.find(l => l.key === 'ribbons:1')!
    const params = ribbonParams(below, state)
    expect(params.bpPerPx0).toBe(1)
    expect(params.offsetPx0).toBeCloseTo(0)
    expect(below.rows[1]).toBe(2)
  })

  test('the anchor rule under a moving lane draws on the anchor’s map', () => {
    const { cells, layer } = buildAnchorRule({
      stack: s,
      ticks: [100],
      stroke: 'black',
    })
    const cell = cells.get(layer.key)!
    expect(cell.kind === 'glyphs' && cell.data.lineYs[0]).toBe(
      anchorRuleY(s.lanes[1]!, s.bandHeight),
    )
    expect(glyphBlockRange(layer, state)).toEqual(
      glyphBlockRange({ ...layer, row: 0 }, { ...state, laneMaps: new Map() }),
    )
  })
})

// a record cut at an indel arrives as runs sharing one syntenyId, numbered per run
test('the runs of one clipped record draw one ribbon each', () => {
  const run = (i: number, anchor: [number, number], mate: [number, number]) =>
    new SimpleFeature({
      uniqueId: `r1:0-1000/${i}`,
      syntenyId: `7:0-1000/${i}`,
      refName: 'chr1',
      start: anchor[0],
      end: anchor[1],
      strand: 1,
      assemblyName: 'grape',
      mate: {
        assemblyName: 'peach',
        refName: 'Pp1',
        start: mate[0],
        end: mate[1],
      },
    })
  const s = stack({
    features: [
      run(0, [100, 200], [1100, 1200]),
      run(1, [300, 400], [1200, 1300]),
    ],
  })
  const { cells } = buildRibbonGeometry({
    stack: s,
    laneLinks: undefined,
    ribbonColor: 'rgb(130,130,130)',
    drawCurves: false,
  })
  const data = ribbonData(cells, 'ribbons:0')
  expect(data.instanceCount).toBe(2)
  expect([data.bp1[0], data.bp2[0], data.bp4[0], data.bp3[0]]).toEqual([
    80, 160, 80, 160,
  ])
  expect([data.bp1[1], data.bp2[1], data.bp4[1], data.bp3[1]]).toEqual([
    240, 320, 160, 240,
  ])
})

describe('an alignment’s own indels', () => {
  // both rows at 50 bp/px over 40 kb, the records as the worker cuts them
  const SPAN = 40_000

  function record(
    cg: string,
    { id = 'r1', at = 0, mateAt = 0, strand = 1 } = {},
  ) {
    const bp = (ops: string) =>
      [...cg.matchAll(/(\d+)([MIDN])/g)]
        .filter(([, , op]) => ops.includes(op!))
        .reduce((sum, [, length]) => sum + Number(length), 0)
    return new SyntenyFeature({
      uniqueId: id,
      refName: 'chr1',
      start: at,
      end: at + bp('MDN'),
      strand,
      assemblyName: 'grape',
      CIGAR: cg,
      mate: {
        assemblyName: 'peach',
        refName: 'Pp1',
        start: mateAt,
        end: mateAt + bp('MI'),
      },
    })
  }

  function draw(
    records: Feature[],
    {
      openings,
      gaps = [],
      indels = 'full' as const,
      windows = [{ start: 0, end: SPAN }],
      region = { start: 0, end: SPAN },
    }: {
      openings?: LaneOpening[]
      gaps?: AssemblyGap[]
      indels?: 'full' | 'matches' | 'off'
      windows?: { start: number; end: number }[]
      region?: { start: number; end: number }
    } = {},
  ) {
    const { features, ops: anchorOps } = multiWayFeaturesOf(
      liftAlignmentOps(
        windows.flatMap(window =>
          records.flatMap(r =>
            clipFeatureToRegion(r, window, SPLIT_AT_GAP_BP, true),
          ),
        ),
      ),
    )
    const geometry = buildRibbonGeometry({
      stack: regionStack({
        features,
        regions: [region],
        peach: {
          ...peachFrame,
          min: region.start,
          max: region.end,
          ...(openings ? { openings } : {}),
        },
      }),
      anchorRecords: features,
      anchorOps,
      laneLinks: undefined,
      ribbonColor: 'grey',
      ribbonColorField: 'strand',
      drawCurves: false,
      rowsVsAnchor: true,
      indels,
      assemblyGaps: gaps,
    })
    const shapes = (key: string) => {
      const cell = geometry.cells.get(key)
      return cell?.kind === 'ribbons'
        ? Array.from({ length: cell.data.instanceCount }, (_, i) => ({
            kind: cell.data.kinds[i],
            anchor: [cell.data.bp1[i]!, cell.data.bp2[i]!].map(Math.round),
            lane: [cell.data.bp4[i]!, cell.data.bp3[i]!].map(Math.round),
          }))
        : []
    }
    return {
      geometry,
      ribbons: shapes('ribbons:0'),
      indels: shapes('indels:0'),
      painted: geometry.indels.map(({ op, anchor, mate }) => ({
        op,
        anchor: [anchor.start, anchor.end],
        mate: [mate.start, mate.end],
      })),
    }
  }

  test('a deletion inside one record joins its anchor stretch to the lane’s one point', () => {
    const { ribbons, indels, geometry } = draw([record('10000M2791D10000M')])
    expect(ribbons).toEqual([
      { kind: KIND_BASE, anchor: [0, 200], lane: [0, 200] },
      { kind: KIND_BASE, anchor: [256, 456], lane: [200, 400] },
    ])
    expect(indels).toEqual([
      { kind: KIND_CIGAR_D, anchor: [200, 256], lane: [200, 200] },
    ])
    expect(geometry.indels).toEqual([
      {
        op: 'D',
        lane: 'peach',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 10_000,
          end: 10_000,
        },
        anchor: {
          assemblyName: 'grape',
          refName: 'chr1',
          start: 10_000,
          end: 12_791,
        },
      },
    ])
  })

  test('an insertion inside one record joins the anchor’s one point to its lane stretch, on either strand', () => {
    const forward = draw([record('10000M5000I10000M')])
    expect(forward.indels).toEqual([
      { kind: KIND_CIGAR_I, anchor: [200, 200], lane: [200, 300] },
    ])
    const reverse = draw([record('5000M5000I10000M', { strand: -1 })])
    expect(reverse.indels).toEqual([
      { kind: KIND_CIGAR_I, anchor: [100, 100], lane: [200, 300] },
    ])
    expect(reverse.painted).toEqual([
      { op: 'I', anchor: [5000, 5000], mate: [10_000, 15_000] },
    ])
  })

  test('they take the strand scheme’s colors at the ribbons’ own opacity, in a layer under the ribbons', () => {
    const { geometry } = draw([record('10000M2791D5000M5000I10000M')])
    const { D, I } = colorSchemes.strand.cigarColors
    const alpha = Math.round(0.3 * 255)
    expect([...ribbonData(geometry.cells, 'indels:0').colors]).toEqual(
      [D, I].map(css => withAbgrAlpha(cssColorToABGR(css), alpha)),
    )
    expect(geometry.layers.map(l => l.key)).toEqual(['indels:0', 'ribbons:0'])
    expect(geometry.pairs.get('indels:0')).toHaveLength(2)
  })

  test('a deletion the splitter cut out joins the two sides of the hole it opens', () => {
    const { ribbons, indels, painted } = draw([record('10000M12000D10000M')], {
      openings: [{ at: 10_000, bp: 12_000 }],
    })
    expect(ribbons).toHaveLength(2)
    expect(indels).toEqual([
      { kind: KIND_CIGAR_D, anchor: [200, 440], lane: [200, 440] },
    ])
    expect(painted).toEqual([
      { op: 'D', anchor: [10_000, 22_000], mate: [10_000, 10_000] },
    ])
  })

  test('an insertion the splitter cut out joins the anchor’s point to the lane stretch', () => {
    const { indels } = draw([record('10000M12000I10000M')])
    expect(indels).toEqual([
      { kind: KIND_CIGAR_I, anchor: [200, 200], lane: [200, 440] },
    ])
  })

  // the hole opens at the lane's low end of the gap, on either strand
  test.each([
    {
      strand: 1,
      shapes: [
        { kind: KIND_CIGAR_D, anchor: [200, 440], lane: [200, 420] },
        { kind: KIND_CIGAR_I, anchor: [440, 440], lane: [420, 440] },
      ],
    },
    {
      strand: -1,
      shapes: [
        { kind: KIND_CIGAR_D, anchor: [200, 440], lane: [420, 200] },
        { kind: KIND_CIGAR_I, anchor: [200, 200], lane: [420, 440] },
      ],
    },
  ])(
    'a replacement on strand $strand is painted as both ops, side by side',
    ({ strand, shapes }) => {
      const { indels, painted } = draw(
        [record('10000M1000I12000D10000M', { strand })],
        { openings: [{ at: 10_000, bp: 11_000 }] },
      )
      expect(indels).toEqual(shapes)
      expect(painted).toEqual([
        { op: 'D', anchor: [10_000, 22_000], mate: [10_000, 10_000] },
        {
          op: 'I',
          anchor: strand === 1 ? [22_000, 22_000] : [10_000, 10_000],
          mate: [10_000, 11_000],
        },
      ])
    },
  )

  test('a cut-out deletion is painted up to the edge where only one of its runs is drawn', () => {
    // a 1 kb window over the start of a 30 kb deletion, whose far run lies
    // past the reach of the lane
    const { ribbons, painted } = draw([record('5000M30000D5000M')], {
      region: { start: 4500, end: 5500 },
      openings: [{ at: 5000, bp: 30_000 }],
    })
    expect(ribbons).toHaveLength(1)
    expect(painted).toEqual([
      { op: 'D', anchor: [5000, 35_000], mate: [5000, 5000] },
    ])
  })

  test('the gap between two records is left blank, whichever sizes its sides have', () => {
    for (const [at, mateAt] of [
      [22_000, 10_000],
      [10_000, 22_000],
      [22_000, 11_000],
      [12_791, 10_000],
    ] as const) {
      const { ribbons, indels, painted } = draw([
        record('10000M'),
        record('10000M', { id: 'r2', at, mateAt }),
      ])
      expect(ribbons).toHaveLength(2)
      expect(indels).toEqual([])
      expect(painted).toEqual([])
    }
  })

  test('the gap between one record’s runs in two fetch windows is left blank', () => {
    const { ribbons, indels } = draw([record('10000M12000D10000M')], {
      windows: [
        { start: 0, end: 15_000 },
        { start: 20_000, end: SPAN },
      ],
    })
    expect(ribbons).toHaveLength(2)
    expect(indels).toEqual([])
  })

  test.each([
    ['inside one record', '10000M2791D10000M', 10_000, 10_000],
    ['inside one record, of N', '10000M5000I10000M', 12_000, 12_100],
    ['cut out between two runs', '10000M12000D10000M', 10_000, 10_000],
    ['cut out, beside bases', '10000M1000I12000D10000M', 10_400, 10_500],
  ])(
    'an op %s is left blank over a gap in the lane’s assembly',
    (_, cg, start, end) => {
      const gap = {
        assemblyName: 'peach',
        refName: 'Pp1',
        start,
        end,
        n: 100,
        anchor: { refName: 'chr1', start: 10_000, end: 12_000 },
      }
      expect(draw([record(cg)]).indels.length).toBeGreaterThan(0)
      expect(draw([record(cg)], { gaps: [gap] }).indels).toEqual([])
      for (const elsewhere of [
        { ...gap, assemblyName: 'cacao' },
        { ...gap, refName: 'Pp2' },
        { ...gap, start: 18_000, end: 18_100 },
      ]) {
        expect(
          draw([record(cg)], { gaps: [elsewhere] }).indels.length,
        ).toBeGreaterThan(0)
      }
    },
  )

  test('an op under a pixel is not painted, nor is a cut-out gap’s side under one', () => {
    expect(draw([record('10000M49D10000M')]).indels).toEqual([])
    expect(draw([record('10000M50D10000M')]).indels).toHaveLength(1)
    expect(
      draw([record('10000M49I12000D10000M')]).painted.map(p => p.op),
    ).toEqual(['D'])
  })

  test('left as gaps, the ribbons draw as they do painted, and nothing else', () => {
    const records = [record('10000M2791D5000M12000I10000M')]
    const full = draw(records)
    const gaps = draw(records, { indels: 'matches' })
    expect(full.indels).toHaveLength(2)
    expect(gaps.ribbons).toEqual(full.ribbons)
    expect([...gaps.geometry.cells.keys()]).toEqual(['ribbons:0'])
    expect(gaps.painted).toEqual([])
  })

  test('the ink on screen names the ops painted there, and gives no indel’s color as a ribbon’s', () => {
    const { geometry } = draw([record('10000M2791D5000M5000I10000M')])
    const { mismatches, indels, colors } = ribbonInkOnScreen(
      geometry.cells,
      WIDTH,
    )
    expect(indels).toBe(CIGAR_OP_D | CIGAR_OP_I)
    expect(mismatches).toBe(false)
    expect([...colors]).toEqual([
      ribbonData(geometry.cells, 'ribbons:0').colors[0]! & 0xffffff,
    ])
    // the insertion starts at 300 px
    expect(ribbonInkOnScreen(geometry.cells, 290).indels).toBe(CIGAR_OP_D)
    expect(
      ribbonInkOnScreen(
        draw([record('10000M2791D10000M')], { indels: 'matches' }).geometry
          .cells,
        WIDTH,
      ).indels,
    ).toBe(0)
  })

  test('off, each run draws one ribbon over its indels', () => {
    const { ribbons, geometry } = draw([record('10000M2791D10000M')], {
      indels: 'off',
    })
    expect(ribbons).toEqual([
      { kind: KIND_BASE, anchor: [0, 456], lane: [0, 400] },
    ])
    expect([...geometry.cells.keys()]).toEqual(['ribbons:0'])
  })
})

test('the ticks are zero-width markers in each framed lane’s band', () => {
  const s = stack({ features: [pairFeature('g1', 100, 200)] })
  const { cells, layers } = buildTickGeometry({
    stack: s,
    tickIntervalBp: 200,
    width: WIDTH,
    color: 'rgba(0,0,0,0.12)',
  })
  expect(layers.map(l => l.key)).toEqual(['ticks:1'])
  const data = ribbonData(cells, 'ticks:1')
  expect([...data.bp1]).toEqual([
    -800, -640, -480, -320, -160, 0, 160, 320, 480, 640, 800, 960, 1120, 1280,
    1440, 1600,
  ])
  expect([...data.bp1]).toEqual([...data.bp3])
  expect([...new Set(data.kinds)]).toEqual([KIND_MARKER])
  expect(layers[0]!.yTop).toBe(s.lanes[1]!.bandTop)
  expect(layers[0]!.height).toBe(s.bandHeight)
})

test('the ticks stop where the lane’s baseline stops, at its contig end', () => {
  const s = stack({
    features: [pairFeature('g1', 100, 200)],
    contigOf: () => ({ start: 0, end: 1500 }),
  })
  expect(s.lanes[1]!.baseline).toEqual([[-800, 400]])
  const { cells } = buildTickGeometry({
    stack: s,
    tickIntervalBp: 200,
    width: WIDTH,
    color: 'rgba(0,0,0,0.12)',
  })
  expect([...ribbonData(cells, 'ticks:1').bp1]).toEqual([
    -800, -640, -480, -320, -160, 0, 160, 320,
  ])
})

describe('the band cell', () => {
  const s = stack({
    features: [
      pairFeature('g1', 100, 200),
      pairFeature('g1', 100, 200, { mate: 'cacao', mateRef: 'Tc1' }),
    ],
    assemblyNames: ['grape', 'peach', 'cacao'],
    geneLabelPx: 12,
    layerPx: 10,
  })
  const paper = cssColorToABGR('#fff')
  const stripe = cssColorToABGR('rgba(0,0,0,0.04)')
  const gutters = buildRibbonGeometry({
    stack: s,
    laneLinks: undefined,
    ribbonColor: 'grey',
    drawCurves: false,
  }).layers.map(({ yTop, height }) => [yTop, yTop + height] as const)
  const bandsOn = (page: string) =>
    buildBandCell({
      rows: s.lanes,
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      paper: '#fff',
      stripe: 'rgba(0,0,0,0.04)',
      page,
    })
  const rectsIn = (page: string, color: number) => {
    const cell = bandsOn(page)
    return [...cell.rectColors].flatMap((c, i) =>
      c === color
        ? [[cell.rectYs[i]!, cell.rectYs[i]! + cell.rectHeights[i]!] as const]
        : [],
    )
  }

  test.each(['#fff', '#121212'])(
    'every gutter lies on the paper on a %s page',
    page => {
      expect(gutters).toHaveLength(2)
      const sheets = rectsIn(page, paper)
      for (const [top, bottom] of gutters) {
        expect(sheets.some(([y1, y2]) => y1 <= top && y2 >= bottom)).toBe(true)
      }
    },
  )

  test('on a page of the paper the top lane body stays off it, keeping the view gridlines', () => {
    expect(rectsIn('#fff', paper)).toEqual([
      [s.lanes[0]!.glyphTop + s.glyphHeight, s.lanes[2]!.bandEnd],
    ])
    expect(rectsIn('#121212', paper)).toEqual([[0, s.lanes[2]!.bandEnd]])
  })

  test('stripes shade alternate lane bodies and no gutter', () => {
    const stripes = rectsIn('#fff', stripe)
    expect(stripes).toEqual([
      [s.lanes[1]!.layerTop, s.lanes[1]!.glyphTop + s.glyphHeight],
    ])
    for (const [top, bottom] of gutters) {
      for (const [y1, y2] of stripes) {
        expect(y2 <= top || y1 >= bottom).toBe(true)
      }
    }
  })
})

describe('a lane cell', () => {
  const gene = new SimpleFeature({
    uniqueId: 'gene',
    refName: 'chr1',
    start: 100,
    end: 200,
    strand: -1,
    name: 'GENE1',
    type: 'gene',
    subfeatures: [
      {
        uniqueId: 'exon1',
        refName: 'chr1',
        start: 100,
        end: 140,
        type: 'exon',
      },
      { uniqueId: 'cds1', refName: 'chr1', start: 120, end: 140, type: 'CDS' },
      {
        uniqueId: 'exon2',
        refName: 'chr1',
        start: 180,
        end: 200,
        type: 'exon',
      },
    ],
  })

  test('packs a gene as its baseline, UTR and CDS boxes and an arrowhead the way it reads', () => {
    const s = stack({ features: [pairFeature('g1', 100, 200)] })
    const lane = { ...s.lanes[0]!, strandRows: undefined }
    const { glyphs: cell } = buildLaneCells({
      lane,
      genes: [new LaneGene(gene)],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors,
    })
    // the lane's divider, then the gene's own line reading backwards
    expect([...cell.lineDirections]).toEqual([0, -1])
    // rects take the box top, lines and arrows its centre
    const centre = lane.glyphTop + s.glyphHeight / 2
    expect([...cell.lineYs]).toEqual([centre, centre])
    expect([...cell.arrowYs]).toEqual([centre])
    expect(cell.rectYs[2]).toBe(lane.glyphTop)
    expect(cell.outlineColor).toBe(0)
    // one line per gap: the exons cover 80..112 and 144..160
    expect([...cell.linePositions].slice(2)).toEqual([
      PX_ORIGIN + 112,
      PX_ORIGIN + 144,
    ])
    // exon-minus-CDS thin: 100-120 and 180-200; CDS full: 120-140
    expect([...cell.rectPositions]).toEqual([
      PX_ORIGIN + 80,
      PX_ORIGIN + 96,
      PX_ORIGIN + 144,
      PX_ORIGIN + 160,
      PX_ORIGIN + 96,
      PX_ORIGIN + 112,
    ])
    // the UTRs keep the row's height and the rect pass thins them in pixels
    expect([...cell.rectHeights]).toEqual(new Array(3).fill(s.glyphHeight))
    expect([...cell.rectDensityFade]).toEqual([
      RECT_FLAG_INSET,
      RECT_FLAG_INSET,
      0,
    ])
    expect([...cell.arrowDirections]).toEqual([-1])
    // at the gene's end; the pass draws it inward from there
    expect(cell.arrowXs[0]).toBe(PX_ORIGIN + 80)
    // no placement box: the gene covers the group's span
    expect(cell.hits.map(h => h.label)).toEqual(['GENE1\ngrape chr1:101-200'])
    expect(glyphHitAt(cell.hits, 100, lane.glyphTop + 1)?.feature).toBe(gene)
    expect(glyphHitAt(cell.hits, 100, lane.glyphTop - 5)).toBeUndefined()
  })

  describe('genes overlapping on one strand row', () => {
    const single = (id: string, start: number, end: number) =>
      new LaneGene(
        new SimpleFeature({
          uniqueId: id,
          refName: 'chr1',
          start,
          end,
          strand: -1,
          name: id,
          type: 'gene',
        }),
      )
    const s = stack({ features: [pairFeature('g1', 100, 200)] })
    const lane = { ...s.lanes[0]!, strandRows: undefined }
    const rowsOf = (genes: LaneGene[], glyphHeight: number) =>
      Object.fromEntries(
        buildLaneCells({
          lane,
          genes,
          glyphHeight,
          width: WIDTH,
          colors,
        }).glyphs.hits.map(h => [
          h.feature.id(),
          [h.y1 - lane.glyphTop, h.y2 - lane.glyphTop],
        ]),
      )

    test('stack first-fit in start order, every gene of the row at the sub-row height', () => {
      expect(
        rowsOf(
          [
            single('a', 100, 160),
            single('b', 110, 130),
            single('c', 140, 150),
            single('d', 170, 200),
          ],
          17,
        ),
      ).toEqual({ a: [0, 8], b: [9, 17], c: [9, 17], d: [0, 8] })
    })

    test('past the cap, give the clear sub-rows to the shortest and paint the overflow shorter over longer', () => {
      const genes = [
        single('mid', 105, 130),
        single('long', 100, 200),
        single('tiny', 110, 115),
      ]
      expect(rowsOf(genes, 7)).toEqual({
        tiny: [0, 3],
        mid: [4, 7],
        long: [4, 7],
      })
      const { hits } = buildLaneCells({
        lane,
        genes,
        glyphHeight: 7,
        width: WIDTH,
        colors,
      }).glyphs
      expect(glyphHitAt(hits, 100, lane.glyphTop + 5)?.feature.id()).toBe('mid')
    })
  })

  // rect.slang's `rectSpanPx`: ends packed to one px centre the 2 px it draws,
  // and any others run it on from the start
  test.each([
    { name: 'on one px', start: 102, end: 103, drawn: [81, 83] },
    { name: 'a px apart', start: 101, end: 102, drawn: [81, 83] },
    { name: 'wide', start: 100, end: 105, drawn: [80, 84] },
  ])(
    'a gene whose ends fall $name hovers over the px it draws',
    ({ start, end, drawn }) => {
      const s = stack({ features: [] })
      const lane = s.lanes[0]!
      const { hits } = buildLaneCells({
        lane,
        genes: [
          new LaneGene(
            new SimpleFeature({
              uniqueId: 'g',
              refName: 'chr1',
              start,
              end,
              type: 'gene',
            }),
          ),
        ],
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      }).glyphs
      expect(hits.map(({ x1, x2 }) => [x1, x2])).toEqual([drawn])
    },
  )

  test('a placement box under 2 px hovers over the px it draws', () => {
    const s = stack({ features: [pairFeature('g1', 100, 101)] })
    const { hits } = buildLaneCells({
      lane: s.lanes[0]!,
      genes: [],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors,
    }).boxes
    expect(hits.map(({ x1, x2 }) => [x1, x2])).toEqual([[80, 82]])
  })

  test('formats a hover label only when the hover reads it', () => {
    const s = stack({
      features: [pairFeature('g1', 100, 200), pairFeature('g2', 500, 600)],
    })
    jest.mocked(assembleLocString).mockClear()
    const { targets } = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const { glyphs, boxes } = buildLaneCells({
      lane: s.lanes[0]!,
      genes: [new LaneGene(gene)],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors,
    })
    expect(assembleLocString).not.toHaveBeenCalled()
    expect(
      [targets[0]!, glyphs.hits[0]!, boxes.hits[0]!].map(h => h.label),
    ).toEqual([
      'g1\ngrape chr1:101-200',
      'GENE1\ngrape chr1:101-200',
      'g2\ngrape chr1:501-600',
    ])
  })

  test('a gene the source names by ID alone is labelled by that ID, and one with neither by its locus', () => {
    const s = stack({ features: [pairFeature('g1', 100, 200)] })
    const unnamed = (id?: string) =>
      new SimpleFeature({
        uniqueId: 'internal-7',
        refName: 'chr1',
        start: 100,
        end: 200,
        type: 'gene',
        ...(id ? { id } : {}),
      })
    const labelOf = (feature: Feature) =>
      buildLaneCells({
        lane: s.lanes[0]!,
        genes: [new LaneGene(feature)],
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      }).glyphs.hits[0]!.label
    expect(labelOf(unnamed('gene-g1'))).toBe('gene-g1\ngrape chr1:101-200')
    expect(labelOf(unnamed())).toBe('grape chr1:101-200')
  })

  test('a gene across the gap between two read stretches draws nothing in the gap, and no arrowhead where its end was not read', () => {
    const s = stack({ features: [pairFeature('g1', 100, 200)] })
    const cellOf = (read: { start: number; end: number }[]) =>
      buildLaneCells({
        lane: { ...s.lanes[0]!, read },
        genes: [new LaneGene(gene)],
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      }).glyphs
    const split = cellOf([
      { start: 100, end: 130 },
      { start: 190, end: 200 },
    ])
    const inGap = (x1: number, x2: number) =>
      Math.max(x1, x2) > PX_ORIGIN + 104 && Math.min(x1, x2) < PX_ORIGIN + 152
    const lines = [...split.linePositions].slice(2)
    const rects = [...split.rectPositions]
    for (let i = 0; i < lines.length; i += 2) {
      expect(inGap(lines[i]!, lines[i + 1]!)).toBe(false)
    }
    for (let i = 0; i < rects.length; i += 2) {
      expect(inGap(rects[i]!, rects[i + 1]!)).toBe(false)
    }
    expect(split.hits.length).toBeGreaterThan(0)
    expect([...split.arrowXs]).toEqual([PX_ORIGIN + 80])
    expect([...cellOf([{ start: 120, end: 200 }]).arrowXs]).toEqual([])
  })

  test('an alignment record no gene reaches draws no box', () => {
    const record = new SimpleFeature({
      uniqueId: 'r1',
      refName: 'chr1',
      start: 500,
      end: 600,
      strand: 1,
      assemblyName: 'grape',
      mate: { assemblyName: 'peach', refName: 'Pp1', start: 1500, end: 1600 },
    })
    const s = stack({ features: [pairFeature('g1', 100, 200), record] })
    const { boxes } = buildLaneCells({
      lane: s.lanes[0]!,
      genes: [new LaneGene(gene)],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors,
    })
    expect(boxes.hits).toEqual([])
  })

  test('a named box keys its name by the gene it is, not where it draws', () => {
    const s = stack({ features: [pairFeature('g2', 500, 600)] })
    const { boxNames } = buildLaneCells({
      lane: s.lanes[0]!,
      genes: [],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors,
    })
    expect(boxNames).toEqual([
      { id: 'box:g2:chr1:500', name: 'g2', left: 400, right: 480, group: 'g2' },
    ])
  })

  test('draws the table’s own box, translucent and outlined, where no gene reaches', () => {
    const s = stack({
      features: [pairFeature('g1', 100, 200), pairFeature('g2', 500, 600)],
    })
    const { glyphs, boxes } = buildLaneCells({
      lane: s.lanes[0]!,
      genes: [new LaneGene(gene)],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors,
    })
    const box = boxes.hits.find(h => h.groupKey === 'g2')!
    expect(box.x1).toBe(400)
    expect(box.x2).toBe(480)
    expect(abgrAlpha(boxes.rectColors[0]!)).toBe(64)
    expect(boxes.outlineColor).toBe(cssColorToABGR(colors.stroke))
    expect(glyphs.outlineColor).toBe(0)
    // g1's gene covers its span, so the gene carries its key; g2 reaches none
    expect(glyphs.hits.map(h => h.groupKey)).toEqual(['g1'])
    expect(boxes.hits.map(h => h.groupKey)).toEqual(['g2'])
    expect(
      glyphHitAt(boxes.hits, 440, s.lanes[0]!.glyphTop + 1)?.groupKey,
    ).toBe('g2')
    expect(glyphHitAt(glyphs.hits, 100, glyphs.hits[0]!.y1 + 1)?.groupKey).toBe(
      'g1',
    )
  })

  test.each([
    ['gene', 'mRNA', 'CDS'],
    ['CDS', 'mRNA', 'gene'],
    ['mRNA', 'pseudogene', 'CDS'],
    ['CDS', 'V_gene_segment', 'exon'],
  ])(
    'of unlinked rows on one locus the gene row takes its cluster, in file order %s, %s, %s',
    (...rowTypes) => {
      const s = stack({ features: [pairFeature('g1', 100, 200)] })
      const { glyphs } = buildLaneCells({
        lane: s.lanes[0]!,
        genes: rowTypes.map(
          type =>
            new LaneGene(
              new SimpleFeature({
                uniqueId: type,
                refName: 'chr1',
                start: 100,
                end: 200,
                strand: 1,
                type,
              }),
            ),
        ),
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      })
      expect(
        glyphs.hits.filter(h => h.groupKey).map(h => h.feature.get('type')),
      ).toEqual([rowTypes.find(type => type.includes('gene'))])
    },
  )

  // in the reach `a` overlaps more (1500 to 1001 bp); in bp, `b` does (2001 to 1600)
  test('a gene straddling the reach is claimed by its widest overlap in bp', () => {
    const record = (name: string, anchor: number, start: number, end: number) =>
      new SimpleFeature({
        uniqueId: name,
        refName: 'chr1',
        start: anchor,
        end: anchor + 100,
        strand: 1,
        name,
        mate: { assemblyName: 'peach', refName: 'Pp1', start, end },
      })
    const s = stack({
      features: [record('a', 100, 1500, 3100), record('b', 300, 1999, 4000)],
    })
    const clipped = new SimpleFeature({
      uniqueId: 'peachGene',
      refName: 'Pp1',
      start: 1400,
      end: 4000,
      strand: 1,
      type: 'gene',
    })
    const claims: (string | undefined)[] = []
    const { glyphs, boxes } = buildLaneCells({
      lane: s.lanes[1]!,
      genes: [new LaneGene(clipped)],
      glyphHeight: s.glyphHeight,
      width: WIDTH,
      colors: {
        ...colors,
        genes: {
          ...fills,
          fill: (_feature, cluster) => {
            claims.push(cluster)
            return goldenrod
          },
        },
      },
    })
    expect(glyphs.hits.map(h => h.groupKey)).toEqual(['b'])
    expect(claims).toEqual(['b'])
    expect(boxes.hits).toEqual([])
  })

  test('draws a gene a screen past the edge, as far as the baseline reaches', () => {
    const s = stack({ features: [pairFeature('g1', 100, 200)] })
    const far = (refName: string, start: number) =>
      new LaneGene(
        new SimpleFeature({
          uniqueId: `${refName}-far`,
          refName,
          start,
          end: start + 100,
          type: 'gene',
        }),
      )
    const anchor = s.lanes[0]!
    const hits = [
      buildLaneCells({
        lane: {
          ...anchor,
          spanOf: () => [1300, 1380],
          spansOf: () => [[1300, 1380]],
        },
        genes: [far('chr1', 0)],
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      }),
      buildLaneCells({
        lane: s.lanes[1]!,
        genes: [far('Pp1', 2650)],
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      }),
    ].map(({ glyphs }) => glyphs.hits.map(h => Math.round(h.x1)))
    expect(hits).toEqual([[1300], [1320]])
    expect(s.lanes[1]!.baseline[0]![1]).toBeGreaterThanOrEqual(1400)
  })

  describe('with the strands split', () => {
    const gene = (
      uniqueId: string,
      refName: string,
      start: number,
      strand: number,
    ) =>
      new LaneGene(
        new SimpleFeature({
          uniqueId,
          refName,
          start,
          end: start + 100,
          strand,
          name: uniqueId,
          type: 'gene',
        }),
      )
    const rowsOf = (peach: RowFrame) => {
      const s = stack({
        features: [pairFeature('g1', 100, 200)],
        peach,
      })
      const lane = s.lanes[1]!
      const { glyphs } = buildLaneCells({
        lane,
        genes: [gene('fwd', 'Pp1', 1300, 1), gene('rev', 'Pp1', 1600, -1)],
        glyphHeight: s.glyphHeight,
        width: WIDTH,
        colors,
      })
      const line = lane.glyphTop + s.glyphHeight / 2
      const side = (name: string) => {
        const hit = glyphs.hits.find(h => h.feature.get('name') === name)!
        return hit.y2 <= line ? 'above' : hit.y1 >= line ? 'below' : 'across'
      }
      return { fwd: side('fwd'), rev: side('rev'), divider: glyphs.lineYs[0] }
    }

    test('a gene reading rightwards sits above the line and one reading leftwards below it', () => {
      const rows = rowsOf(peachFrame)
      expect(rows).toMatchObject({ fwd: 'above', rev: 'below' })
    })

    test('a flipped lane turns its genes over with it', () => {
      expect(rowsOf({ ...peachFrame, flipped: true })).toMatchObject({
        fwd: 'below',
        rev: 'above',
      })
    })
  })
})

test('a lane-pair link across a deletion both lanes carry leaves the gap open', () => {
  // one 10 kb deletion, which the lower lane reaches 1 kb later for an insertion
  const frame = (refName: string, at: number): RowFrame => ({
    ...peachFrame,
    refName,
    min: 0,
    max: 30_000,
    openings: [{ at, bp: 10_000 }],
  })
  const peach = frame('Pp1', 10_000)
  const cacao = frame('Tc1', 11_000)
  const { cells } = buildRibbonGeometry({
    stack: stack({
      features: [],
      assemblyNames: ['grape', 'peach', 'cacao'],
      peach,
      cacao,
    }),
    laneLinks: new Map([
      [
        'peach|cacao',
        {
          links: [
            new SimpleFeature({
              uniqueId: 'link',
              assemblyName: 'peach',
              refName: 'Pp1',
              start: 0,
              end: 20_000,
              strand: 1,
              mate: {
                assemblyName: 'cacao',
                refName: 'Tc1',
                start: 0,
                end: 21_000,
              },
            }),
          ],
          ops: new Map(),
        },
      ],
    ]),
    ribbonColor: 'grey',
    drawCurves: false,
  })
  const data = ribbonData(cells, 'ribbons:1')
  const drawn = Array.from({ length: data.instanceCount }, (_, i) =>
    [data.bp1[i]!, data.bp2[i]!, data.bp4[i]!, data.bp3[i]!].map(Math.round),
  )
  const piece = (f: RowFrame, start: number, end: number) =>
    frameSpan(f, start, end, WIDTH)!.map(Math.round)
  expect(drawn).toEqual([
    [...piece(peach, 0, 10_000), ...piece(cacao, 0, 11_000)],
    [...piece(peach, 10_000, 20_000), ...piece(cacao, 11_000, 21_000)],
  ])
})

// two deletions 20 kb apart that both lanes carry, 60 kb out of step on the
// lower lane, so the nearest hole across from one is the other's
test.each([
  { strand: 1, drift: 60_000 },
  { strand: -1, drift: -60_000 },
])(
  'a link of strand $strand across two shared deletions pairs them in order, with no twist between',
  ({ strand, drift }) => {
    const length = 1_000_000 + drift
    const mateAt = (bp: number) => (strand === 1 ? bp : length - bp)
    const frame = (refName: string, ats: number[]): RowFrame => ({
      ...peachFrame,
      refName,
      min: 0,
      max: 1_200_000,
      openings: ats.toSorted((a, b) => a - b).map(at => ({ at, bp: 15_000 })),
    })
    const peach = frame('Pp1', [400_000, 420_000])
    const at = [400_000 + drift, 420_000 + drift] as const
    const cacao = frame('Tc1', at.map(mateAt))
    const { cells } = buildRibbonGeometry({
      stack: stack({
        features: [],
        assemblyNames: ['grape', 'peach', 'cacao'],
        peach,
        cacao,
      }),
      laneLinks: new Map([
        [
          'peach|cacao',
          {
            links: [
              new SimpleFeature({
                uniqueId: 'link',
                assemblyName: 'peach',
                refName: 'Pp1',
                start: 0,
                end: 1_000_000,
                strand,
                mate: {
                  assemblyName: 'cacao',
                  refName: 'Tc1',
                  start: 0,
                  end: length,
                },
              }),
            ],
            ops: new Map(),
          },
        ],
      ]),
      ribbonColor: 'grey',
      drawCurves: false,
    })
    const data = ribbonData(cells, 'ribbons:1')
    const drawn = Array.from({ length: data.instanceCount }, (_, i) =>
      [data.bp1[i]!, data.bp2[i]!, data.bp4[i]!, data.bp3[i]!].map(Math.round),
    )
    const piece = (start: number, end: number, from: number, to: number) =>
      [
        ...frameSpan(peach, start, end, WIDTH)!,
        ...frameSpan(cacao, mateAt(from), mateAt(to), WIDTH)!,
      ].map(Math.round)
    expect(drawn).toEqual([
      piece(0, 400_000, 0, at[0]),
      piece(400_000, 420_000, at[0], at[1]),
      piece(420_000, 1_000_000, at[1], length),
    ])
  },
)

// The multi-way ribbons read their records on the main thread, where two-way
// synteny paints and filters the channels its worker wrote. Each case runs
// both over the same records, so a ribbon read that skips the worker's
// parsing fails here.
describe('the ribbons paint and filter as two-way synteny does', () => {
  const RIBBON = paintedRibbonColor({ field: 'x' }).value
  const recordsOf = (values: unknown[]) =>
    values.map(
      (x, i) =>
        new SimpleFeature({
          ...pairFeature(`g${i}`, 50 + i * 180, 150 + i * 180).toJSON(),
          ...(x === undefined ? {} : { x }),
        }),
    )
  function twoWay(records: Feature[], filter: FieldPredicate[]) {
    const n = records.length
    const channels = createAttributeChannels(['x'], n)
    for (const [i, record] of records.entries()) {
      writeFeatureChannels(channels.list, i, record)
    }
    const { attributes, attributeRanges } = channels.finish(n)
    const data = {
      strands: new Int8Array(n).fill(1),
      refNameDict: [],
      refNameIds: new Uint32Array(n),
      mateRefNameDict: [],
      mateRefNameIds: new Uint32Array(n),
      attributes,
      attributeRanges,
    }
    const colorAt = createComparativeColorFunction({
      field: 'x',
      data,
      trackColor: '#000',
      defaultColor: cssColorToABGR(RIBBON),
      attributeRanges,
    })
    const passes = comparativeFilter(filter, data)
    return {
      attributeRanges,
      colors: records.map((_, i) => colorAt(i)),
      kept: records.map((_, i) => passes?.(i) ?? true),
    }
  }
  function multiWay(
    records: Feature[],
    filter: FieldPredicate[],
    attributeRanges: ReturnType<typeof twoWay>['attributeRanges'],
  ) {
    const data = ribbonData(
      buildRibbonGeometry({
        stack: stack({ features: records }),
        laneLinks: undefined,
        ribbonColor: RIBBON,
        opacity: { value: 1 },
        ribbonColorField: 'x',
        attributeRanges,
        filter,
        drawCurves: false,
      }).cells,
      'ribbons:0',
    )
    return [...data.colors.subarray(0, data.instanceCount)]
  }

  test.each<[string, unknown[], FieldPredicate[]]>([
    ['text and decimal text', ['INV', '0.50', 'NA', ' core ', 'core'], []],
    ['numbers and decimal text', [0.5, '0.50', '1e-3', 'NA', 2], []],
    [
      'a has-a-value filter',
      ['INV', 'NA', '.', undefined, 'DEL'],
      [{ field: 'x', valid: true }],
    ],
    [
      'a numeric floor over text numbers',
      ['0.4', '0.50', 2, 'NA', '7'],
      [{ field: 'x', gte: 0.5 }],
    ],
    [
      'a label list',
      [' core ', 'core', 'shell', 'NA', 'cloud'],
      [{ field: 'x', oneOf: ['core'] }],
    ],
  ])('%s', (_name, values, filter) => {
    const records = recordsOf(values)
    const oracle = twoWay(records, filter)
    expect(multiWay(records, filter, oracle.attributeRanges)).toEqual(
      oracle.colors.filter((_, i) => oracle.kept[i]),
    )
  })
})

test("a ribbon with no value under a field takes every display's no-value grey, or scale.invalid", () => {
  expect(paintedRibbonColor({ field: 'group' }).value).toBe(NO_CATEGORY_COLOR)
  expect(
    paintedRibbonColor({ field: 'group', scale: { invalid: 'red' } }).value,
  ).toBe('red')
  expect(paintedRibbonColor({ value: 'blue' }).value).toBe('blue')
})

// An MCScan `.anchors` pair states the block its source chained it into: the
// block's reach on each side and the way it runs.
describe("a source's block under the pairs it chains", () => {
  const forward = {
    block: 'block0',
    blockSpan: 40,
    blockStart: 100,
    blockEnd: 400,
    blockMateStart: 1100,
    blockMateEnd: 1400,
    blockStrand: 1,
  }
  const against = {
    block: 'block1',
    blockSpan: 10,
    blockStart: 500,
    blockEnd: 700,
    blockMateStart: 1500,
    blockMateEnd: 1700,
    blockStrand: -1,
  }
  const pairIn = (
    name: string,
    start: number,
    end: number,
    block: Record<string, unknown>,
  ) =>
    new SimpleFeature({ ...pairFeature(name, start, end).toJSON(), ...block })
  const blocked = () =>
    stack({
      features: [
        pairIn('g1', 100, 200, forward),
        pairIn('g2', 300, 400, forward),
        pairIn('g3', 500, 600, against),
        pairFeature('g4', 800, 900),
      ],
    })
  const geometryOf = (filter: FieldPredicate[] = []) =>
    buildRibbonGeometry({
      stack: blocked(),
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      filter,
      drawCurves: false,
    })

  test('each block draws once, behind its gutter and at half its pairs’ alpha', () => {
    const [grape, peach] = blocked().lanes
    const { cells, layers } = geometryOf()
    expect(layers.map(layer => layer.key)).toEqual(['underlay:0', 'ribbons:0'])
    const under = ribbonData(cells, 'underlay:0')
    const pairs = ribbonData(cells, 'ribbons:0')
    expect(pairs.instanceCount).toBe(4)
    expect(under.instanceCount).toBe(2)
    expect([under.bp1[0], under.bp2[0]]).toEqual(
      grape!.spanOf('chr1', 100, 400),
    )
    expect([under.bp4[0], under.bp3[0]]).toEqual(
      peach!.spanOf('Pp1', 1100, 1400),
    )
    expect([under.bp1[1], under.bp2[1]]).toEqual(
      grape!.spanOf('chr1', 500, 700),
    )
    expect([under.bp4[1], under.bp3[1]]).toEqual(
      peach!.spanOf('Pp1', 1700, 1500),
    )
    expect(under.bp4[1]).toBeGreaterThan(under.bp3[1]!)
    expect(abgrAlpha(under.colors[0]!)).toBe(
      Math.round(abgrAlpha(pairs.colors[0]!) * 0.5),
    )
  })

  test('a block whose pairs the filter drops draws nothing', () => {
    const { cells } = geometryOf([{ field: 'blockSpan', gte: 30 }])
    expect(ribbonData(cells, 'underlay:0').instanceCount).toBe(1)
    expect(ribbonData(cells, 'ribbons:0').instanceCount).toBe(2)
  })

  // the block record has no `ks` and runs one way; its pairs decide
  test('a block draws where one of its pairs passes a filter it could not', () => {
    const kept = (filter: FieldPredicate[]) => {
      const { cells } = buildRibbonGeometry({
        stack: stack({
          features: [
            pairIn('g1', 100, 200, { ...forward, ks: 0.2 }),
            pairIn('g2', 300, 400, { ...forward, ks: 0.8, strand: -1 }),
          ],
        }),
        laneLinks: undefined,
        ribbonColor: 'grey',
        attributeRanges: { ks: { min: 0, max: 1 } },
        filter,
        drawCurves: false,
      })
      return [
        ribbonData(cells, 'ribbons:0').instanceCount,
        cells.has('underlay:0') ? 1 : 0,
      ]
    }
    expect(kept([{ field: 'ks', gte: 0.5 }])).toEqual([1, 1])
    expect(kept([{ field: 'strand', equal: -1 }])).toEqual([1, 1])
    expect(kept([{ field: 'ks', gte: 0.9 }])).toEqual([0, 0])
  })

  // the pair skips the lane between, and a block spans one gutter
  test('a pair bridged across a lane draws no block', () => {
    const { cells, layers } = buildRibbonGeometry({
      stack: stack({
        features: [
          new SimpleFeature({
            ...pairFeature('g1', 100, 200, {
              mate: 'cacao',
              mateRef: 'Tc1',
            }).toJSON(),
            ...forward,
          }),
          pairFeature('g2', 300, 400),
        ],
        assemblyNames: ['grape', 'peach', 'cacao'],
      }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(ribbonData(cells, 'ribbons:0>2').instanceCount).toBe(1)
    expect(layers.map(layer => layer.key)).toEqual([
      'ribbons:0',
      'ribbons:0>2',
      'ribbons:1',
    ])
  })

  test('color by block paints each band its pairs’ color', () => {
    const { cells } = buildRibbonGeometry({
      stack: blocked(),
      laneLinks: undefined,
      ribbonColor: 'grey',
      ribbonColorField: 'block',
      attributeRanges: { block: { labels: ['block0', 'block1'], colors: {} } },
      drawCurves: false,
    })
    const opaque = (packed: number | undefined) =>
      withAbgrAlpha(packed ?? 0, 255)
    const under = ribbonData(cells, 'underlay:0')
    const pairs = ribbonData(cells, 'ribbons:0')
    expect(opaque(under.colors[0])).toBe(opaque(pairs.colors[0]))
    expect(opaque(under.colors[1])).toBe(opaque(pairs.colors[2]))
    expect(opaque(under.colors[0])).not.toBe(opaque(under.colors[1]))
  })

  test('the cells list in the order the layers draw', () => {
    const { cells, layers } = geometryOf()
    expect([...cells.keys()]).toEqual(layers.map(layer => layer.key))
  })

  test('pairs naming no block draw no layer under them', () => {
    const { layers } = buildRibbonGeometry({
      stack: stack({ features: [pairFeature('g1', 100, 200)] }),
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
    })
    expect(layers.map(layer => layer.key)).toEqual(['ribbons:0'])
  })

  test('a hovered block names its reach on both lanes, its direction and its span', () => {
    const [grape, peach] = blocked().lanes
    const geometry = geometryOf()
    const under = ribbonData(geometry.cells, 'underlay:0')
    const target = geometry.targets[under.instanceFeatureIdx[1]!]!
    expect(ribbonFeatureId(geometry, target)).toBe(
      under.instanceFeatureIdx[1]! + 1,
    )
    const ranges = {
      block: { labels: ['block0', 'block1'], colors: {} },
      blockSpan: { min: 10, max: 40 },
    }
    expect(
      ribbonTooltip(
        target.label,
        ribbonSides(grape!, peach!, target, undefined),
        target.feature,
        ranges,
      ).split('\n'),
    ).toEqual([
      'grape chr1:501-700 (200bp)',
      'peach Pp1:1,501-1,700 (200bp)',
      'Inverted',
      'block: block1',
      'blockSpan: 10',
    ])
  })

  // a block has no `ks` of its own, so it takes the color a missing value
  // paints, whichever of its pairs the lane places first
  test('a color field the pairs each hold paints the block none of their colors', () => {
    const bandColor = (ks: number[]) => {
      const { cells } = buildRibbonGeometry({
        stack: stack({
          features: [
            pairIn('g1', 100, 200, { ...forward, ks: ks[0] }),
            pairIn('g2', 300, 400, { ...forward, ks: ks[1] }),
          ],
        }),
        laneLinks: undefined,
        ribbonColor: 'rgb(130,130,130)',
        ribbonColorField: 'ks',
        attributeRanges: { ks: { min: 0, max: 1 } },
        drawCurves: false,
      })
      const opaque = (packed: number | undefined) =>
        withAbgrAlpha(packed ?? 0, 255)
      const pairs = ribbonData(cells, 'ribbons:0')
      const band = opaque(ribbonData(cells, 'underlay:0').colors[0])
      expect(opaque(pairs.colors[0])).not.toBe(opaque(pairs.colors[1]))
      expect([opaque(pairs.colors[0]), opaque(pairs.colors[1])]).not.toContain(
        band,
      )
      return band
    }
    expect(bandColor([0.1, 0.9])).toBe(bandColor([0.9, 0.1]))
  })

  // the second gene pair is far from the base in proportion across from it
  test.each([
    { name: 'run along the anchor', strand: 1, anchorRow: 0 },
    { name: 'run against the anchor', strand: -1, anchorRow: 0 },
    { name: 'under a lane above the anchor', strand: 1, anchorRow: 1 },
  ])(
    'a block a displayed region cuts, $name, ends on both rows at its last pair in the region',
    ({ strand, anchorRow }) => {
      const mateOf = (start: number, end: number) =>
        strand === 1
          ? ([start, end] as const)
          : ([3400 - end, 3400 - start] as const)
      const block = {
        block: 'block0',
        blockSpan: 40,
        blockStart: 500,
        blockEnd: 900,
        blockMateStart: 1500,
        blockMateEnd: 1900,
        blockStrand: strand,
      }
      const pair = (start: number, end: number, from: number, to: number) => {
        const { mate, ...record } = pairFeature(
          `g${start}`,
          start,
          end,
        ).toJSON()
        const [mateStart, mateEnd] = mateOf(from, to)
        return new SimpleFeature({
          ...record,
          ...block,
          strand,
          mate: {
            ...(mate as { refName: string }),
            start: mateStart,
            end: mateEnd,
          },
        })
      }
      const every = [
        pair(500, 540, 1500, 1540),
        pair(560, 600, 1800, 1840),
        pair(720, 760, 1850, 1870),
        pair(860, 900, 1860, 1900),
      ]
      const bandsIn = (
        regions: { start: number; end: number }[],
        fetched = every,
        onScreen = fetched,
      ) => {
        const s = regionStack({
          features: onScreen,
          regions,
          assemblyNames:
            anchorRow === 0 ? ['grape', 'peach'] : ['peach', 'grape'],
          anchorRow,
        })
        const { cells } = buildRibbonGeometry({
          stack: s,
          anchorRecords: fetched,
          laneLinks: undefined,
          ribbonColor: 'grey',
          drawCurves: false,
        })
        const d = cells.has('underlay:0')
          ? ribbonData(cells, 'underlay:0')
          : undefined
        const bands = Array.from({ length: d?.instanceCount ?? 0 }, (_, i) => {
          const upper = [d!.bp1[i]!, d!.bp2[i]!]
          const lower = [d!.bp4[i]!, d!.bp3[i]!]
          return (anchorRow === 0 ? [upper, lower] : [lower, upper]).map(px =>
            px.map(Math.round),
          )
        })
        const bpPerPx =
          regions.reduce((sum, r) => sum + r.end - r.start, 0) / WIDTH
        const joined = (
          region: number,
          [start, end]: [number, number],
          [from, to]: [number, number],
        ) => {
          const before = regions
            .slice(0, region)
            .reduce((sum, r) => sum + r.end - r.start, 0)
          const px = (bp: number) =>
            (before + bp - regions[region]!.start) / bpPerPx
          const [lo, hi] = mateOf(from, to)
          return [
            [px(start), px(end)],
            s.lanes[1 - anchorRow]!.spanOf(
              'Pp1',
              strand === 1 ? lo : hi,
              strand === 1 ? hi : lo,
            )!,
          ].map(span => span.map(Math.round))
        }
        return { bands, joined }
      }
      const one = bandsIn([{ start: 400, end: 650 }])
      expect(one.bands).toEqual([one.joined(0, [500, 600], [1500, 1840])])

      const zoomedIn = bandsIn(
        [{ start: 400, end: 800 }],
        every,
        every.slice(0, 2),
      )
      expect(zoomedIn.bands).toEqual([
        zoomedIn.joined(0, [500, 760], [1500, 1870]),
      ])

      const acrossTheEnd = bandsIn(
        [{ start: 400, end: 650 }],
        [every[0]!, pair(600, 800, 1600, 1800)],
      )
      expect(acrossTheEnd.bands).toEqual([
        acrossTheEnd.joined(0, [500, 650], [1500, 1650]),
      ])

      const two = bandsIn([
        { start: 550, end: 650 },
        { start: 700, end: 1000 },
      ])
      expect(two.bands).toEqual([
        two.joined(0, [560, 600], [1800, 1840]),
        two.joined(1, [720, 900], [1850, 1900]),
      ])

      const twice = bandsIn([
        { start: 500, end: 650 },
        { start: 500, end: 650 },
      ])
      expect(twice.bands).toEqual(
        [0, 1].map(i => twice.joined(i, [500, 600], [1500, 1840])),
      )

      expect(bandsIn([{ start: 610, end: 700 }]).bands).toEqual([])
    },
  )

  // a copy lane stacked over the anchor: the block's mate side is the upper
  // lane, and the record a click opens still faces the anchor
  test('a lane above the anchor draws the block mate side up', () => {
    const s = stack({
      features: [pairIn('g3', 500, 600, against)],
      assemblyNames: ['peach', 'grape'],
      anchorRow: 1,
    })
    const [peach, grape] = s.lanes
    const geometry = buildRibbonGeometry({
      stack: s,
      laneLinks: undefined,
      ribbonColor: 'grey',
      drawCurves: false,
      rowsVsAnchor: true,
    })
    const under = ribbonData(geometry.cells, 'underlay:0')
    expect([under.bp1[0], under.bp2[0]]).toEqual(
      peach!.spanOf('Pp1', 1700, 1500),
    )
    expect([under.bp4[0], under.bp3[0]]).toEqual(
      grape!.spanOf('chr1', 500, 700),
    )
    const target = geometry.targets[under.instanceFeatureIdx[0]!]!
    expect(target.feature.get('assemblyName')).toBe('grape')
    expect(
      ribbonEnds(ribbonSides(peach!, grape!, target, undefined)),
    ).toMatchObject([
      { assemblyName: 'peach', refName: 'Pp1', start: 1500, end: 1700 },
      { assemblyName: 'grape', refName: 'chr1', start: 500, end: 700 },
    ])
  })
})
