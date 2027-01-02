import { colorKeyTables } from '@jbrowse/core/ui/rampKey'
import {
  abgrAlpha,
  abgrToHex,
  cssColorToHex,
  cssColorToNormalizedRgba,
} from '@jbrowse/core/util/colorBits'
import {
  bandGroundColor,
  blendOverGround,
  isInstanceInvisible,
  unpack,
} from '@jbrowse/synteny-core'

import { ribbonThinFade } from '../../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/syntenyRibbonPath.ts'
import {
  KIND_CIGAR_D,
  KIND_CIGAR_I,
  KIND_CIGAR_X,
} from '../../../../plugins/linear-comparative-view/src/LinearSyntenyRPC/syntenyKinds.ts'
import { glyphsKey } from '../../../../plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/multiwayGeometry.ts'
import {
  MULTIWAY_FADE_THIN,
  PX_ORIGIN,
} from '../../../../plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/multiwayRenderTypes.ts'
import { createTablesEngine } from '../index.ts'
import {
  ALIASED_COPIES,
  ALL_VS_ALL_LANES,
  ALL_VS_ALL_MISMATCHES,
  ALL_VS_ALL_PAST_DELETION,
  ALL_VS_ALL_UNALIGNED,
  ALL_VS_ALL_ZOOMED,
  COPIES_IN_THE_MARGIN,
  GENE_BLOCK_LANES,
  STAR_LANES,
  SYRI_LANES,
  TWO_CONTIGS_DISPLAYED,
} from './comparative.fixture.ts'
import { standUpMultiway } from './comparative/testEnv.ts'
import { parityCases } from './testUtils.ts'

import type { MultiWayTables, MultiWayTablesArgs } from '../index.ts'
import type { MultiwayFixture } from './comparative.fixture.ts'
import type { ParityAdapter } from './testUtils.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

type MultiwayCase = Pick<MultiWayTablesArgs, 'display' | 'pins' | 'hidden'>
type MultiwayModel = Awaited<ReturnType<typeof standUpMultiway>>

const INDELS = new Set<number>([KIND_CIGAR_I, KIND_CIGAR_D])

const KIND_WORDS = new Map([
  [KIND_CIGAR_X, 'mismatch'],
  [KIND_CIGAR_I, 'insertion'],
  [KIND_CIGAR_D, 'deletion'],
])

const MULTIWAY_DECISIONS = [
  'lanes',
  'segments',
  'laneInk',
  'blocks',
  'ribbons',
  'alignments',
  'columns',
  'key',
  'height',
  'tickInterval',
  'rowsVsAnchor',
] as const

type MultiwayDecision = (typeof MULTIWAY_DECISIONS)[number]

const engine = createTablesEngine()

/**
 * A view position, which the export's matches within a px: the view places
 * the anchor at whole px, as its own `bpToPx` does, and every lane frame
 * pivots on that, where the export keeps the fraction (`wholePx: false`) a
 * table of positions wants. That is precision, not a decision.
 */
function nearPx(x: number) {
  return matching(
    `${x} ± 1 px`,
    other => typeof other === 'number' && Math.abs(other - x) <= 1,
  )
}

/**
 * A thin ribbon's faded alpha, which reads its sub-px width and so moves
 * with the view's whole-px anchor: any alpha up to its unfaded one. A ribbon
 * a px or more wide fades by nothing and compares exactly.
 */
function fadedUpTo(alpha: number) {
  return matching(
    `a faded alpha up to ${alpha}`,
    other => typeof other === 'number' && other > 0 && other <= alpha + 1e-4,
  )
}

const anyFlag = matching('either flag', other => typeof other === 'boolean')

function matching(name: string, test: (other: unknown) => boolean) {
  return {
    $$typeof: Symbol.for('jest.asymmetricMatcher'),
    asymmetricMatch: test,
    toAsymmetricMatcher: () => name,
  }
}

const rounded = (value: number) => Math.round(value * 1e4) / 1e4

