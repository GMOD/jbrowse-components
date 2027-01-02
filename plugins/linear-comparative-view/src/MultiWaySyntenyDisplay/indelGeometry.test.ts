import { CIGAR_D, CIGAR_M, CIGAR_RUN } from '@jbrowse/cigar-utils'
import { dedupe } from '@jbrowse/core/util'
import { cssColorToABGR, withAbgrAlpha } from '@jbrowse/core/util/colorBits'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import {
  CIGAR_OP_D,
  CIGAR_OP_I,
  SyntenyFeature,
  clipFeatureToRegion,
  colorSchemes,
} from '@jbrowse/synteny-core'

import { createSyntenyPicker } from '../LinearSyntenyDisplay/syntenyPickEngine.ts'
import {
  KIND_BASE,
  KIND_CIGAR_D,
  KIND_CIGAR_I,
} from '../LinearSyntenyRPC/syntenyKinds.ts'
import { liftAlignmentOps, multiWayFeaturesOf } from './MultiWayGetFeatures.ts'
import { lanePairKey } from './alignmentOps.ts'
import { assemblyGapTest } from './laneGaps.ts'
import { laneGeometry } from './laneStack.ts'
import { laneStackOn } from './laneStage.ts'
import { SPLIT_AT_GAP_BP, groupFeatures } from './layoutMultiWay.ts'
import { buildRibbonGeometry, ribbonInkOnScreen } from './multiwayGeometry.ts'
import { NO_LANE_TRACKS, ribbonPickState } from './multiwayRenderTypes.ts'
import { polygonPickCtx } from './testEnv.ts'

import type { MultiWayFeatures } from './MultiWayGetFeatures.ts'
import type { AssemblyGap } from './laneGaps.ts'
import type { LaneOpening, RowFrame } from './layoutMultiWay.ts'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { SyntenyOpacitySnapshot } from '@jbrowse/synteny-core'

// every row at 50 bp/px over 40 kb, the records as the worker cuts them
const SPAN = 40_000
const WIDTH = 800
const WHOLE = { start: 0, end: SPAN }

interface Interval {
  start: number
  end: number
}

function record(
  cg: string,
  {
    id = 'r1',
    at = 0,
    mateAt = 0,
    strand = 1,
    on = 'grape',
    onRef = 'chr1',
    mate = 'peach',
    mateRef = 'Pp1',
  } = {},
) {
  const bp = (ops: string) =>
    [...cg.matchAll(/(\d+)([MIDN])/g)]
      .filter(([, , op]) => ops.includes(op!))
      .reduce((sum, [, length]) => sum + Number(length), 0)
  return new SyntenyFeature({
    uniqueId: id,
    refName: onRef,
    start: at,
    end: at + bp('MDN'),
    strand,
    assemblyName: on,
    CIGAR: cg,
    mate: {
      assemblyName: mate,
      refName: mateRef,
      start: mateAt,
      end: mateAt + bp('MI'),
    },
  })
}

function fetched(records: Feature[], windows: Interval[] = [WHOLE]) {
  return multiWayFeaturesOf(
    liftAlignmentOps(
      windows.flatMap(window =>
        records.flatMap(r =>
          clipFeatureToRegion(r, window, SPLIT_AT_GAP_BP, true),
        ),
      ),
    ),
  )
}

const rowFrame = (refName: string, more: Partial<RowFrame> = {}): RowFrame => ({
  refName,
  min: 0,
  max: SPAN,
  flipped: false,
  alsoOn: [],
  alsoOnMore: 0,
  alsoAt: [],
  fitMin: 0,
  fitMax: SPAN,
  ...more,
})

