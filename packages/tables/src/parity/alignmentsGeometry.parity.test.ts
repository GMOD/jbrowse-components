import path from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  abgrAlpha,
  abgrToHex,
  cssColorToHex,
  normalizedRgbToHex,
} from '@jbrowse/core/util/colorBits'
import AlignmentsPlugin, {
  isLinearAlignmentsDisplay,
} from '@jbrowse/plugin-alignments'

import {
  ARC_TICK_FOOT_PX,
  ARC_TICK_STEM_PX,
} from '../../../../plugins/alignments/src/LinearAlignmentsDisplay/renderers/arcMarks.ts'
import { sectionDipFloor } from '../../../../plugins/alignments/src/LinearAlignmentsDisplay/sectionLayout.ts'
import { makeTestPalette } from '../../../../plugins/alignments/src/LinearAlignmentsDisplay/testUtils.ts'
import { makePileupDataResult } from '../../../../plugins/alignments/src/RenderAlignmentDataRPC/pileupData.fixture.ts'
import { connectorColumns } from '../../../../plugins/alignments/src/connectionTables.ts'
import { arcColorSlot } from '../../../../plugins/alignments/src/features/arcs/arcColors.ts'
import {
  JUNCTION_LANES,
  junctionColor,
} from '../../../../plugins/alignments/src/features/junctions/bandFeed.ts'
import { junctionSource } from '../../../../plugins/alignments/src/features/junctions/junctionClass.ts'
import { enumerateConnectorPairs } from '../../../../plugins/alignments/src/features/linkedReads/computeOverlay.ts'
import {
  connectorArrowPx,
  connectorInWindows,
  connectorInstance,
  flooredBend,
  linePassInstance,
} from '../../../../plugins/alignments/src/features/linkedReads/connectorFeed.ts'
import { effectiveBaseColors } from '../../../../plugins/alignments/src/features/mismatch/baseColors.ts'
import { buildArcColorPalette } from '../../../../plugins/alignments/src/shaders/palettes.ts'
import {
  PAIR_DIRECTION_NUM,
  namesToBlock,
} from '../../../alignments-core/src/index.ts'
import { SAM_FLAG_SUPPLEMENTARY } from '../../../cigar-utils/src/index.ts'
import { connectorPlacement } from '../../../render-core/src/marks/connectorPlacement.ts'
import {
  CONNECTOR_BOW,
  CONNECTOR_STRAIGHT,
} from '../../../render-core/src/shaders/connectorMark.consts.generated.ts'
import { linkFootDir } from '../../../render-core/src/shaders/linkMark.js.generated.ts'
import { createTablesEngine } from '../index.ts'
import {
  BAM,
  PAIRED_INVERSION,
  SPLICED,
  SPLIT_INVERSION_GAP,
  SV_READS,
} from '../volvox.fixture.ts'
import { VOLVOX_CONTIGS, standUpDisplay, until } from './testEnv.ts'
import { parityCases } from './testUtils.ts'

import type { AlignmentTables } from '../index.ts'
import type { ParityAdapter } from './testUtils.ts'
import type { TablesRegion } from '@jbrowse/core/data_adapters/tables'
import type { LinearAlignmentsDisplayModel } from '@jbrowse/plugin-alignments/LinearAlignmentsDisplay/stateModel'

interface GeometryFixture {
  adapterConfig: Record<string, unknown>
  regions: TablesRegion[]
}

const GEOMETRY_DECISIONS = [
  'sections',
  'rows',
  'connectors',
  'junctions',
  'arcs',
  'arcTicks',
  'mismatchColors',
] as const

type GeometryDecision = (typeof GEOMETRY_DECISIONS)[number]

const volvoxBam = (file: string) => {
  const uri = (name: string) => ({
    uri: pathToFileURL(path.resolve('test_data/volvox', name)).href,
    locationType: 'UriLocation',
  })
  return {
    type: 'BamAdapter',
    bamLocation: uri(file),
    index: { location: uri(`${file}.bai`), indexType: 'BAI' },
  }
}

/** Simulated short reads over a tandem duplication: split reads map back. */
const TANDEM_DUPLICATION = {
  adapterConfig: volvoxBam('volvox-sv.bam'),
  regions: [{ refName: 'ctgA', start: 41000, end: 44000 }],
}

const engine = createTablesEngine()

const FED_BOW = Math.fround(CONNECTOR_BOW)

const sorted = (entries: string[]) => entries.toSorted()

interface Window {
  start: number
  end: number
}

/**
 * Whether a span, its ends in either order, reaches into one of `windows`.
 * Several windows are the displayed regions, which hold everything the
 * display fetched, so no span reaches into one window from another's data.
 */
const touches = (windows: readonly Window[], a = 0, b = a) =>
  windows.some(w => Math.max(a, b) > w.start && Math.min(a, b) < w.end)

/**
 * Whether the window shows read `i` of `d`: it touches the window, or a
 * connector the window draws joins it, partly off screen.
 */
const readShown = (
  windows: readonly Window[],
  joined: ReadonlySet<unknown>,
  d: { readPositions: ArrayLike<number>; readKeys: ArrayLike<unknown> },
  i: number,
) =>
  touches(windows, d.readPositions[2 * i], d.readPositions[2 * i + 1]) ||
  joined.has(d.readKeys[i])

/** Each drawn read the window shows, its section and row by its read key. */
function readRows(
  sections: LinearAlignmentsDisplayModel['renderSections'],
  shown: (
    d: { readPositions: ArrayLike<number>; readKeys: ArrayLike<unknown> },
    i: number,
  ) => boolean,
) {
  const rows: Record<string, string> = {}
  for (const sec of sections) {
    for (const d of sec.laidOutPileupMap.values()) {
      for (let i = 0; i < d.readKeys.length; i++) {
        if (shown(d, i)) {
          rows[String(d.readKeys[i])] = `${sec.label}:${d.readYs[i]}`
        }
      }
    }
  }
  return rows
}

// A junction as a section draws it. Two on one pair of feet differ in color,
// an inversion's LL and RR, or in source, a deletion the reads carry as a gap
// and as a split.
function junctionId(
  label: string | undefined,
  j: Parameters<typeof junctionColor>[0] & {
    refName: string
    start: number
    endRefName: string
    end: number
  },
  palette: Parameters<typeof junctionColor>[1],
) {
  return `${label} ${j.refName}:${j.start}-${j.endRefName}:${j.end} ${junctionSource(j.kind)} ${abgrToHex(junctionColor(j, palette))}`
}