const roundedPx = (value: number) => Math.round(value * 1e3) / 1e3

/**
 * A lane's line across the view: the stack draws it a screen either side so
 * a pan finds it drawn, a viewport policy a static export has no use for. A
 * lane with no contig picked draws a bare rule, no stretch of sequence, so
 * only the anchor's and a framed lane's line compare.
 */
function onView(a: number, b: number, width: number) {
  const left = Math.max(Math.min(a, b), 0)
  const right = Math.min(Math.max(a, b), width)
  return left < right ? [[roundedPx(left), roundedPx(right)]] : []
}

/** a packed glyph color as it shows on the band's ground */
function onBand(packed: number) {
  return cssColorToHex(
    blendOverGround(
      abgrToHex(packed),
      abgrAlpha(packed) / 255,
      bandGroundColor(),
    ),
  )
}

interface InkMark {
  x: number[]
  y: number
  height: number
  color: string
}

const byInkMark = (a: InkMark, b: InkMark) =>
  (a.x[0] ?? 0) - (b.x[0] ?? 0) || a.color.localeCompare(b.color)

const columnName = (name: string) => (name === 'mappingQual' ? 'mapq' : name)

const RECORD_COLUMNS = new Set([
  'id',
  'group',
  'name',
  'assembly',
  'chrom',
  'start',
  'end',
  'strand',
  'mateAssembly',
  'mateChrom',
  'mateStart',
  'mateEnd',
])

const byBlock = (
  a: { lane: number; group: string; start: number },
  b: { lane: number; group: string; start: number },
) => a.lane - b.lane || a.group.localeCompare(b.group) || a.start - b.start

function rowsOf<T extends Record<string, unknown[]>>(table: T) {
  const n = Object.values(table)[0]?.length ?? 0
  return Array.from({ length: n }, (_, i) =>
    Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v[i]])),
  )
}

/**
 * The multi-way display under a linear genome view beside
 * `engine.multiway` over one fixture: the lanes it stacks with the contig,
 * zoom, orientation and band each picked, each lane's line, the blocks each
 * group places on each lane, every ribbon's corners, color and faded alpha
 * in paint order, the records the ribbons draw and the measurements they
 * carry, the key, the stack's height, the tick interval and whether each
 * gutter reads against the anchor.
 */
function multiwayParity(
  fixture: MultiwayFixture,
  { lanesGiven = true } = {},
): ParityAdapter<
  MultiwayCase,
  MultiwayModel,
  MultiWayTables,
  MultiwayDecision