function draw(
  records: Feature[],
  {
    openings,
    gaps = [],
    indels = 'full',
    windows,
    region = WHOLE,
    lanes = ['grape', 'peach'],
    frame = {},
    anchorSpan,
    links = [],
    given,
    placed = true,
    displayed = [region],
    opacity,
    filter,
    graphNodes,
  }: {
    openings?: LaneOpening[]
    gaps?: AssemblyGap[]
    indels?: 'full' | 'matches' | 'off'
    windows?: Interval[]
    region?: Interval
    lanes?: string[]
    frame?: Partial<RowFrame>
    anchorSpan?: Interval
    /** records as a display holds them, in place of `records` */
    given?: Pick<MultiWayFeatures, 'features' | 'ops' | 'gapsBeside'>
    /** whether the lanes have a base on screen */
    placed?: boolean
    /** the anchor's displayed regions, the canvas over them all */
    displayed?: (Interval & { refName?: string })[]
    opacity?: SyntenyOpacitySnapshot
    filter?: FieldPredicate[]
    graphNodes?: boolean
    /** peach's own records against cacao, the lane pair's */
    links?: Feature[]
  } = {},
) {
  const fetchedAll = given ?? fetched(records, windows)
  const { ops: anchorOps, gapsBeside } = fetchedAll
  // as the display keeps one record of an id
  const features = dedupe(fetchedAll.features, f => f.id())
  const pair = fetched(links)
  const { start: min, end: max } = region
  const geometry = buildRibbonGeometry({
    stack: laneStackOn(
      {
        layout: {
          displayedRegions: displayed.map(r => ({
            assemblyName: 'grape',
            refName: 'chr1',
            ...r,
          })),
          bpPerPx: displayed.reduce((bp, r) => bp + r.end - r.start, 0) / WIDTH,
          offsetPx: 0,
          wholePx: false,
        },
        originPx: 0,
        width: WIDTH,
        anchorReversed: false,
        canon: refName => refName,
      },
      {
        assemblyNames: lanes,
        anchorRow: lanes.indexOf('grape'),
        groups: groupFeatures(features),
        rowFrames: new Map(
          !placed
            ? []
            : [
                [
                  'peach',
                  rowFrame('Pp1', {
                    min,
                    max,
                    ...(openings ? { openings } : {}),
                    ...frame,
                  }),
                ],
                ['cacao', rowFrame('Tc1')],
              ],
        ),
        contigOf: () => undefined,
        refNameAliasOf: () => undefined,
        geometry: laneGeometry(240, lanes.length),
        ...(anchorSpan
          ? { anchorSpan: { refName: 'chr1', ...anchorSpan } }
          : {}),
      },
    ),
    anchorRecords: features,
    anchorOps,
    laneLinks:
      links.length > 0
        ? new Map([
            [
              lanePairKey('peach', 'cacao'),
              {
                links: pair.features,
                ops: pair.ops,
                gapsBeside: pair.gapsBeside,
              },
            ],
          ])
        : undefined,
    ribbonColor: 'grey',
    ribbonColorField: 'strand',
    drawCurves: false,
    ...(opacity ? { opacity } : {}),
    ...(filter ? { filter } : {}),
    rowsVsAnchor: links.length === 0,
    indels,
    assemblyGaps: gaps,
    gapsBeside,
    ...(graphNodes ? { graphNodes } : {}),
    width: WIDTH,
  })
  const shapes = (key: string) => {
    const cell = geometry.cells.get(key)
    return cell?.kind === 'ribbons'
      ? Array.from({ length: cell.data.instanceCount }, (_, i) => ({
          kind: cell.data.kinds[i],
          top: [cell.data.bp1[i]!, cell.data.bp2[i]!].map(Math.round),
          foot: [cell.data.bp4[i]!, cell.data.bp3[i]!].map(Math.round),
        }))
      : []
  }
  return {
    geometry,
    shapes,
    ribbons: shapes('ribbons:0'),
    indels: shapes('indels:0'),
    painted: geometry.indels.map(({ op, anchor, mate }) => ({
      op,
      anchor: [anchor.start, anchor.end],
      mate: [mate.start, mate.end],
    })),
  }
}

const colorsOf = (
  { cells }: ReturnType<typeof buildRibbonGeometry>,
  key: string,
) => {
  const cell = cells.get(key)
  return cell?.kind === 'ribbons' ? [...cell.data.colors] : []
}