/**
 * What the alignments display draws of its pileup's geometry in `window`,
 * read off the model as its renderers read it: each drawn read's section and
 * row, every connector the line pass and the connector mark draw, the
 * junctions the junctions band draws, the alpha their arcs paint and the way
 * their breakend feet run, the arcs the read-connection band draws (those
 * joining two regions by its overlay), and the color each
 * mismatched base paints. The display
 * lays out the view's margin around a one-locus window too, which the window
 * does not show. A dip is the one the connector mark draws with the display
 * scrolled to its end and its content taller than its track.
 */
function modelGeometry(
  m: LinearAlignmentsDisplayModel,
  windows: readonly Window[],
) {
  const sections = m.renderSections
  const labelOf = new Map(sections.map(s => [s.groupKey, s.label]))
  const palette = m.themed.colors
  // a junction with a foot on no displayed region is fed to no mark
  const fedJunctions = [...m.themed.junctionFeedsByGroup].flatMap(
    ([groupKey, byRegion]) =>
      [...byRegion.values()].flatMap(feed =>
        JUNCTION_LANES.flatMap(lane => {
          const { color, feet } = feed[lane].channels
          return feed[lane].hits.map((j, i) => {
            const c = typeof color === 'number' ? color : color![i]!
            const packed = feet?.[i] ?? 0
            return [
              junctionId(labelOf.get(groupKey), j, palette),
              `${abgrAlpha(c)} feet ${linkFootDir(packed, 0)}/${linkFootDir(packed, 2)}`,
            ] as const
          })
        }),
      ),
  )
  const rowPitch = m.featureHeight + m.featureSpacing
  const arrows = connectorArrowPx(m.featureHeight) > 0
  const { displayedRegions } = m.view
  const straightLines = [...m.connectorsByGroup].flatMap(([key, { lines }]) =>
    [...lines.values()].flatMap(l =>
      Array.from({ length: l.numLinkedReadLines }, (_, i) =>
        touches(
          windows,
          l.linkedReadLinePositions[2 * i],
          l.linkedReadLinePositions[2 * i + 1],
        )
          ? [
              `${labelOf.get(key)} ${l.linkedReadLinePositions[2 * i]}-${l.linkedReadLinePositions[2 * i + 1]} ${l.linkedReadLineYs[2 * i]}/${l.linkedReadLineYs[2 * i + 1]} straight`,
            ]
          : [],
      ).flat(),
    ),
  )
  const joined = new Set<unknown>()
  for (const sec of sections) {
    const group = m.connectorsByGroup.get(sec.groupKey)
    const placedPairs = [
      ...(group?.linePairs ?? []).map(pair => ({
        pair,
        placed: linePassInstance(
          pair,
          displayedRegions,
          sec.pileupHeight,
          rowPitch,
        ),
      })),
      ...(group?.overlayPairs ?? []).map(pair => ({
        pair,
        placed: connectorInstance(
          pair,
          displayedRegions,
          sec.pileupHeight,
          rowPitch,
          arrows,
        ),
      })),
    ]
    for (const { pair, placed } of placedPairs) {
      if (placed && connectorInWindows(placed, displayedRegions, windows)) {
        joined.add(pair.e1.data.readKeys[pair.e1.readIdx])
        joined.add(pair.e2.data.readKeys[pair.e2.readIdx])
      }
    }
  }
  const shown = (
    d: { readPositions: ArrayLike<number>; readKeys: ArrayLike<unknown> },
    i: number,
  ) => readShown(windows, joined, d, i)
  const marked = m.connectorPairSections.flatMap(sec =>
    sec.pairs.flatMap(pair => {
      const placed = connectorInstance(
        pair,
        displayedRegions,
        sec.pileupHeight,
        rowPitch,
        arrows,
      )
      const label = labelOf.get(sec.groupKey)
      if (placed && connectorInWindows(placed, displayedRegions, windows)) {
        const bend = flooredBend(
          placed,
          m.featureHeight,
          rowPitch,
          sectionDipFloor(m.sections, sec, 0),
        )
        const kind = placed.loop
          ? 'loop'
          : placed.elbow === 'runFirst'
            ? 'elbowAlongRow'
            : placed.elbow === 'runLast'
              ? 'elbowAlongEndRow'
              : bend === CONNECTOR_BOW
                ? 'bow'
                : 'curve'
        return [
          placed.straight
            ? `${label} ${placed.x}-${placed.x2} ${placed.row}/${placed.row2} straight`
            : `${label} ${pair.e1.data.readKeys[pair.e1.readIdx]}>${pair.e2.data.readKeys[pair.e2.readIdx]} ${placed.row}/${placed.row2} ${kind} ${bend === CONNECTOR_BOW ? 0 : bend}`,
        ]
      } else {
        return []
      }
    }),
  )
  const arcSlotColor = buildArcColorPalette(palette).map(normalizedRgbToHex)
  const baseColors = effectiveBaseColors(m.renderState)
  const arcTicks = [...m.themed.arcFeedsByGroup].flatMap(([key, byRegion]) =>
    [...byRegion.values()].flatMap(({ ticks, tickHits }) =>
      tickHits.flatMap((hit, i) =>
        hit.kind === 'tick' &&
        windows.some(w => hit.bp >= w.start && hit.bp < w.end)
          ? [
              `${labelOf.get(key)} ${hit.bp} ${hit.support} ${hit.partnerRefNames.join(',')} foot ${linkFootDir(ticks.feet?.[i] ?? 0, 0)}`,
            ]
          : [],
      ),
    ),
  )
  return {
    sections: sections.map(s => s.label),
    rows: m.showPileup ? readRows(sections, shown) : {},
    connectors: sorted([...straightLines, ...marked]),
    junctions: Object.fromEntries(fedJunctions),
    arcs: sorted([
      ...[...m.arcsResult.byGroup].flatMap(([key, byRegion]) =>
        [...byRegion.values()].flatMap(a =>
          Array.from({ length: a.numArcs }, (_, i) =>
            touches(windows, a.arcX1[i], a.arcX2[i])
              ? [
                  `${labelOf.get(key)} ${a.arcX1[i]}-${a.arcX2[i]} ${arcSlotColor[arcColorSlot(a.arcColorTypes[i]!)]}`,
                ]
              : [],
          ).flat(),
        ),
      ),
      ...[...m.arcsResult.crossRegionByGroup].flatMap(([key, arcs]) =>
        arcs.map(
          a =>
            `${labelOf.get(key)} ${a.p1.bp}-${a.p2.bp} ${arcSlotColor[arcColorSlot(a.colorType)]}`,
        ),
      ),
    ]),
    arcTicks: sorted(arcTicks),
    mismatchColors:
      m.showPileup && m.showMismatches
        ? Object.fromEntries(
            sections.flatMap(sec =>
              [...sec.laidOutPileupMap.values()].flatMap(d =>
                Array.from(d.mismatchBases, (b, k) => {
                  const base = String.fromCodePoint(b)
                  const rgb =
                    base in baseColors
                      ? baseColors[base as keyof typeof baseColors]
                      : baseColors.N
                  return shown(d, d.mismatchReadIndices[k]!)
                    ? [[base, normalizedRgbToHex(rgb)]]
                    : []
                }).flat(),
              ),
            ),
          )
        : {},
  }
}