> {
  const { width } = fixture.anchor
  return {
    decisionNames: MULTIWAY_DECISIONS,
    buildModel: async ({ display = {}, pins, hidden }) => {
      const model = await standUpMultiway({
        adapterConfig: fixture.adapterConfig,
        assemblies: fixture.assemblies,
        anchor: fixture.anchor,
        // the on-screen key takes a band over the anchor lane, which the
        // export, keying in a gutter of its own, lays no lane under
        // no table holds the off-screen marks, so the export keys none
        settings: {
          ...display,
          legend: { show: false },
          offscreen: { show: false },
        },
        pins,
        hidden,
      })
      return { model, dispose: model.dispose }
    },
    buildExport: args =>
      engine.multiway({
        adapterConfig: fixture.adapterConfig,
        anchor: fixture.anchor,
        ...(lanesGiven ? { assemblies: fixture.assemblies } : {}),
        ...args,
      }),
    modelDecisions: ({ display }) => {
      const stack = display.laneStack
      const anchorChroms = [
        ...new Set(fixture.anchor.regions.map(r => r.refName)),
      ].join(',')
      const geometry = display.ribbonGeometry
      const ribbons = geometry.layers.flatMap(layer => {
        const cell = geometry.cells.get(layer.key)
        if (cell?.kind !== 'ribbons') {
          return []
        }
        const [row, toRow] = layer.rows
        const d = cell.data
        return Array.from({ length: d.instanceCount }, (_, i) => i).flatMap(
          i => {
            const packed = d.colors[i] ?? 0
            const corners = {
              sx1: d.bp1[i] ?? 0,
              sx2: d.bp2[i] ?? 0,
              sx3: d.bp3[i] ?? 0,
              sx4: d.bp4[i] ?? 0,
            }
            const kind = d.kinds[i] ?? 0
            const { thin } = ribbonThinFade(
              corners,
              layer.height,
              layer.curves,
              kind,
              MULTIWAY_FADE_THIN,
            )
            // an indel draws opaque, blended with the band's ground
            const ink = unpack(packed)
            const { color, alpha } = INDELS.has(kind)
              ? {
                  color: cssColorToHex(
                    blendOverGround(ink.color, ink.alpha, bandGroundColor()),
                  ),
                  alpha: 1,
                }
              : ink
            const target = geometry.targets[d.instanceFeatureIdx[i] ?? 0]
            return isInstanceInvisible(packed, 1)
              ? []
              : [
                  {
                    alignment: target?.feature.id(),
                    gutter:
                      display.rowsVsAnchor && !stack.lanes[toRow]?.isAnchor
                        ? toRow - 1
                        : row,
                    upperLane: row,
                    lowerLane: toRow,
                    kind: KIND_WORDS.get(kind) ?? 'match',
                    corners: [
                      corners.sx1,
                      corners.sx2,
                      corners.sx4,
                      corners.sx3,
                    ].map(nearPx),
                    y: [layer.yTop, layer.yTop + layer.height],
                    color,
                    alpha: thin ? fadedUpTo(alpha) : rounded(alpha),
                    thin: thin ? anyFlag : false,
                  },
                ]
          },
        )
      })
      return {
        lanes: stack.lanes.map(l => ({
          assembly: l.assemblyName,
          label: l.label,
          anchor: l.isAnchor,
          chrom: l.isAnchor ? anchorChroms : (l.frame?.refName ?? null),
          flipped: l.frame?.flipped ?? false,
          bpPerPx: rounded(l.bpPerPx),
          alsoOn: l.frame?.alsoOn.join(',') ?? '',
          color: display.laneColor(l.assemblyName) ?? null,
          yTop: l.glyphTop,
          yBottom: l.glyphTop + stack.glyphHeight,
        })),
        segments: stack.lanes.map(l =>
          l.isAnchor || l.frame
            ? l.baseline.flatMap(([a, b]) =>
                onView(a, b, width).map(s => s.map(nearPx)),
              )
            : [],
        ),
        laneInk: stack.lanes.map((l, row) => {
          const cell = display.laneCells.cells.get(glyphsKey(row))
          const d = cell?.kind === 'glyphs' ? cell.data : undefined
          const at = (positions: Uint32Array, i: number) =>
            onView(
              (positions[i * 2] ?? 0) - PX_ORIGIN,
              (positions[i * 2 + 1] ?? 0) - PX_ORIGIN,
              width,
            )
          return d && (l.isAnchor || l.frame)
            ? [
                ...Array.from(d.rectColors, (color, i) =>
                  at(d.rectPositions, i).map(x => ({
                    x,
                    y: d.rectYs[i] ?? 0,
                    height: d.rectHeights[i] ?? 0,
                    color: onBand(color),
                  })),
                ).flat(),
                ...Array.from(d.lineColors, (color, i) =>
                  at(d.linePositions, i).map(x => ({
                    x,
                    y: d.lineYs[i] ?? 0,
                    height: 0,
                    color: onBand(color),
                  })),
                ).flat(),
              ]
                .sort(byInkMark)
                .map(m => ({ ...m, x: m.x.map(nearPx), y: roundedPx(m.y) }))
            : []
        }),
        blocks: stack.lanes
          .flatMap((lane, i) =>
            [...lane.placements].flatMap(
              ([group, { spans, intervals, orientations }]) =>
                intervals.map((interval, j) => ({
                  lane: i,
                  group,
                  name: interval.name ?? null,
                  chrom: interval.refName,
                  start: interval.start,
                  end: interval.end,
                  strand: orientations[j],
                  x: (spans[j] ?? [0, 0]).map(nearPx),
                })),
            ),
          )
          .sort(byBlock),
        ribbons,
        alignments: geometry.targets.map(t => ({
          id: t.feature.id(),
          group: t.groupKey ?? t.linkId ?? '',
        })),
        columns: Object.keys(display.ribbonAttributeRanges)
          .map(columnName)
          .sort(),
        key: (() => {
          const { legend, legendTitle, ramps } = colorKeyTables(
            // the tables hold no line for the anchor beside the lanes, nor its key
            display.colorScales
              .filter(s => s.id !== 'anchor-line')
              .map(scale =>
                scale.kind === 'categorical'
                  ? {
                      ...scale,
                      entries: scale.entries.map(entry => ({
                        ...entry,
                        color:
                          entry.color === undefined
                            ? undefined
                            : blendOverGround(
                                entry.color,
                                cssColorToNormalizedRgba(entry.color)[3],
                                bandGroundColor(),
                              ),
                      })),
                    }
                  : scale,
              ),
          )
          return {
            title: legendTitle,
            chips: legend.label.map((label, i) => ({
              label,
              color: legend.color[i],
            })),
            ramps,
          }
        })(),
        height: display.stackGeometry.contentHeight,
        tickInterval: display.tickIntervalBp,
        rowsVsAnchor: display.rowsVsAnchor,
      }
    },
    exportDecisions: t => {
      const lanes = rowsOf(t.lanes)
      const segments = lanes.map((_, i) =>
        t.segments.lane.flatMap((lane, k) =>
          lane === i
            ? onView(t.segments.x1[k] ?? 0, t.segments.x2[k] ?? 0, width)
            : [],
        ),
      )
      const r = t.ribbons
      const bar = t.glyph.sequenceBarPx
      const middle = (lane: number) =>
        ((t.lanes.yTop[lane] ?? 0) + (t.lanes.yBottom[lane] ?? 0)) / 2
      const laneInk = lanes.map((_, i) =>
        t.segments.lane
          .flatMap((lane, k) =>
            lane === i
              ? onView(t.segments.x1[k] ?? 0, t.segments.x2[k] ?? 0, width).map(
                  x => ({
                    x,
                    y: t.segments.bar[k] ? middle(i) - bar / 2 : middle(i),
                    height: t.segments.bar[k] ? bar : 0,
                    color: t.segments.color[k] ?? '',
                  }),
                )
              : [],
          )
          .sort(byInkMark)
          .map(m => ({ ...m, y: roundedPx(m.y) })),
      )
      return {
        lanes: lanes.map(l => ({
          assembly: l.assembly,
          label: l.label,
          anchor: l.anchor,
          chrom: l.chrom,
          flipped: l.flipped,
          bpPerPx:
            typeof l.bpPerPx === 'number' ? rounded(l.bpPerPx) : l.bpPerPx,
          alsoOn: l.alsoOn,
          color: l.color,
          yTop: l.yTop,
          yBottom: l.yBottom,
        })),
        segments,
        laneInk,
        blocks: t.blocks.lane
          .map((lane, i) => ({
            lane,
            group: t.blocks.group[i] ?? '',
            name: t.blocks.name[i] ?? null,
            chrom: t.blocks.chrom[i],
            start: t.blocks.start[i] ?? 0,
            end: t.blocks.end[i],
            strand: t.blocks.strand[i],
            x: [t.blocks.x1[i] ?? 0, t.blocks.x2[i] ?? 0],
          }))
          .sort(byBlock),
        ribbons: r.alignment.map((alignment, i) => ({
          alignment: t.alignments.id[alignment],
          gutter: r.gutter[i],
          upperLane: r.upperLane[i],
          lowerLane: r.lowerLane[i],
          kind: r.kind[i],
          corners: [
            r.upperX1[i] ?? 0,
            r.upperX2[i] ?? 0,
            r.lowerX1[i] ?? 0,
            r.lowerX2[i] ?? 0,
          ],
          y: [r.yTop[i], r.yBottom[i]],
          color: r.color[i],
          alpha: rounded(r.alpha[i] ?? 0),
          thin: r.thin[i],
        })),
        alignments: t.alignments.id.map((id, i) => ({
          id,
          group: t.alignments.group[i],
        })),
        columns: Object.keys(t.alignments)
          .filter(name => !RECORD_COLUMNS.has(name))
          .sort(),
        key: {
          title: t.legendTitle,
          chips: t.legend.label.map((label, i) => ({
            label,
            color: cssColorToHex(
              blendOverGround(
                t.legend.color[i] ?? '',
                t.legendAlpha,
                bandGroundColor(),
              ),
            ),
          })),
          ramps: t.ramps,
        },
        height: t.height,
        tickInterval: t.tickInterval,
        rowsVsAnchor: t.rowsVsAnchor,
      }
    },
  }
}