describe('an alignment’s own indels', () => {
  test('a deletion inside one record joins its anchor stretch to the lane’s one point', () => {
    const { ribbons, indels, geometry } = draw([record('10000M2791D10000M')])
    expect(ribbons).toEqual([
      { kind: KIND_BASE, top: [0, 200], foot: [0, 200] },
      { kind: KIND_BASE, top: [256, 456], foot: [200, 400] },
    ])
    expect(indels).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 256], foot: [200, 200] },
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
      { kind: KIND_CIGAR_I, top: [200, 200], foot: [200, 300] },
    ])
    const reverse = draw([record('5000M5000I10000M', { strand: -1 })])
    expect(reverse.indels).toEqual([
      { kind: KIND_CIGAR_I, top: [100, 100], foot: [200, 300] },
    ])
    expect(reverse.painted).toEqual([
      { op: 'I', anchor: [5000, 5000], mate: [10_000, 15_000] },
    ])
  })

  test('they take the strand scheme’s colors at the ribbons’ own opacity, in a layer under the ribbons', () => {
    const { geometry } = draw([record('10000M2791D5000M5000I10000M')])
    const { D, I } = colorSchemes.strand.cigarColors
    const alpha = Math.round(0.3 * 255)
    expect(colorsOf(geometry, 'indels:0')).toEqual(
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
      { kind: KIND_CIGAR_D, top: [200, 440], foot: [200, 440] },
    ])
    expect(painted).toEqual([
      { op: 'D', anchor: [10_000, 22_000], mate: [10_000, 10_000] },
    ])
  })

  test('an insertion the splitter cut out joins the anchor’s point to the lane stretch', () => {
    const { indels } = draw([record('10000M12000I10000M')])
    expect(indels).toEqual([
      { kind: KIND_CIGAR_I, top: [200, 200], foot: [200, 440] },
    ])
  })

  // the hole opens at the lane's low end of the gap, on either strand
  test('a replacement is painted as both ops, side by side, on either strand', () => {
    const replaced = (strand: number) =>
      draw([record('10000M1000I12000D10000M', { strand })], {
        openings: [{ at: 10_000, bp: 11_000 }],
      })
    const forward = replaced(1)
    expect(forward.indels).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 440], foot: [200, 420] },
      { kind: KIND_CIGAR_I, top: [440, 440], foot: [420, 440] },
    ])
    expect(forward.painted).toEqual([
      { op: 'D', anchor: [10_000, 22_000], mate: [10_000, 10_000] },
      { op: 'I', anchor: [22_000, 22_000], mate: [10_000, 11_000] },
    ])
    const reverse = replaced(-1)
    expect(reverse.indels).toEqual([
      { kind: KIND_CIGAR_I, top: [200, 200], foot: [420, 440] },
      { kind: KIND_CIGAR_D, top: [200, 440], foot: [420, 200] },
    ])
    expect(reverse.painted).toEqual([
      { op: 'I', anchor: [10_000, 10_000], mate: [10_000, 11_000] },
      { op: 'D', anchor: [10_000, 22_000], mate: [10_000, 10_000] },
    ])
  })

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

  test('an op over the edges of two fetch windows is painted inside each, and blank between them', () => {
    for (const [cg, end] of [
      ['10000M12000D10000M', 22_000],
      ['10000M9000D10000M', 19_000],
    ] as const) {
      const { ribbons, painted } = draw([record(cg)], {
        windows: [
          { start: 0, end: 15_000 },
          { start: 17_000, end: SPAN },
        ],
      })
      expect(ribbons).toHaveLength(2)
      expect(painted).toEqual([
        { op: 'D', anchor: [10_000, 15_000], mate: [10_000, 10_000] },
        { op: 'D', anchor: [17_000, end], mate: [10_000, 10_000] },
      ])
    }
  })

  test.each([
    ['inside one record', '10000M2791D10000M', 10_000, 10_000],
    ['inside one record, of N', '10000M5000I10000M', 12_000, 12_100],
    ['cut out between two runs', '10000M12000D10000M', 10_000, 10_000],
    ['beside bases that hold it', '10000M1000I2791D10000M', 10_400, 10_500],
    ['before bases that hold it', '10000M2791D1000I10000M', 10_400, 10_500],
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
      colorsOf(geometry, 'ribbons:0')[0]! & 0xffffff,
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
      { kind: KIND_BASE, top: [0, 456], foot: [0, 400] },
    ])
    expect([...geometry.cells.keys()]).toEqual(['ribbons:0'])
  })

  test('a gap in the bases a matched base parts from a deletion leaves the deletion painted', () => {
    const gap = {
      assemblyName: 'peach',
      refName: 'Pp1',
      start: 10_400,
      end: 10_500,
      n: 100,
      anchor: { refName: 'chr1', start: 10_000, end: 12_000 },
    }
    expect(
      draw([record('10000M1000I10M2791D10000M')], { gaps: [gap] }).painted,
    ).toEqual([{ op: 'D', anchor: [10_010, 12_801], mate: [11_010, 11_010] }])
  })

  test('several ops between two runs are listed as all that is skipped and all that is added', () => {
    expect(
      draw([record('10000M12000D300I500D10000M')], {
        openings: [{ at: 10_000, bp: 12_200 }],
      }).painted,
    ).toEqual([
      { op: 'D', anchor: [10_000, 22_500], mate: [10_000, 10_000] },
      { op: 'I', anchor: [22_500, 22_500], mate: [10_000, 10_300] },
    ])
  })
})

describe('an alignment that begins or ends with an indel', () => {
  const at = (op: string, anchor: number[], mate: number[]) => ({
    op,
    anchor,
    mate,
  })

  // the lane bases read down from the record's end on the reverse strand
  test.each([
    {
      cg: '10000M2791D',
      forward: [at('D', [10_000, 12_791], [10_000, 10_000])],
      reverse: [at('D', [10_000, 12_791], [0, 0])],
    },
    {
      cg: '10000M12000D',
      forward: [at('D', [10_000, 22_000], [10_000, 10_000])],
      reverse: [at('D', [10_000, 22_000], [0, 0])],
    },
    {
      cg: '2791D10000M',
      forward: [at('D', [0, 2791], [0, 0])],
      reverse: [at('D', [0, 2791], [10_000, 10_000])],
    },
    {
      cg: '12000D10000M',
      forward: [at('D', [0, 12_000], [0, 0])],
      reverse: [at('D', [0, 12_000], [10_000, 10_000])],
    },
    {
      cg: '10000M500I12000D',
      forward: [
        at('I', [10_000, 10_000], [10_000, 10_500]),
        at('D', [10_000, 22_000], [10_500, 10_500]),
      ],
      reverse: [
        at('I', [10_000, 10_000], [0, 500]),
        at('D', [10_000, 22_000], [0, 0]),
      ],
    },
    {
      cg: '500I2791D10000M',
      forward: [at('I', [0, 0], [0, 500]), at('D', [0, 2791], [500, 500])],
      reverse: [
        at('I', [0, 0], [10_000, 10_500]),
        at('D', [0, 2791], [10_000, 10_000]),
      ],
    },
  ])('$cg is painted to its stated end, on either strand', c => {
    expect(draw([record(c.cg)]).painted).toEqual(c.forward)
    expect(draw([record(c.cg, { strand: -1 })]).painted).toEqual(c.reverse)
  })

  test('its ribbon is that of its matched bases, and the shape stands on the last of them', () => {
    const { ribbons, indels } = draw([record('10000M12000D')])
    expect(ribbons).toEqual(draw([record('10000M')]).ribbons)
    expect(indels).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 440], foot: [200, 200] },
    ])
  })

  test('the window’s edge cuts an op at any size, on either strand', () => {
    const cut = (cg: string, strand: number, start: number, end: number) =>
      draw([record(cg, { strand })], { windows: [{ start, end }] }).painted
    for (const [cg, to] of [
      ['10000M1000I8000D10000M', 18_000],
      ['10000M1000I12000D10000M', 22_000],
    ] as const) {
      expect(cut(cg, 1, 0, 14_000)).toEqual([
        at('I', [10_000, 10_000], [10_000, 11_000]),
        at('D', [10_000, 14_000], [11_000, 11_000]),
      ])
      expect(cut(cg, -1, 0, 14_000)).toEqual([
        at('I', [10_000, 10_000], [10_000, 11_000]),
        at('D', [10_000, 14_000], [10_000, 10_000]),
      ])
      // the inserted bases stand where the deletion starts, off this window
      expect(cut(cg, 1, 14_000, SPAN)).toEqual([
        at('D', [14_000, to], [11_000, 11_000]),
      ])
      expect(cut(cg, -1, 14_000, SPAN)).toEqual([
        at('D', [14_000, to], [10_000, 10_000]),
      ])
    }
  })

  test('one at a gap in the assembly is left blank', () => {
    expect(
      draw([record('10000M12000D')], {
        gaps: [
          {
            assemblyName: 'peach',
            refName: 'Pp1',
            start: 10_000,
            end: 10_100,
            n: 100,
            anchor: { refName: 'chr1', start: 10_000, end: 22_000 },
          },
        ],
      }).painted,
    ).toEqual([])
  })
})