/** The junctions the tables say the band draws, in their rows' order. */
function shownJunctionIds({ junctions: j }: AlignmentTables) {
  return j.start.flatMap((start, row) =>
    j.shown[row]
      ? [
          {
            id: `${j.section[row]} ${j.refName[row]}:${start}-${j.endRefName[row]}:${j.end[row]} ${j.source[row]} ${j.color[row]}`,
            row,
          },
        ]
      : [],
  )
}

/** The same decisions as the tables state them. */
function exportGeometry(t: AlignmentTables) {
  const idOfKey = new Map(t.reads.key.map((k, i) => [k, t.reads.id[i]!]))
  const c = t.connectors
  const j = t.junctions
  return {
    sections: t.sections.label,
    rows: Object.fromEntries(
      t.reads.id.map((id, i) => [
        id,
        `${t.reads.section[i]}:${t.reads.row[i]}`,
      ]),
    ),
    connectors: sorted(
      c.kind.map((kind, i) =>
        kind === 'straight'
          ? `${c.section[i]} ${c.start[i]}-${c.end[i]} ${c.row[i]}/${c.endRow[i]} straight`
          : `${c.section[i]} ${idOfKey.get(c.key[i]!)}>${idOfKey.get(c.mateKey[i]!)} ${c.row[i]}/${c.endRow[i]} ${kind} ${c.dip[i]}`,
      ),
    ),
    junctions: Object.fromEntries(
      shownJunctionIds(t).map(({ id, row }) => [
        id,
        `${Math.round(255 * j.opacity[row]!)} feet ${j.startFoot[row]}/${j.endFoot[row]}`,
      ]),
    ),
    arcs: sorted(
      t.arcs.start.map(
        (start, i) =>
          `${t.arcs.section[i]} ${start}-${t.arcs.end[i]} ${t.arcs.color[i]}`,
      ),
    ),
    arcTicks: sorted(
      t.arcTicks.position.map(
        (position, i) =>
          `${t.arcTicks.section[i]} ${position} ${t.arcTicks.support[i]} ${t.arcTicks.partners[i]} foot ${t.arcTicks.foot[i]}`,
      ),
    ),
    mismatchColors: Object.fromEntries(
      t.mismatches.base.map((base, i) => [base, t.mismatches.color[i]]),
    ),
  }
}

/**
 * The alignments display's pileup geometry beside `engine.alignments` over
 * one fixture. A lane the viewport's row budget clips lays out differently
 * by design (the tables lay every row out), so a case clipping one fails
 * here rather than comparing rows.
 */
function geometryParity(
  fixture: GeometryFixture,
): ParityAdapter<
  Record<string, unknown>,
  LinearAlignmentsDisplayModel,
  AlignmentTables,
  GeometryDecision
> {
  return {
    decisionNames: GEOMETRY_DECISIONS,
    buildModel: async display => {
      const { display: model, dispose } =
        await standUpDisplay<LinearAlignmentsDisplayModel>({
          plugins: [new AlignmentsPlugin()],
          track: { type: 'AlignmentsTrack', adapter: fixture.adapterConfig },
          displayType: 'LinearAlignmentsDisplay',
          isDisplay: isLinearAlignmentsDisplay,
          displayConfig: display,
          regions: fixture.regions,
          contigLengths: VOLVOX_CONTIGS,
          bpPerPx:
            fixture.regions.reduce((sum, r) => sum + r.end - r.start, 0) / 1000,
        })
      const clipped = model.lanes.filter(
        l => l.clippedBy !== undefined && l.clippedBy !== 'collapse',
      )
      if (clipped.length > 0) {
        dispose()
        throw new Error(
          `the view's row budget clips ${clipped.map(l => l.label).join(', ')}; give the case a taller track`,
        )
      }
      return { model, dispose }
    },
    buildExport: display =>
      engine.alignments({
        adapterConfig: fixture.adapterConfig,
        regions: fixture.regions,
        display,
      }),
    modelDecisions: m => modelGeometry(m, fixture.regions),
    exportDecisions: exportGeometry,
  }
}

const TALL = { height: 2000 }

const windowsOf = ({
  adapterConfig,
  region,
}: {
  adapterConfig: Record<string, unknown>
  region: TablesRegion
}) => ({ adapterConfig, regions: [region] })

describe('volvox reads', () => {
  parityCases(geometryParity(windowsOf(BAM)), [
    { name: 'defaults', config: TALL },
    {
      name: 'a column sort',
      config: { ...TALL, sort: { field: 'base', pos: 2500, refName: 'ctgA' } },
    },
    { name: 'a whole-window sort', config: { ...TALL, sort: 'length' } },
    { name: 'facet by strand', config: { ...TALL, facet: 'strand' } },
    {
      name: 'facet by strand, collapsed to one row',
      config: { ...TALL, facet: 'strand', pileup: { collapsed: true } },
    },
    {
      name: 'facet by strand, collapsed, pileup connectors',
      config: {
        ...TALL,
        facet: 'strand',
        pileup: { collapsed: true, connectors: { show: true } },
      },
    },
    {
      name: 'no pileup, the coverage alone',
      config: { ...TALL, pileup: { show: false } },
    },
    {
      name: 'pileup connectors',
      config: { ...TALL, pileup: { connectors: { show: true } } },
    },
    { name: 'unit chain', config: { ...TALL, unit: 'chain' } },
  ])
})