describe('volvox, an insertion and a deletion, all against all', () => {
  parityCases(multiwayParity(ALL_VS_ALL_LANES), [
    {
      name: 'defaults',
      config: {},
    },
    {
      name: 'strand, bump curves',
      config: {
        display: {
          ribbons: {
            encoding: { color: { field: 'strand' } },
            mark: { interpolate: 'bump' },
          },
        },
      },
    },
    {
      name: 'identity',
      config: {
        display: { ribbons: { encoding: { color: { field: 'identity' } } } },
      },
    },
    {
      name: 'a constant at an opacity',
      config: {
        display: {
          ribbons: { encoding: { color: { value: '#008000' }, opacity: 0.6 } },
        },
      },
    },
    {
      name: 'a constant too faint to paint',
      config: {
        display: {
          ribbons: {
            encoding: { color: { value: '#008000' }, opacity: 0.008 },
          },
        },
      },
    },
    {
      name: 'filter by identity',
      config: {
        display: { ribbons: { filter: [{ field: 'identity', gte: 0.95 }] } },
      },
    },
    {
      name: 'rows.sort',
      config: { display: { rows: { sort: ['volvox_del'] } } },
    },
    {
      name: 'rows.tree',
      config: {
        display: { rows: { tree: '((volvox,volvox_del),volvox_ins);' } },
      },
    },
    {
      name: 'rows.kept',
      config: { display: { rows: { kept: ['volvox_del'] } } },
    },
    {
      name: 'a hidden lane',
      config: { hidden: ['volvox_ins'] },
    },
    {
      name: 'a tall stack',
      config: { display: { height: 900 } },
    },
    {
      name: 'no gene names, lane names over the lanes',
      config: {
        display: {
          labels: { name: { show: false }, lanes: { placement: 'overlay' } },
        },
      },
    },
  ])
})