test('a skip on a lane slid off its point slants to it, and is not drawn once that is out of reach', () => {
  const footSlid = (bp: number) =>
    draw([record('100000M2000D100000M')], {
      windows: [{ start: 0, end: 202_000 }],
      region: { start: 90_000, end: 130_000 },
      frame: { min: 90_000 - bp, max: 130_000 - bp },
    }).indels.map(({ foot }) => foot)
  expect(footSlid(0)).toEqual([[200, 200]])
  expect(footSlid(50_000)).toEqual([[1200, 1200]])
  expect(footSlid(80_000)).toEqual([])
})

describe('a lane with no base on screen', () => {
  const inside = { region: { start: 14_000, end: 16_000 }, placed: false }

  test.each([
    ['between two runs', '10000M12000D10000M', WHOLE],
    [
      'up to the edge of the window',
      '10000M12000D10000M',
      { start: 9000, end: 17_000 },
    ],
  ])(
    'is painted straight down by an op across the screen %s',
    (_, cg, window) => {
      const { indels, ribbons, geometry } = draw([record(cg)], {
        ...inside,
        windows: [window],
      })
      expect(ribbons).toEqual([])
      expect(indels).toHaveLength(1)
      expect(indels[0]!.foot).toEqual(indels[0]!.top)
      expect(indels[0]!.top[0]).toBeLessThanOrEqual(0)
      expect(indels[0]!.top[1]).toBeGreaterThanOrEqual(WIDTH)
      expect(geometry.targets[0]!.feature.get('recordId')).toBe('r1')
    },
  )

  test('stays blank on a copy’s lane, which another copy’s record could be read for', () => {
    expect(
      draw([record('10000M12000D10000M')], {
        ...inside,
        lanes: ['grape', '{peach}Pp1'],
      }).geometry.indels,
    ).toEqual([])
  })

  test('is as faint as a ribbon of its record, and gone with one', () => {
    const over = (more: Parameters<typeof draw>[1]) =>
      draw([record('10000M12000D10000M')], { ...inside, ...more }).geometry
    expect(
      over({ filter: [{ field: 'length', gte: 1000 }] }).indels,
    ).toHaveLength(1)
    expect(
      over({ filter: [{ field: 'length', gte: 1_000_000 }] }).indels,
    ).toEqual([])
    expect(over({ opacity: { value: 0 } }).indels).toEqual([])
    const [ink] = colorsOf(over({ opacity: { value: 0.5 } }), 'indels:0')
    expect(ink! >>> 24).toBe(128)
  })

  test('counts no added base as skipped', () => {
    // skips 1 kb of the 2 kb on screen, and adds 12 kb there
    const { painted } = draw([record('14000M12000I1000D10000M')], inside)
    expect(painted).toEqual([])
  })

  test('stays blank where the op skips one of two displayed regions', () => {
    const cg = '10000M12000D10000M'
    const across = (second: Interval) =>
      draw([record(cg)], {
        ...inside,
        displayed: [{ start: 12_000, end: 14_000 }, second],
      }).geometry.indels.length
    expect(across({ start: 24_000, end: 26_000 })).toBe(0)
    expect(across({ start: 16_000, end: 18_000 })).toBe(1)
  })

  test('stays blank where the op ends on screen, or no one record skips it all', () => {
    expect(draw([record('3000M12000D10000M')], inside).geometry.indels).toEqual(
      [],
    )
    expect(
      draw(
        [
          record('10000M'),
          record('10000M', { id: 'r2', at: 22_000, mateAt: 10_000 }),
        ],
        inside,
      ).geometry.indels,
    ).toEqual([])
  })
})