describe('volvox pairs across an inversion', () => {
  parityCases(geometryParity(windowsOf(PAIRED_INVERSION)), [
    {
      name: 'unit chain, read connections',
      config: { ...TALL, unit: 'chain', readConnections: { show: true } },
    },
    {
      name: 'read connections as a read cloud',
      config: {
        ...TALL,
        readConnections: { show: true, mark: { type: 'rule' } },
      },
    },
    {
      name: 'pileup connectors',
      config: { ...TALL, pileup: { connectors: { show: true } } },
    },
    {
      name: 'facet by strand, pileup connectors under read connections and compact reads',
      config: {
        ...TALL,
        facet: 'strand',
        readConnections: { show: true, placement: 'below' },
        pileup: { mark: { height: 3 }, connectors: { show: true } },
      },
    },
  ])
})

describe('split reads over a tandem duplication', () => {
  parityCases(geometryParity(TANDEM_DUPLICATION), [
    {
      name: 'unit chain: reads that map back loop',
      config: { ...TALL, unit: 'chain' },
    },
    {
      name: 'pileup connectors',
      config: { ...TALL, pileup: { connectors: { show: true } } },
    },
  ])
})

describe('spliced reads', () => {
  parityCases(geometryParity(windowsOf(SPLICED)), [
    { name: 'defaults', config: TALL },
    {
      name: 'facet by strand',
      config: { ...TALL, facet: 'strand' },
    },
  ])
})

/**
 * Two windows of the spliced reads: one junction has both feet in the first,
 * and one leaves the second for an exon no region shows.
 */
const SPLICED_LOCI = {
  adapterConfig: SPLICED.adapterConfig,
  regions: [
    { ...SPLICED.region, end: 950 },
    { ...SPLICED.region, start: 1000 },
  ],
}

describe('two loci of spliced reads, a junction to an exon no region shows left out', () => {
  parityCases(geometryParity(SPLICED_LOCI), [
    { name: 'defaults', config: TALL },
  ])
})

/** Two windows of the spliced reads holding no junction's two feet. */
const SPLICED_FOOTLESS = {
  adapterConfig: SPLICED.adapterConfig,
  regions: [
    { ...SPLICED.region, start: 400, end: 700 },
    { ...SPLICED.region, start: 1000, end: 1300 },
  ],
}

describe('two loci of spliced reads, each junction with a foot in neither', () => {
  parityCases(geometryParity(SPLICED_FOOTLESS), [
    { name: 'defaults', config: TALL },
  ])
})

test('a junction with a foot on no displayed region draws nothing, so the display and the tables key none', async () => {
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: { type: 'AlignmentsTrack', adapter: SPLICED.adapterConfig },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: TALL,
      regions: SPLICED_FOOTLESS.regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 1,
    })
  m.setShowLegend(true)
  const { strands, kinds } = m.junctionLegendKeys
  const draws = m.drawsJunctions
  dispose()
  const t = await engine.alignments({ ...SPLICED_FOOTLESS, display: TALL })
  expect(t.junctions.start.length).toBeGreaterThan(0)
  expect(t.junctions.shown).not.toContain(true)
  expect(draws).toBe(false)
  expect([...strands, ...kinds]).toEqual([])
  expect(t.junctionLegend.label).toEqual([])
}, 60_000)

/**
 * Each breakend of volvox-translocation's split reads in its own window: six
 * reads leave ctgA at 20,000 and enter ctgB at 3,000.
 */
const TRANSLOCATION_LOCI = {
  adapterConfig: volvoxBam('volvox-translocation.bam'),
  regions: [
    { refName: 'ctgA', start: 19_500, end: 20_500 },
    { refName: 'ctgB', start: 2500, end: 3500 },
  ],
}

describe('split reads joining two contigs, each breakend in a window', () => {
  parityCases(geometryParity(TRANSLOCATION_LOCI), [
    { name: 'defaults', config: TALL },
    {
      name: 'junctions hung below coverage',
      config: { ...TALL, junctions: { placement: 'below' } },
    },
  ])
})

const EACH_BREAKEND = TRANSLOCATION_LOCI.regions.map(region => ({
  adapterConfig: TRANSLOCATION_LOCI.adapterConfig,
  regions: [region],
}))

describe.each(EACH_BREAKEND)(
  'split reads leaving $regions.0.refName, the one displayed contig, under read connections',
  fixture => {
    parityCases(geometryParity(fixture), [
      {
        name: 'read connections',
        config: { ...TALL, readConnections: { show: true } },
      },
      {
        name: 'facet by strand, read connections',
        config: { ...TALL, facet: 'strand', readConnections: { show: true } },
      },
    ])
  },
)

test('a tick for a partner off screen carries the foot the band draws it with, back where the reads leave ctgA and forward where they enter ctgB', async () => {
  const feet = await Promise.all(
    EACH_BREAKEND.map(async fixture => {
      const t = await engine.alignments({
        ...fixture,
        display: { ...TALL, readConnections: { show: true } },
      })
      expect(t.glyph.tickFootPx).toBe(ARC_TICK_FOOT_PX)
      expect(t.glyph.tickStemPx).toBe(ARC_TICK_STEM_PX)
      return [...new Set(t.arcTicks.foot)]
    }),
  )
  expect(feet).toEqual([[-1], [1]])
}, 60_000)

async function translocationDisplay(regions: TablesRegion[]) {
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: {
        type: 'AlignmentsTrack',
        adapter: TRANSLOCATION_LOCI.adapterConfig,
      },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: TALL,
      regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 2,
    })
  m.setShowLegend(true)
  return { m, dispose }
}