const INDELS_PAINTED = {
  name: 'indels painted',
  config: {
    display: {
      ribbons: {
        encoding: { color: { field: 'strand' } },
        indels: { encoding: { opacity: 1 } },
      },
    },
  },
}

describe('4 kb around the insertion', () => {
  test('the export paints indels only where it is asked to', async () => {
    const kinds = async (display = {}) => {
      const { adapterConfig, anchor, assemblies } = ALL_VS_ALL_ZOOMED
      const t = await engine.multiway({
        adapterConfig,
        anchor,
        assemblies,
        display,
      })
      return [...new Set(t.ribbons.kind)]
    }
    expect(await kinds()).toEqual(['match'])
    expect(await kinds(INDELS_PAINTED.config.display)).toEqual([
      'insertion',
      'deletion',
      'match',
    ])
  })
  parityCases(multiwayParity(ALL_VS_ALL_ZOOMED), [
    { name: 'defaults', config: {} },
    {
      name: 'strand',
      config: {
        display: { ribbons: { encoding: { color: { field: 'strand' } } } },
      },
    },
    {
      name: 'opacity by identity',
      config: {
        display: { ribbons: { encoding: { opacity: { field: 'identity' } } } },
      },
    },
    INDELS_PAINTED,
  ])
})

describe('4 kb just past the deletion', () => {
  parityCases(multiwayParity(ALL_VS_ALL_PAST_DELETION), [
    { name: 'defaults', config: {} },
    INDELS_PAINTED,
  ])
})