describe('a stretch one record of a genome skips and another pairs', () => {
  const skips = record('5000M11000D3000I5000M')
  const on = (cg: string, at: number, onRef = 'chr1') =>
    record(cg, { id: 'r2', at, onRef, mateRef: 'Pp2' })
  const shapes = (other: Feature, more: Parameters<typeof draw>[1] = {}) =>
    draw([skips, other], { graphNodes: true, ...more }).painted.filter(
      ({ anchor }) => anchor[0] === 5000 || anchor[0] === 16_000,
    )
  const both = [
    { op: 'D', anchor: [5000, 16_000], mate: [5000, 5000] },
    { op: 'I', anchor: [16_000, 16_000], mate: [5000, 8000] },
  ]
  // of a graph's, what is skipped past the bases in its place
  const shorter = [{ op: 'D', anchor: [5000, 13_000], mate: [5000, 5000] }]

  test('is no skip of the genome’s, whole or in part, nor are the bases in its place an addition', () => {
    expect(shapes(on('20000M', 0))).toEqual([])
    expect(shapes(on('1M', 15_999))).toEqual([])
    expect(shapes(on('1M', 5000))).toEqual([])
  })

  test('is one where the other record ends beside it, skips it too, or lies on another chromosome', () => {
    expect(shapes(on('4000M', 1000))).toEqual(shorter)
    expect(shapes(on('4000M', 16_000))).toEqual(shorter)
    expect(shapes(on('2000M9000D500I2000D2000M', 3000)).length).toBeGreaterThan(
      0,
    )
    expect(shapes(on('20000M', 0, 'chr2'))).toEqual(shorter)
  })

  test('is read off a coarse alignment too, whose matches are two words each', () => {
    const run = (bp: number) => [
      (bp << 4) | CIGAR_RUN,
      ((bp - 10) << 4) | CIGAR_RUN,
    ]
    const coarse = (at: number, ...ops: number[][]) =>
      new SyntenyFeature({
        uniqueId: 'r2',
        refName: 'chr1',
        start: at,
        end: 20_000,
        strand: 1,
        assemblyName: 'grape',
        alignmentOps: Uint32Array.from(ops.flat()),
        mate: { assemblyName: 'peach', refName: 'Pp2', start: 0, end: 50_000 },
      })
    expect(shapes(coarse(0, run(20_000)))).toEqual([])
    // matched up to where the skip starts and from where it ends
    expect(
      shapes(coarse(0, run(5000), [(11_000 << 4) | CIGAR_D], run(4000))),
    ).toEqual(expect.arrayContaining(shorter))
  })

  test('is no skip where the other record states no alignment, which pairs all of it', () => {
    const bare = new SyntenyFeature({
      uniqueId: 'r2',
      refName: 'chr1',
      start: 15_000,
      end: 20_000,
      strand: 1,
      assemblyName: 'grape',
      mate: { assemblyName: 'peach', refName: 'Pp2', start: 0, end: 5000 },
    })
    expect(shapes(bare)).toEqual([])
  })

  test('is none on a lane above the anchor either', () => {
    const above = { lanes: ['peach', 'grape'] }
    expect(shapes(on('4000M', 16_000), above)).toEqual(shorter)
    expect(shapes(on('20000M', 0), above)).toEqual([])
  })

  test('is one in an alignment’s own words', () => {
    expect(shapes(on('20000M', 0), { graphNodes: false })).toEqual(both)
  })

  test('leaves an insertion that skips nothing', () => {
    const { painted } = draw([record('9000M3000I9000M'), on('18000M', 0)], {
      graphNodes: true,
    })
    expect(painted).toEqual([
      { op: 'I', anchor: [9000, 9000], mate: [9000, 12_000] },
    ])
  })
})