test('a split join between two displayed contigs draws once, counted from both ends, with the feet its reads keep, keyed and lighting its reads in both windows', async () => {
  const { m, dispose } = await translocationDisplay(TRANSLOCATION_LOCI.regions)
  const drawn = m.junctionSections.flatMap(sec => sec.junctions)
  const kinds = [...m.junctionLegendKeys.kinds]
  const lit = m.junctionSupportingReadSlots({ ...drawn[0]!, groupKey: '' })
  dispose()
  const t = await engine.alignments({ ...TRANSLOCATION_LOCI, display: TALL })
  const j = t.junctions
  const row = j.endRefName.indexOf('ctgB')
  expect(drawn).toEqual([
    expect.objectContaining({
      refName: 'ctgA',
      start: 20_000,
      endRefName: 'ctgB',
      end: 3000,
      feet: [-1, 1],
      count: 6,
      kind: 'splitInterchrom',
    }),
  ])
  expect(kinds).toEqual(['splitInterchrom'])
  expect(new Set(lit.map(s => s.displayedRegionIndex))).toEqual(new Set([0, 1]))
  expect(lit).toHaveLength(12)
  expect({
    refName: j.refName[row],
    start: j.start[row],
    endRefName: j.endRefName[row],
    end: j.end[row],
    count: j.count[row],
    class: j.class[row],
    shown: j.shown[row],
    arcHeight: j.arcHeight[row],
    startRegion: j.startRegion[row],
    endRegion: j.endRegion[row],
    startFoot: j.startFoot[row],
    endFoot: j.endFoot[row],
  }).toEqual({
    refName: 'ctgA',
    start: 20_000,
    endRefName: 'ctgB',
    end: 3000,
    count: 6,
    class: 'translocation',
    shown: true,
    arcHeight: 0,
    startRegion: 0,
    endRegion: 1,
    startFoot: -1,
    endFoot: 1,
  })
  expect(t.junctionLegend.label).toContain('Split junction (inter-chromosomal)')
}, 60_000)

test('a split join whose partner contig no window shows draws nothing, keys nothing and reserves no strip', async () => {
  const one = [TRANSLOCATION_LOCI.regions[0]!]
  const { m, dispose } = await translocationDisplay(one)
  const draws = m.drawsJunctions
  const kinds = [...m.junctionLegendKeys.kinds]
  const stripLanes = m.junctionsStripLanes.size
  dispose()
  const t = await engine.alignments({
    adapterConfig: TRANSLOCATION_LOCI.adapterConfig,
    regions: one,
    display: TALL,
  })
  const row = t.junctions.endRefName.indexOf('ctgB')
  expect(row).toBeGreaterThanOrEqual(0)
  expect(t.junctions.shown[row]).toBe(false)
  expect(t.junctions.endRegion[row]).toBe(-1)
  expect(draws).toBe(false)
  expect(kinds).toEqual([])
  expect(stripLanes).toBe(0)
  expect(t.junctionLegend.label).toEqual([])
}, 60_000)

/**
 * volvox-split-joins: three `+-` reads leave ctgA at 20,100 forward and enter
 * ctgB at 2,100 reverse, and five `--` reads join ctgA:40,000 to ctgB:4,100,
 * where 600 unsplit reads pile up.
 */
const SPLIT_JOINS = volvoxBam('volvox-split-joins.bam')

test('under a strand facet a join whose pieces sit in two lanes draws once, in the lane of its piece at the start, lighting its pieces in both lanes, and is one table row', async () => {
  const regions = [
    { refName: 'ctgA', start: 19_500, end: 20_500 },
    { refName: 'ctgB', start: 1500, end: 2500 },
  ]
  const display = { ...TALL, facet: 'strand' }
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: { type: 'AlignmentsTrack', adapter: SPLIT_JOINS },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: display,
      regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 2,
    })
  const drawn = m.junctionSections.flatMap(sec =>
    sec.junctions.map(j => `${sec.groupKey} ${j.key} ${j.count}`),
  )
  const stripLanes = [...m.junctionsStripLanes]
  const lit = m
    .junctionSupportingReadSlots({
      ...m.junctionSections.flatMap(sec => sec.junctions)[0]!,
      groupKey: '1',
    })
    .map(s => `${s.groupKey} ${s.displayedRegionIndex}`)
  dispose()
  const t = await engine.alignments({
    adapterConfig: SPLIT_JOINS,
    regions,
    display,
  })
  const rows = t.junctions.endRefName.flatMap((endRefName, i) =>
    endRefName === 'ctgB'
      ? [
          `${t.junctions.section[i]} ${t.junctions.count[i]} ${t.junctions.shown[i]}`,
        ]
      : [],
  )
  expect(drawn).toEqual(['1 ctgA:20100:ctgB:2100:splitInterchrom:-1:-1 3'])
  expect(stripLanes).toEqual(['1'])
  expect(lit.sort()).toEqual(['-1 1', '-1 1', '-1 1', '1 0', '1 0', '1 0'])
  expect(rows).toEqual(['Forward strand 3 true'])
}, 60_000)

test('with both contigs displayed whole and the view zoomed to one breakend, a join draws only while the loaded regions hold both its feet', async () => {
  const {
    display: m,
    view,
    dispose,
  } = await standUpDisplay<LinearAlignmentsDisplayModel>({
    plugins: [new AlignmentsPlugin()],
    track: { type: 'AlignmentsTrack', adapter: SPLIT_JOINS },
    displayType: 'LinearAlignmentsDisplay',
    isDisplay: isLinearAlignmentsDisplay,
    displayConfig: TALL,
    regions: [
      { refName: 'ctgA', start: 0, end: 50_000 },
      { refName: 'ctgB', start: 0, end: 6000 },
    ],
    contigLengths: VOLVOX_CONTIGS,
    bpPerPx: 50,
  })
  m.setShowLegend(true)
  const state = () => ({
    drawn: m.junctionSections.flatMap(sec => sec.junctions.map(j => j.key)),
    strip: m.junctionsStripLanes.size,
    keyed: [...m.junctionLegendKeys.kinds],
  })
  const whole = state()
  view.setNewView(0.8, 39_600 / 0.8)
  await until(
    () => m.svgReady,
    () => 'the zoomed view',
  )
  m.dropLoadedRegion(1)
  const evicted = state()
  dispose()
  expect(whole).toEqual({
    drawn: ['ctgA:20100:ctgB:2100:splitInterchrom:-1:-1'],
    strip: 1,
    keyed: ['splitInterchrom'],
  })
  expect(evicted).toEqual({ drawn: [], strip: 0, keyed: [] })
}, 60_000)