/**
 * Without the lanes' genomes the export knows no contig's length, so it runs
 * each mate lane's line to the edge of the view, where the view stops it at
 * the end of the lane's contig: volvox_del's 45 kb ctgA here.
 */
describe('volvox, the export given no lane genomes', () => {
  parityCases(multiwayParity(ALL_VS_ALL_LANES, { lanesGiven: false }), [
    {
      name: 'defaults',
      config: {},
    },
  ])
})

describe('4 kb around the insertion, its CIGAR stating two mismatches', () => {
  // 5 bp/px: the 10 bp run is two px wide, the 3 bp run under one
  test('the export draws the mismatch a pixel wide as a mismatch tile', async () => {
    const t = await engine.multiway({
      adapterConfig: ALL_VS_ALL_MISMATCHES.adapterConfig,
      anchor: ALL_VS_ALL_MISMATCHES.anchor,
      assemblies: ALL_VS_ALL_MISMATCHES.assemblies,
    })
    expect(t.ribbons.kind.filter(kind => kind === 'mismatch')).toHaveLength(1)
    expect(t.legend.label).toContain('Differs from lane above, same length')
  })
  parityCases(multiwayParity(ALL_VS_ALL_MISMATCHES), [
    { name: 'defaults', config: {} },
    {
      name: 'strand',
      config: {
        display: { ribbons: { encoding: { color: { field: 'strand' } } } },
      },
    },
    {
      name: 'identity',
      config: {
        display: { ribbons: { encoding: { color: { field: 'identity' } } } },
      },
    },
  ])
})

describe('two pairwise files against volvox', () => {
  parityCases(multiwayParity(STAR_LANES), [
    { name: 'defaults', config: {} },
    {
      name: 'strand',
      config: {
        display: { ribbons: { encoding: { color: { field: 'strand' } } } },
      },
    },
    {
      name: 'a lane per copy, one copy kept',
      config: {
        display: { rows: { field: 'refName', kept: ['{volvox_ins}ctgA'] } },
      },
    },
  ])
})

const SYRI_COLORS = {
  ribbons: {
    encoding: {
      color: {
        field: 'syri',
        scale: { domain: ['SYN', 'INV', 'TRANS', 'INVTR', 'DUP', 'INVDP'] },
      },
    },
  },
}

const SYRI_ORDER = { sort: ['Ler', 'Cvi', 'Eri', 'Kyo', 'Sha'] }

describe("SyRI's calls for five accessions under Col-0", () => {
  parityCases(multiwayParity(SYRI_LANES), [
    {
      name: 'colored by call, lanes in order',
      config: { display: { ...SYRI_COLORS, rows: SYRI_ORDER } },
    },
    {
      name: 'a lane pinned to another contig',
      config: {
        display: { ...SYRI_COLORS, rows: SYRI_ORDER },
        pins: [{ lane: 'Cvi', refName: 'Chr2' }],
      },
    },
    {
      name: 'a categorical scheme',
      config: {
        display: {
          ribbons: {
            encoding: {
              color: {
                field: 'syri',
                scale: {
                  domain: ['SYN', 'INV', 'TRANS', 'INVTR', 'DUP', 'INVDP'],
                  scheme: 'viridis',
                },
              },
            },
          },
          rows: SYRI_ORDER,
        },
      },
    },
    {
      name: 'names, a title, descending',
      config: {
        display: {
          ribbons: {
            encoding: {
              color: {
                field: 'syri',
                scale: {
                  domain: ['SYN', 'INV'],
                  names: ['Syntenic', 'Inverted'],
                },
                legend: { title: 'Call', descending: true },
              },
            },
          },
          rows: SYRI_ORDER,
        },
      },
    },
    {
      name: 'filter to inversions',
      config: {
        display: {
          ribbons: {
            ...SYRI_COLORS.ribbons,
            filter: [{ field: 'syri', oneOf: ['INV'] }],
          },
          rows: SYRI_ORDER,
        },
      },
    },
    {
      name: 'lane labels',
      config: {
        display: {
          ...SYRI_COLORS,
          rows: {
            ...SYRI_ORDER,
            labels: { Ler: 'Landsberg', Cvi: 'Cape Verde' },
          },
        },
      },
    },
  ])
})