describe('bases a lane has in the place of what it skips', () => {
  const painted = (cg: string, more: Parameters<typeof draw>[1] = {}) =>
    draw([record(cg)], { graphNodes: true, ...more }).painted

  test('leave a graph’s lane only the difference, since its nodes do not say that they are other sequence', () => {
    expect(painted('5000M2000D2000I5000M')).toEqual([])
    expect(painted('5000M2000I2000D5000M')).toEqual([])
    expect(painted('5000M3000D1000I5000M')).toEqual([
      { op: 'D', anchor: [5000, 7000], mate: [5000, 5000] },
    ])
    expect(painted('5000M1000D3000I5000M')).toEqual([
      { op: 'I', anchor: [6000, 6000], mate: [6000, 8000] },
    ])
    // however many ops state them
    expect(painted('5000M500D1000I2500D5000M')).toEqual([
      { op: 'D', anchor: [5000, 7000], mate: [5000, 5000] },
    ])
  })

  test('leave it at the low end of the lane’s bases there, where the lane’s hole opens', () => {
    const turned = { strand: -1 as const, mateAt: 0 }
    const { painted: shown } = draw([record('5000M3000D1000I5000M', turned)], {
      graphNodes: true,
    })
    expect(shown).toEqual([
      { op: 'D', anchor: [6000, 8000], mate: [5000, 5000] },
    ])
    expect(painted('5000M16000D4000I5000M')).toEqual([
      { op: 'D', anchor: [5000, 17_000], mate: [5000, 5000] },
    ])
  })

  test('leave the difference whatever the two sizes, either way round and between two runs', () => {
    // no share of the longer is small enough to be painted
    expect(painted('5000M5000D500I5000M')).toEqual([
      { op: 'D', anchor: [5000, 9500], mate: [5000, 5000] },
    ])
    expect(painted('5000M500D5000I5000M')).toEqual([
      { op: 'I', anchor: [5500, 5500], mate: [5500, 10_000] },
    ])
    const turned = (cg: string) =>
      draw([record(cg, { strand: -1 })], { graphNodes: true }).painted
    expect(turned('5000M500D5000I5000M')).toEqual([
      { op: 'I', anchor: [5000, 5000], mate: [5500, 10_000] },
    ])
    expect(painted('5000M2000D14000I5000M')).toEqual([
      { op: 'I', anchor: [7000, 7000], mate: [7000, 19_000] },
    ])
  })

  test('leave it on rows that join each other too', () => {
    const link = record('5000M3000D1000I5000M', {
      on: 'peach',
      onRef: 'Pp1',
      mate: 'cacao',
      mateRef: 'Tc1',
    })
    const { painted: shown } = draw([record('20000M')], {
      graphNodes: true,
      lanes: ['grape', 'peach', 'cacao'],
      links: [link],
    })
    expect(shown).toEqual([
      { op: 'D', anchor: [5000, 7000], mate: [5000, 5000] },
    ])
  })

  test('do not keep a skip from being painted across a lane with no base on screen', () => {
    const shown = (region: Interval) =>
      draw([record('3000M14000D5000I10000M')], {
        graphNodes: true,
        windows: [{ start: 0, end: SPAN }],
        region,
        placed: false,
      }).painted
    expect(shown({ start: 4000, end: 8000 })).toEqual([
      { op: 'D', anchor: [3000, 12_000], mate: [3000, 3000] },
    ])
    // the skip covers this screen too, and its uncolored end is what is on it
    expect(shown({ start: 11_000, end: 16_000 })).toEqual([
      { op: 'D', anchor: [3000, 12_000], mate: [3000, 3000] },
    ])
  })

  test('are an addition beside the skip in an alignment’s own words', () => {
    expect(painted('5000M2000D2000I5000M', { graphNodes: false })).toEqual([
      { op: 'D', anchor: [5000, 7000], mate: [5000, 5000] },
      { op: 'I', anchor: [7000, 7000], mate: [5000, 7000] },
    ])
  })

  test('are judged with the whole skip, where a gap in an assembly is in what is not painted', () => {
    const gap = {
      assemblyName: 'peach',
      refName: 'Pp1',
      start: 5500,
      end: 5600,
      n: 100,
      anchor: { refName: 'chr1', start: 6000, end: 6000 },
    }
    expect(painted('5000M3000D1000I5000M', { gaps: [gap] })).toEqual([])
  })
})

describe('a gap in a lane’s assembly near a change', () => {
  // 100 N that are `before` bases of grape ahead of the change
  const painted = (
    change: string,
    before: number,
    more: Parameters<typeof draw>[1] = {},
  ) =>
    draw([record(`5000M${change}5000M`)], {
      graphNodes: true,
      gaps: [
        {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 1000,
          end: 1100,
          n: 100,
          anchor: {
            refName: 'chr1',
            start: 5000 - before,
            end: 5000 - before,
          },
        },
      ],
      ...more,
    }).painted

  test('can hold what a graph’s lane skips as near by as the gap is long, whatever else of the contig is between', () => {
    expect(painted('3000D', 2)).toEqual([])
    expect(painted('3000D', 100)).toEqual([])
    expect(painted('3000D', 101)).toHaveLength(1)
    expect(painted('3000D1000I', 2)).toEqual([])
    expect(painted('3000I', 2)).toEqual([])
    // past the change, whose far side is at 8000
    expect(painted('3000D', -3100)).toEqual([])
    expect(painted('3000D', -3101)).toHaveLength(1)
  })

  test('is no matter to an alignment’s own words, where the contig has the gap elsewhere', () => {
    expect(painted('3000D', 2, { graphNodes: false })).toHaveLength(1)
  })

  test('is another lane’s own', () => {
    const [gap] = [
      {
        assemblyName: 'cacao',
        refName: 'Tc1',
        start: 1000,
        end: 1100,
        n: 100,
        anchor: { refName: 'chr1', start: 5000, end: 5000 },
      },
    ]
    expect(painted('3000D', 2, { gaps: [gap] })).toHaveLength(1)
  })
})