describe('two loci of volvox reads on ctgA, end to end', () => {
  parityCases(
    geometryParity({
      adapterConfig: BAM.adapterConfig,
      regions: [
        { refName: 'ctgA', start: 1000, end: 3000 },
        { refName: 'ctgA', start: 20_000, end: 22_000 },
      ],
    }),
    [
      { name: 'defaults', config: TALL },
      { name: 'facet by strand', config: { ...TALL, facet: 'strand' } },
      {
        name: 'pileup connectors',
        config: { ...TALL, pileup: { connectors: { show: true } } },
      },
      { name: 'unit chain', config: { ...TALL, unit: 'chain' } },
    ],
  )
})

/** Two windows either side of the inversion, its pairs joining them. */
const INVERSION_LOCI = {
  adapterConfig: PAIRED_INVERSION.adapterConfig,
  regions: [
    { refName: 'ctgA', start: 18_000, end: 22_000 },
    { refName: 'ctgA', start: 28_000, end: 32_000 },
  ],
}

describe('two loci of volvox pairs either side of an inversion', () => {
  parityCases(geometryParity(INVERSION_LOCI), [
    {
      name: 'unit chain, read connections',
      config: { ...TALL, unit: 'chain', readConnections: { show: true } },
    },
    {
      name: 'pileup connectors',
      config: { ...TALL, pileup: { connectors: { show: true } } },
    },
  ])
})

/** One window over both breakpoints, so each split junction hangs. */
const SPLIT_INVERSION = {
  adapterConfig: SPLIT_INVERSION_GAP.adapterConfig,
  regions: [{ refName: 'ctgA', start: 18_000, end: 32_000 }],
}

describe('split reads over an inversion, both breakpoints in one window', () => {
  parityCases(geometryParity(SPLIT_INVERSION), [
    {
      name: 'unit chain: each split junction draws its breakend feet',
      config: { ...TALL, unit: 'chain' },
    },
    {
      name: 'unit chain, read connections',
      config: { ...TALL, unit: 'chain', readConnections: { show: true } },
    },
  ])
})

describe('split reads over an inversion, its middle segment in a region not shown', () => {
  parityCases(geometryParity(SPLIT_INVERSION_GAP), [
    {
      name: 'unit chain: the junction skipping the hidden segment runs straight',
      config: { ...TALL, unit: 'chain' },
    },
  ])
})

describe('simulated pairs over loci on two contigs, end to end', () => {
  parityCases(
    geometryParity({
      adapterConfig: SV_READS.adapterConfig,
      regions: [
        { refName: 'ctgA', start: 1000, end: 2500 },
        { refName: 'ctgB', start: 1000, end: 2500 },
      ],
    }),
    [
      { name: 'defaults', config: TALL },
      {
        name: 'pileup connectors',
        config: { ...TALL, pileup: { connectors: { show: true } } },
      },
      {
        name: 'read connections',
        config: { ...TALL, readConnections: { show: true } },
      },
    ],
  )
})

test('each dip is the bend the display’s connector feed draws, scrolled to the end of content taller than its track', async () => {
  const fixture = windowsOf(PAIRED_INVERSION)
  const display = { height: 100, pileup: { connectors: { show: true } } }
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: { type: 'AlignmentsTrack', adapter: fixture.adapterConfig },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: display,
      regions: fixture.regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 14,
    })
  const t = await engine.alignments({ ...fixture, display })
  expect(m.sections.contentHeight).toBeGreaterThan(m.height)
  const labelOf = new Map(m.renderSections.map(s => [s.groupKey, s.label]))
  const fed = [...m.themed.connectorFeedsByGroup].flatMap(([key, byRegion]) =>
    [...byRegion].flatMap(([region, { channels: f, hits }]) =>
      hits.flatMap((hit, i) =>
        (f.bits[i]! & CONNECTOR_STRAIGHT) === 0 &&
        connectorInWindows(
          { region, x: f.x[i]!, x2Region: f.x2Region[i]!, x2: f.x2[i]! },
          m.view.displayedRegions,
          fixture.regions,
        )
          ? [
              `${labelOf.get(key)} ${hit.id1}>${hit.id2} ${f.row[i]}/${f.row2[i]} ${(f.bend[i] === FED_BOW ? 0 : f.bend[i]!).toFixed(3)}`,
            ]
          : [],
      ),
    ),
  )
  dispose()
  const c = t.connectors
  const idOfKey = new Map(t.reads.key.map((k, i) => [k, t.reads.id[i]!]))
  const tabled = c.kind.flatMap((kind, i) =>
    kind === 'straight'
      ? []
      : [
          `${c.section[i]} ${idOfKey.get(c.key[i]!)}>${idOfKey.get(c.mateKey[i]!)} ${c.row[i]}/${c.endRow[i]} ${Math.fround(c.dip[i]!).toFixed(3)}`,
        ],
  )
  expect(fed.length).toBeGreaterThan(0)
  expect(sorted(tabled)).toEqual(sorted(fed))
}, 60_000)

test('the legend keys the color of every connector the display draws into a window, ends in view or not', async () => {
  const display = { ...TALL, pileup: { connectors: { show: true } } }
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: {
        type: 'AlignmentsTrack',
        adapter: INVERSION_LOCI.adapterConfig,
      },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: display,
      regions: INVERSION_LOCI.regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 8,
    })
  m.setShowLegend(true)
  const { displayedRegions } = m.view
  const rowPitch = m.featureHeight + m.featureSpacing
  const arrows = connectorArrowPx(m.featureHeight) > 0
  const drawn = new Set<number>()
  for (const sec of m.renderSections) {
    const group = m.connectorsByGroup.get(sec.groupKey)
    const pairs = [
      ...(group?.linePairs ?? []).map(pair => ({
        pair,
        placed: linePassInstance(
          pair,
          displayedRegions,
          sec.rowsHeight,
          rowPitch,
        ),
      })),
      ...(group?.overlayPairs ?? []).map(pair => ({
        pair,
        placed: connectorInstance(
          pair,
          displayedRegions,
          sec.rowsHeight,
          rowPitch,
          arrows,
        ),
      })),
    ]
    for (const { pair, placed } of pairs) {
      if (
        placed &&
        connectorInWindows(placed, displayedRegions, INVERSION_LOCI.regions)
      ) {
        drawn.add(pair.c.colorType)
      }
    }
  }
  const keyed = new Set(m.connectionColorTypes)
  dispose()
  expect(drawn.size).toBeGreaterThan(0)
  expect(keyed).toEqual(drawn)
}, 60_000)

