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

import type { AssemblyGap } from './laneGaps.ts'
import type { LaneOpening, RowFrame } from './layoutMultiWay.ts'
import type { Feature } from '@jbrowse/core/util'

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
    placed = true,
  }: {
    openings?: LaneOpening[]
    gaps?: AssemblyGap[]
    indels?: 'full' | 'matches' | 'off'
    windows?: Interval[]
    region?: Interval
    lanes?: string[]
    frame?: Partial<RowFrame>
    anchorSpan?: Interval
    /** whether the lanes have a base on screen */
    placed?: boolean
    /** peach's own records against cacao, the lane pair's */
    links?: Feature[]
  } = {},
) {
  const { features, ops: anchorOps } = fetched(records, windows)
  const pair = fetched(links)
  const { start: min, end: max } = region
  const geometry = buildRibbonGeometry({
    stack: laneStackOn(
      {
        layout: {
          displayedRegions: [
            { assemblyName: 'grape', refName: 'chr1', ...region },
          ],
          bpPerPx: (max - min) / WIDTH,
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
              { links: pair.features, ops: pair.ops },
            ],
          ])
        : undefined,
    ribbonColor: 'grey',
    ribbonColorField: 'strand',
    drawCurves: false,
    rowsVsAnchor: links.length === 0,
    indels,
    assemblyGaps: gaps,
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