describe('runs of one alignment read through two windows', () => {
  const three = record('5000M11000D4000M11000D5000M')

  test('that overlap paint what the alignment states and nothing over its matched bases', () => {
    // the middle run is whole in both, so one of its two copies is dropped
    const { painted } = draw([three], {
      windows: [
        { start: 0, end: 22_000 },
        { start: 2000, end: SPAN },
      ],
    })
    expect(painted).toEqual([
      { op: 'D', anchor: [5000, 16_000], mate: [5000, 5000] },
      { op: 'D', anchor: [20_000, 31_000], mate: [9000, 9000] },
    ])
  })

  test('with a run missing between two others paint no skip over it', () => {
    const { features, ops, gapsBeside } = fetched([three])
    const [first, , last] = features
    const stated = draw([], {
      given: { features: [last!, first!], ops, gapsBeside },
    }).painted
    expect(stated).toEqual([
      { op: 'D', anchor: [20_000, 31_000], mate: [9000, 9000] },
      { op: 'D', anchor: [5000, 16_000], mate: [5000, 5000] },
    ])
  })

  test('two records without a recordId are two alignments, whatever lies between', () => {
    const bare = (id: string, at: number) =>
      new SyntenyFeature({
        uniqueId: id,
        refName: 'chr1',
        start: at,
        end: at + 5000,
        strand: 1,
        assemblyName: 'grape',
        alignmentOps: Uint32Array.of((5000 << 4) | CIGAR_M),
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: at === 0 ? 0 : 5000,
          end: at === 0 ? 5000 : 10_000,
        },
      })
    const given = multiWayFeaturesOf(
      liftAlignmentOps([bare('a', 0), bare('b', 17_000)]),
    )
    expect(given.features.map(f => f.get('recordId'))).toEqual([
      undefined,
      undefined,
    ])
    const { ribbons, painted } = draw([], { given })
    expect(ribbons).toHaveLength(2)
    expect(painted).toEqual([])
  })

  test('a gap between two runs that is spliced is an N, and one part deleted a D', () => {
    const op = (cg: string) => draw([record(cg)]).geometry.indels.map(i => i.op)
    expect(op('5000M11000N5000M')).toEqual(['N'])
    expect(op('5000M11000N20D5000M')).toEqual(['D'])
  })

  test('two records with the same gap at the same bases of two chromosomes each paint it', () => {
    const cg = '4000M11000D4000M'
    const { geometry } = draw(
      [record(cg), record(cg, { id: 'r2', onRef: 'chr2' })],
      {
        displayed: [
          { start: 0, end: 20_000 },
          { refName: 'chr2', start: 0, end: 20_000 },
        ],
      },
    )
    expect(
      geometry.indels.map(({ op, anchor }) => [op, anchor.refName]),
    ).toEqual([
      ['D', 'chr1'],
      ['D', 'chr2'],
    ])
  })

  test('that touch give an insertion on the base they meet at to the second, at either size', () => {
    for (const [cg, bp] of [
      ['10000M5000D3000I7000D10000M', 3000],
      ['10000M5000D12000I7000D10000M', 12_000],
      ['15000M3000I10000M', 3000],
      ['15000M12000I10000M', 12_000],
    ] as const) {
      for (const strand of [1, -1]) {
        const { geometry } = draw([record(cg, { strand })], {
          windows: [
            { start: 0, end: 15_000 },
            { start: 15_000, end: SPAN },
          ],
        })
        const added = geometry.indels.filter(({ op }) => op === 'I')
        expect(
          added.map(({ anchor, mate }) => [
            anchor.start,
            mate.end - mate.start,
          ]),
        ).toEqual([[15_000, bp]])
      }
    }
    // one that a record ends with is its own window's
    expect(
      draw([record('15000M3000I')], { windows: [{ start: 0, end: 15_000 }] })
        .painted,
    ).toEqual([{ op: 'I', anchor: [15_000, 15_000], mate: [15_000, 18_000] }])
  })
})

describe('the shapes on other rows', () => {
  const CG = '10000M2791D5000M3000I10000M'

  test('a lane above the anchor has its own side on top', () => {
    const { indels, ribbons } = draw([record(CG)], {
      lanes: ['peach', 'grape'],
    })
    expect(indels).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 200], foot: [200, 256] },
      { kind: KIND_CIGAR_I, top: [300, 360], foot: [356, 356] },
    ])
    expect(ribbons[0]).toEqual({
      kind: KIND_BASE,
      top: [0, 200],
      foot: [0, 200],
    })
    expect(
      draw([record('10000M12000D10000M')], {
        lanes: ['peach', 'grape'],
        openings: [{ at: 10_000, bp: 12_000 }],
      }).indels,
    ).toEqual([{ kind: KIND_CIGAR_D, top: [200, 440], foot: [200, 440] }])
  })

  test('a flipped lane mirrors its side, the hole’s two edges too', () => {
    expect(draw([record(CG)], { frame: { flipped: true } }).indels).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 256], foot: [600, 600] },
      { kind: KIND_CIGAR_I, top: [356, 356], foot: [500, 440] },
    ])
    expect(
      draw([record('10000M12000D10000M')], {
        frame: { flipped: true },
        openings: [{ at: 10_000, bp: 12_000 }],
      }).indels,
    ).toEqual([{ kind: KIND_CIGAR_D, top: [200, 440], foot: [600, 360] }])
  })

  test('the gutter between two mate lanes paints the pair’s own record, against the lane above', () => {
    const link = (cg: string) =>
      record(cg, {
        id: 'link',
        on: 'peach',
        onRef: 'Pp1',
        mate: 'cacao',
        mateRef: 'Tc1',
      })
    const { shapes, geometry } = draw([record('32000M')], {
      lanes: ['grape', 'peach', 'cacao'],
      links: [link(CG)],
    })
    expect(shapes('indels:0')).toEqual([])
    expect(shapes('indels:1')).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 256], foot: [200, 200] },
      { kind: KIND_CIGAR_I, top: [356, 356], foot: [300, 360] },
    ])
    expect(geometry.indels[0]).toEqual({
      op: 'D',
      lane: 'cacao',
      mate: {
        assemblyName: 'cacao',
        refName: 'Tc1',
        start: 10_000,
        end: 10_000,
      },
      anchor: {
        assemblyName: 'peach',
        refName: 'Pp1',
        start: 10_000,
        end: 12_791,
      },
    })
    expect(
      draw([record('32000M')], {
        lanes: ['grape', 'peach', 'cacao'],
        links: [link('10000M12000D10000M')],
      }).shapes('indels:1'),
    ).toEqual([{ kind: KIND_CIGAR_D, top: [200, 440], foot: [200, 200] }])
  })

  test('a lane’s rows.spans cuts an insertion with the ribbons', () => {
    const { indels } = draw([record(CG)], {
      frame: { span: { start: 10_000, end: 16_000 } },
    })
    expect(indels).toEqual([
      { kind: KIND_CIGAR_D, top: [200, 256], foot: [200, 200] },
      { kind: KIND_CIGAR_I, top: [356, 356], foot: [300, 320] },
    ])
  })

  test('of two lanes spanning adjoining stretches, the second paints an op on the base they share', () => {
    const over = (start: number, end: number) =>
      draw([record('10000M2791D10000M')], { frame: { span: { start, end } } })
        .indels.length
    expect([over(0, 10_000), over(10_000, 20_000)]).toEqual([0, 1])
  })

  test('an anchor’s rows.spans leaves a cut-out deletion the part of the lane’s hole under it', () => {
    expect(
      draw([record('10000M12000D10000M')], {
        openings: [{ at: 10_000, bp: 12_000 }],
        anchorSpan: { start: 16_000, end: SPAN },
      }).indels,
    ).toEqual([{ kind: KIND_CIGAR_D, top: [320, 440], foot: [320, 440] }])
  })
})