test('a junction skipping a segment not shown is fed as a straight line along its row, and the tables name the same pairs', async () => {
  const display = { ...TALL, unit: 'chain' }
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: {
        type: 'AlignmentsTrack',
        adapter: SPLIT_INVERSION_GAP.adapterConfig,
      },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: display,
      regions: SPLIT_INVERSION_GAP.regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 8,
    })
  const t = await engine.alignments({ ...SPLIT_INVERSION_GAP, display })
  const grey = normalizedRgbToHex(m.themed.colors.colorThroughHidden)
  const fed = [...m.themed.connectorFeedsByGroup.values()].flatMap(byRegion =>
    [...byRegion.values()].flatMap(({ channels: f, hits }) =>
      hits.flatMap((hit, i) =>
        !!hit.hiddenSegmentsBetween?.length &&
        (f.bits[i]! & CONNECTOR_STRAIGHT) !== 0 &&
        f.row[i] === f.row2[i]
          ? [`${hit.id1}>${hit.id2}`]
          : [],
      ),
    ),
  )
  dispose()
  const c = t.connectors
  const idOfKey = new Map(t.reads.key.map((k, i) => [k, t.reads.id[i]!]))
  const tabled = c.kind.flatMap((kind, i) =>
    c.color[i] === grey && kind === 'straight'
      ? [`${idOfKey.get(c.key[i]!)}>${idOfKey.get(c.mateKey[i]!)}`]
      : [],
  )
  expect(c.kind).not.toContain('bow')
  expect(fed).toHaveLength(2)
  expect(sorted(tabled)).toEqual(sorted(fed))
}, 60_000)

test('the display and the tables paint each connector the same color, a junction through a segment not shown the through-hidden neutral, and key the same colors', async () => {
  const display = { ...TALL, unit: 'chain' }
  const { display: m, dispose } =
    await standUpDisplay<LinearAlignmentsDisplayModel>({
      plugins: [new AlignmentsPlugin()],
      track: {
        type: 'AlignmentsTrack',
        adapter: SPLIT_INVERSION_GAP.adapterConfig,
      },
      displayType: 'LinearAlignmentsDisplay',
      isDisplay: isLinearAlignmentsDisplay,
      displayConfig: display,
      regions: SPLIT_INVERSION_GAP.regions,
      contigLengths: VOLVOX_CONTIGS,
      bpPerPx: 8,
    })
  m.setShowLegend(true)
  const t = await engine.alignments({ ...SPLIT_INVERSION_GAP, display })
  const grey = normalizedRgbToHex(m.themed.colors.colorThroughHidden)
  const fed = [...m.themed.connectorFeedsByGroup.values()].flatMap(byRegion =>
    [...byRegion].flatMap(([region, { channels: f, hits }]) =>
      hits.flatMap((hit, i) =>
        ((f.bits[i]! & CONNECTOR_STRAIGHT) === 0 ||
          !!hit.hiddenSegmentsBetween?.length) &&
        connectorInWindows(
          { region, x: f.x[i]!, x2Region: f.x2Region[i]!, x2: f.x2[i]! },
          m.view.displayedRegions,
          SPLIT_INVERSION_GAP.regions,
        )
          ? [`${hit.id1}>${hit.id2} ${abgrToHex(f.color[i]!)}`]
          : [],
      ),
    ),
  )
  const legend = m.connectionLegendItems(m.themed.colors)
  const keyed = legend.map(item => cssColorToHex(item.color!))
  dispose()
  const c = t.connectors
  const idOfKey = new Map(t.reads.key.map((k, i) => [k, t.reads.id[i]!]))
  const tabled = c.kind.flatMap((kind, i) =>
    kind === 'straight' && c.color[i] !== grey
      ? []
      : [
          `${idOfKey.get(c.key[i]!)}>${idOfKey.get(c.mateKey[i]!)} ${c.color[i]}`,
        ],
  )
  expect(fed.filter(entry => entry.endsWith(grey))).toHaveLength(2)
  expect(sorted(tabled)).toEqual(sorted(fed))
  expect(new Set(keyed)).toEqual(new Set(t.arcLegend.color))
  expect(keyed).toContain(grey)
  const throughHiddenRow = legend[keyed.indexOf(grey)]!.label
  expect(throughHiddenRow).toBe(
    'Split read (skips parts aligned outside this view)',
  )
  expect(t.arcLegend.label[t.arcLegend.color.indexOf(grey)]).toBe(
    throughHiddenRow,
  )
}, 60_000)

test.each([
  { name: 'spliced reads', fixture: windowsOf(SPLICED), display: TALL },
  {
    name: 'split reads over an inversion',
    fixture: SPLIT_INVERSION,
    display: { ...TALL, unit: 'chain' },
  },
])(
  "the tables list $name junctions in the order each of the band's marks paints them",
  async ({ fixture, display }) => {
    const { display: m, dispose } =
      await standUpDisplay<LinearAlignmentsDisplayModel>({
        plugins: [new AlignmentsPlugin()],
        track: { type: 'AlignmentsTrack', adapter: fixture.adapterConfig },
        displayType: 'LinearAlignmentsDisplay',
        isDisplay: isLinearAlignmentsDisplay,
        displayConfig: display,
        regions: fixture.regions,
        contigLengths: VOLVOX_CONTIGS,
        bpPerPx:
          fixture.regions.reduce((sum, r) => sum + r.end - r.start, 0) / 1000,
      })
    const t = await engine.alignments({ ...fixture, display })
    const labelOf = new Map(m.renderSections.map(s => [s.groupKey, s.label]))
    const palette = m.themed.colors
    const painted = [...m.themed.junctionFeedsByGroup].flatMap(
      ([groupKey, byRegion]) =>
        [...byRegion.values()].flatMap(feed =>
          JUNCTION_LANES.map(lane =>
            feed[lane].hits.map(j =>
              junctionId(labelOf.get(groupKey), j, palette),
            ),
          ),
        ),
    )
    dispose()
    const tabled = shownJunctionIds(t).map(({ id }) => id)
    expect(painted.flat().length).toBeGreaterThan(1)
    for (const mark of painted) {
      const own = new Set(mark)
      expect(tabled.filter(id => own.has(id))).toEqual(mark)
    }
  },
  60_000,
)