/**
 * A reference-anchored file asked for two accessions side by side: the view
 * notes the one gutter it cannot fill and draws the rest, where the export
 * fails the whole call. Not a drift: the view has a gutter to write the
 * failure in and a Retry beside it, and an export has no gutter-level error
 * state, so a partial table would read as a file with nothing to align there
 * (749f6c8de6, multiwayTables.test.ts).
 */
test('a lane pair the file lacks fails the export and one gutter of the view', async () => {
  const settings = { ...SYRI_COLORS, rows: { kept: ['Eri', 'Ler'] } }
  const laneFailure = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { display, dispose } = await standUpMultiway({
    adapterConfig: SYRI_LANES.adapterConfig,
    assemblies: SYRI_LANES.assemblies,
    anchor: SYRI_LANES.anchor,
    settings,
  })
  try {
    expect(display.rowAssemblies).toEqual(['Ler', 'Eri'])
    expect(display.failedGutters).toHaveLength(1)
    expect(display.ribbonGeometry.targets.length).toBeGreaterThan(0)
    expect(laneFailure).toHaveBeenCalledWith(
      'MultiWayLaneLinks: one lane failed',
      expect.any(Error),
    )
  } finally {
    laneFailure.mockRestore()
    dispose()
  }
  await expect(
    engine.multiway({
      adapterConfig: SYRI_LANES.adapterConfig,
      anchor: SYRI_LANES.anchor,
      display: settings,
    }),
  ).rejects.toThrow('This file contains no alignments between "Eri" and "Ler"')
}, 60_000)

describe('volvox ctgB, which no lane aligns to', () => {
  parityCases(multiwayParity(ALL_VS_ALL_UNALIGNED), [
    { name: 'defaults', config: {} },
    {
      name: 'rows.kept',
      config: { display: { rows: { kept: ['volvox_del'] } } },
    },
  ])
})

describe('a lane per copy, one copy holding genes only past the window', () => {
  parityCases(multiwayParity(COPIES_IN_THE_MARGIN), [
    {
      name: 'rows.field refName',
      config: { display: { rows: { field: 'refName' } } },
    },
  ])
})

describe("a lane per copy, the copies' contigs spelled by alias", () => {
  parityCases(multiwayParity(ALIASED_COPIES), [
    {
      name: 'rows.field refName',
      config: { display: { rows: { field: 'refName' } } },
    },
    {
      name: 'a rows.labels key in alias spelling',
      config: {
        display: {
          rows: { field: 'refName', labels: { '{peach}1': 'peach one' } },
        },
      },
    },
    {
      name: 'a rows.colors key in alias spelling',
      config: {
        display: {
          rows: { field: 'refName', colors: { '{peach}1': 'red' } },
        },
      },
    },
  ])
})

describe('volvox ctgB in the window, ctgA displayed before it', () => {
  parityCases(multiwayParity(TWO_CONTIGS_DISPLAYED), [
    { name: 'defaults', config: {} },
    {
      name: 'a lane per copy',
      config: { display: { rows: { field: 'refName' } } },
    },
  ])
})

describe('a gene table, grape under peach and cacao', () => {
  parityCases(multiwayParity(GENE_BLOCK_LANES), [
    { name: 'defaults', config: {} },
    {
      name: 'strand',
      config: {
        display: { ribbons: { encoding: { color: { field: 'strand' } } } },
      },
    },
  ])
})