describe('a pointer over a shape', () => {
  // a 60 px gutter's worth of the picker, over what the geometry drew
  function hitAt(
    { geometry }: ReturnType<typeof draw>,
    x: number,
    down: number,
  ) {
    const layer = geometry.layers[0]!
    const hit = createSyntenyPicker(polygonPickCtx)(
      new Map(
        [...geometry.cells].flatMap(([key, cell]) =>
          cell.kind === 'ribbons'
            ? [[sharedBackendKey(key), cell.data] as const]
            : [],
        ),
      ),
      ribbonPickState({
        canvasWidth: WIDTH,
        canvasHeight: 240,
        viewMap: { scale: 1, offset: 0 },
        scrollTopPx: 0,
        hoveredFeatureId: 0,
        clickedFeatureId: 0,
        laneMaps: new Map(),
        groundColor: '#fff',
        layers: new Map(
          geometry.layers.map(l => [sharedBackendKey(l.key), l] as const),
        ),
        laneTracks: NO_LANE_TRACKS,
      }),
      WIDTH,
      x,
      layer.yTop + down * layer.height,
    )
    const key = [...geometry.cells.keys()].find(
      k => sharedBackendKey(k) === hit?.key,
    )
    return key && hit
      ? [key, geometry.pairs.get(key)![hit.instanceIndex]!.record.id()]
      : undefined
  }

  test('alone gives the shape’s record', () => {
    // half way down, the deletion spans 200 to 228
    expect(hitAt(draw([record('10000M2791D10000M')]), 210, 0.5)).toEqual([
      'indels:0',
      'r1',
    ])
  })

  test('under a ribbon that crosses it gives the ribbon’s', () => {
    const both = draw([
      record('10000M2791D10000M'),
      record('2791M', { id: 'r2', at: 10_000, mateAt: 30_000 }),
    ])
    // a twentieth down, the shape spans 200 to 253 and r2's ribbon 220 to 276
    expect(hitAt(both, 210, 0.05)).toEqual(['indels:0', 'r1'])
    expect(hitAt(both, 240, 0.05)).toEqual(['ribbons:0', 'r2'])
  })
})

test('the sorted gaps answer as a scan of every gap does, nested ones and either way round', () => {
  const gaps = Array.from({ length: 60 }, (_, i) => {
    const start = (i * 7919) % 1000
    return {
      assemblyName: i % 3 ? 'peach' : 'cacao',
      refName: i % 4 ? 'Pp1' : 'alias',
      start,
      end: start + ((i * 31) % 90),
      n: 10,
      anchor: { refName: 'chr1', start: 0, end: 0 },
    }
  })
  const canon = (refName: string) => (refName === 'alias' ? 'Pp1' : refName)
  const meets = assemblyGapTest(gaps)({ assemblyName: '{peach}Pp1', canon })
  let met = 0
  for (let a = 0; a < 1100; a += 7) {
    for (const length of [0, 1, 40]) {
      const scan = gaps.some(
        g => g.assemblyName === 'peach' && g.start <= a + length && g.end >= a,
      )
      met += Number(scan)
      expect(meets('Pp1', a, a + length)).toBe(scan)
      expect(meets('alias', a + length, a)).toBe(scan)
    }
  }
  expect(met).toBeGreaterThan(10)
  expect(meets('Pp2', 0, 1100)).toBe(false)
})