test('the cases decide over loops, curves, straight lines, junctions, and arcs within and across regions', async () => {
  const [loops, pairs, spliced, arcs, acrossLoci, splicedLoci, feet] =
    await Promise.all([
      engine.alignments({ ...TANDEM_DUPLICATION, display: { unit: 'chain' } }),
      engine.alignments({
        ...PAIRED_INVERSION,
        display: { pileup: { connectors: { show: true } } },
      }),
      engine.alignments({ ...SPLICED, display: {} }),
      engine.alignments({
        ...PAIRED_INVERSION,
        display: { readConnections: { show: true } },
      }),
      engine.alignments({
        ...INVERSION_LOCI,
        display: { unit: 'chain', readConnections: { show: true } },
      }),
      engine.alignments({ ...SPLICED_LOCI, display: {} }),
      engine.alignments({
        ...SPLIT_INVERSION,
        display: { unit: 'chain', readConnections: { show: true } },
      }),
    ])
  expect(loops.connectors.kind).toContain('loop')
  expect(pairs.connectors.kind).toContain('curve')
  expect(pairs.connectors.kind).toContain('straight')
  expect(spliced.junctions.shown).toContain(true)
  expect(splicedLoci.junctions.shown).toContain(true)
  expect(
    new Set(
      feet.junctions.startFoot.flatMap((start, i) =>
        feet.junctions.shown[i]
          ? [`${start}/${feet.junctions.endFoot[i]}`]
          : [],
      ),
    ),
  ).toEqual(new Set(['-1/-1', '1/1']))
  expect(
    splicedLoci.junctions.shown.some(
      (shown, i) =>
        !shown &&
        Math.min(
          splicedLoci.junctions.startRegion[i]!,
          splicedLoci.junctions.endRegion[i]!,
        ) < 0,
    ),
  ).toBe(true)
  expect(arcs.arcs.start.length).toBeGreaterThan(0)
  expect(
    acrossLoci.arcs.startRegion.some(
      (r, i) => r !== acrossLoci.arcs.endRegion[i],
    ),
  ).toBe(true)
}, 60_000)

// One molecule on two rows of one region: [start, end, strand, clip, row],
// the first piece primary and the rest supplementary.
function stackedMolecule(pieces: [number, number, number, number, number][]) {
  const n = pieces.length
  const data = makePileupDataResult({
    ...namesToBlock(pieces.map(() => 'fold')),
    readKeys: pieces.map((_, i) => `fold-${i}`),
    readFlags: Uint16Array.from(pieces, (_, i) =>
      i === 0 ? 0 : SAM_FLAG_SUPPLEMENTARY,
    ),
    readStrands: Int8Array.from(pieces, p => p[2]),
    readPositions: Uint32Array.from(pieces.flatMap(p => [p[0], p[1]])),
    readClipAtStart: Uint32Array.from(pieces, p => p[3]),
    readYs: Uint16Array.from(pieces, p => p[4]),
    maxY: 2,
    readPairOrientations: new Uint8Array(n).fill(PAIR_DIRECTION_NUM.LR),
    readInterchrom: new Uint8Array(n),
  })
  return new Map([[0, { ...data, readChainIndices: new Uint32Array(n) }]])
}

test('each elbow corner the display draws is the one the tables name and place', () => {
  const palette = makeTestPalette()
  const regions = [{ refName: 'ctgA' }]
  const rowPitchPx = 12
  const corners = (map: ReturnType<typeof stackedMolecule>) =>
    enumerateConnectorPairs(map).map(pair => {
      const placed = connectorInstance(pair, regions, 200, rowPitchPx, false)!
      const drawn = connectorPlacement(
        {
          x: Uint32Array.of(placed.x),
          x2: Uint32Array.of(placed.x2),
          x2Region: Uint32Array.of(0),
          row: Uint32Array.of(placed.row),
          row2: Uint32Array.of(placed.row2),
          bend: Float32Array.of(placed.bend),
          width: Float32Array.of(1),
          color: Uint32Array.of(0),
          bits: Uint8Array.of(placed.bits),
          count: 1,
        },
        {
          regions: [{ anchorPx: 0, anchorBp: 0, signedPxPerBp: 1 }],
          rowOffsetPx: 0,
          rowPitchPx,
          arrowPx: 0,
        },
        0,
        0,
      )!
      const { connectors } = connectorColumns(
        [{ pair, placed }],
        buildArcColorPalette(palette),
        palette,
        () => 0,
      )
      const curves = engine.alignmentConnectorCurves({
        pxPerBp: 1,
        featureHeight: 10,
        featureSpacing: 2,
        connectors,
      })
      expect([
        curves.handle[0],
        curves.handleRow[0],
        curves.endHandle[0],
        curves.endHandleRow[0],
      ]).toEqual([
        drawn.x1,
        drawn.y1 / rowPitchPx,
        drawn.x2,
        drawn.y2 / rowPitchPx,
      ])
      return {
        kind: connectors.kind[0],
        start: placed.x,
        handle: [curves.handle[0], curves.handleRow[0]],
      }
    })
  expect(
    corners(
      stackedMolecule([
        [1000, 2000, 1, 0, 1],
        [1200, 1900, -1, 1000, 0],
      ]),
    ),
  ).toEqual([{ kind: 'elbowAlongEndRow', start: 2000, handle: [2000, 0] }])
  expect(
    corners(
      stackedMolecule([
        [1000, 5000, -1, 0, 0],
        [4500, 5100, 1, 4000, 1],
      ]),
    ),
  ).toEqual([{ kind: 'elbowAlongEndRow', start: 1000, handle: [1000, 1] }])
  expect(
    corners(
      stackedMolecule([
        [1000, 2000, 1, 0, 0],
        [3000, 4000, -1, 1000, 1],
        [2200, 2800, -1, 2000, 1],
      ]),
    ).find(c => c.start === 2000),
  ).toEqual({ kind: 'elbowAlongRow', start: 2000, handle: [4000, 0] })
})
