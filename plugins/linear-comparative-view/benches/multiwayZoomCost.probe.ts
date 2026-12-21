/* eslint-disable no-console */
// Where does a zoom step's cell packing go in the multi-way synteny track?
//
//   pnpm exec esbuild --bundle --platform=node --format=esm --target=node22 \
//     --outfile=/tmp/zoomcost.mjs \
//     plugins/linear-comparative-view/benches/multiwayZoomCost.probe.ts
//   node /tmp/zoomcost.mjs
//
// Times the pure builders the display's getters call — the lane decision, the
// lane stack, the ribbon, tick, band and glyph cells — on the tutorial
// session's own data (grape chr11 around 11:822,000 at 1588 px), over nineteen
// zoom-out steps of 1.35x — out to 19.5 Mb, which is the whole chromosome and
// where the quadratic terms show. The genes are re-wrapped as SimpleFeature
// the way the RPC hands them to the main thread, so an attribute read costs
// what it costs there. Network time is excluded and every builder is the
// minimum of five runs; the bracketed glyph split re-times its pieces on their
// own, with `shape` the uncached walk `LaneGene` now runs once per feature.
//
// 2026-08-27, before and after `LaneGene` cached the shape: at 1430 on-canvas
// genes the glyph cells went 23 ms -> 11 ms and the px projection 12.8 -> 1.9.
//
// 2026-09-05, before and after `annotatedSpans` indexed the placement/gene overlap:
// at the whole chromosome (660 groups, 5009 on-canvas genes) the glyph cells
// went 66 ms -> 34 ms, the cover scan itself 41 -> 1.6 over 3.1M pairs. The
// twelve-step range this probe used to stop at only reached 11 -> 9.5.
import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { AdapterType } from '@jbrowse/core/pluggableElementTypes'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { firstValueFrom, toArray } from 'rxjs'

import blocksSchema from '../../comparative-adapters/src/MCScanBlocksAdapter/configSchema.ts'
import gffSchema from '../../gff3/src/Gff3TabixAdapter/configSchema.ts'
import { configSchemaFactory } from '../src/MultiWaySyntenyDisplay/configSchema.ts'
import { geneColors } from '../src/MultiWaySyntenyDisplay/geneColor.ts'
import {
  geneGlyphGeometry,
  geneGlyphShape,
  laneGeneFeatures,
  laneIsoformSettings,
} from '../src/MultiWaySyntenyDisplay/geneGlyph.ts'
import {
  decideLaneFrames,
  frameFromDecision,
} from '../src/MultiWaySyntenyDisplay/laneDecision.ts'
import {
  buildLanes,
  laneGeometry,
} from '../src/MultiWaySyntenyDisplay/laneStack.ts'
import {
  groupFeatures,
  laneFetchRegion,
  laneIndelsOf,
  rowAssembliesOf,
  tickIntervalFor,
} from '../src/MultiWaySyntenyDisplay/layoutMultiWay.ts'
import {
  buildBandCell,
  buildLaneCells,
  buildRibbonGeometry,
  buildTickGeometry,
} from '../src/MultiWaySyntenyDisplay/multiwayGeometry.ts'

import type { LaneGene } from '../src/MultiWaySyntenyDisplay/geneGlyph.ts'
import type { LaneDecision } from '../src/MultiWaySyntenyDisplay/laneDecision.ts'
import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

class Adapters extends Plugin {
  name = 'Adapters'
  install(pm: PluginManager) {
    pm.addAdapterType(
      () =>
        new AdapterType({
          name: 'MCScanBlocksAdapter',
          configSchema: blocksSchema,
          getAdapterClass: () =>
            import('../../comparative-adapters/src/MCScanBlocksAdapter/MCScanBlocksAdapter.ts').then(
              r => r.default,
            ),
        }),
    )
    pm.addAdapterType(
      () =>
        new AdapterType({
          name: 'Gff3TabixAdapter',
          configSchema: gffSchema,
          getAdapterClass: () =>
            import('../../gff3/src/Gff3TabixAdapter/Gff3TabixAdapter.ts').then(
              r => r.default,
            ),
        }),
    )
  }
}
const pm = new PluginManager([new Adapters()])
pm.createPluggableElements()
pm.configure()

const BASE = 'https://jbrowse.org/demos/grape_peach_cacao'
const uri = (name: string) => ({
  uri: `${BASE}/${name}`,
  locationType: 'UriLocation' as const,
})
const ASSEMBLIES = [
  'grape',
  'peach',
  'cacao',
  'arabidopsis',
  'poplar',
  'tomato',
  'citrus',
]
const blocksConfig = {
  type: 'MCScanBlocksAdapter',
  mcscanBlocksLocation: uri('grape.blocks.gz'),
  genomeColumns: ASSEMBLIES.map(a => ({
    assemblyName: a,
    bedLocation: uri(`${a}.bed.gz`),
  })),
  assemblyNames: ASSEMBLIES,
}
const ANCHOR_REF = 'NC_081815.1'
const ANCHOR = 'grape'
const WIDTH = 1588
const HEIGHT = 340
const CENTER = 822_000

async function features(config: Record<string, unknown>, region: any) {
  const { dataAdapter } = await getAdapter(pm, JSON.stringify(config), config)
  return firstValueFrom(
    (dataAdapter as BaseFeatureDataAdapter).getFeatures(region).pipe(toArray()),
  )
}

async function aliases(a: string) {
  const text = await (await fetch(`${BASE}/${a}.aliases.txt`)).text()
  const map = new Map<string, string>()
  for (const line of text.split('\n')) {
    const cols = line.split('\t').filter(Boolean)
    for (const c of cols) {
      map.set(c, cols[0]!)
    }
  }
  return (r: string) => map.get(r) ?? r
}

const canonOf = new Map<string, (r: string) => string>()
for (const a of ['grape', 'peach', 'cacao']) {
  canonOf.set(a, await aliases(a))
}
const geneAdapters = new Map<string, Record<string, unknown>>(
  ['grape', 'peach', 'cacao'].map(a => [
    a,
    {
      type: 'Gff3TabixAdapter',
      gffGzLocation: uri(`${a}.genes.gff3.gz`),
      index: { location: uri(`${a}.genes.gff3.gz.tbi`) },
    },
  ]),
)

const all = await features(blocksConfig, {
  refName: ANCHOR_REF,
  start: 0,
  end: 30_000_000,
  assemblyName: ANCHOR,
})
const groups = groupFeatures(all)
const rows = rowAssembliesOf(groups, [
  'peach',
  'cacao',
  'poplar',
  'citrus',
  'arabidopsis',
  'tomato',
]).filter(a => a !== ANCHOR)
console.log(`${all.length} features, ${groups.length} groups, lanes ${rows}`)

const config = configSchemaFactory().create({
  type: 'MultiWaySyntenyDisplay',
  displayId: 'probe',
})

function ms(f: () => void) {
  const t = performance.now()
  f()
  return performance.now() - t
}

let previous = new Map<string, LaneDecision | undefined>()
let span = 88_000
const geneCache = new Map<string, LaneGene[]>()
const openingsOf = laneIndelsOf(groups).openings
for (let step = 0; step < 19; step++, span *= 1.35) {
  const start = CENTER - span / 2
  const end = CENTER + span / 2
  const visible = groups.filter(
    g =>
      g.anchor.refName === ANCHOR_REF &&
      g.anchor.end > start &&
      g.anchor.start < end,
  )
  const pxOf = (bp: number) => ((bp - start) / span) * WIDTH
  const anchorX = new Map(
    visible.map(g => [g.key, pxOf((g.anchor.start + g.anchor.end) / 2)]),
  )
  const tDecide = ms(() => {
    previous = decideLaneFrames({
      groups: visible,
      openingsOf,
      assemblyNames: rows,
      anchorX,
      anchorCoordOf: g => ({
        refName: g.anchor.refName,
        coord: (g.anchor.start + g.anchor.end) / 2,
      }),
      pxOfAnchor: c => pxOf(c.coord),
      unitBp: span,
      width: WIDTH,
      previous,
    })
  })
  const rowFrames = new Map(
    rows.map(a => {
      const d = previous.get(a)
      return [
        a,
        d && frameFromDecision(d, pxOf(d.pivotAnchor.coord), span, WIDTH),
      ]
    }),
  )
  const anchorSpans = new Map(
    visible.map(g => [
      g.key,
      [pxOf(g.anchor.start), pxOf(g.anchor.end)] as const,
    ]),
  )
  // lane genes, network untimed
  const laneGenes = new Map<string, LaneGene[]>()
  for (const [a, adapter] of geneAdapters) {
    const region =
      a === ANCHOR
        ? {
            refName: ANCHOR_REF,
            start: Math.max(0, start - span),
            end: end + span,
          }
        : rowFrames.get(a) && laneFetchRegion(rowFrames.get(a)!)
    if (!region) {
      continue
    }
    const refName = canonOf.get(a)!(region.refName)
    const key = `${a}:${refName}:${region.start}-${region.end}`
    let genes = geneCache.get(key)
    if (!genes) {
      genes = laneGeneFeatures(
        (await features(adapter, { ...region, refName, assemblyName: a })).map(
          f => new SimpleFeature(f.toJSON()),
        ),
        laneIsoformSettings(),
      )
      geneCache.set(key, genes)
    }
    laneGenes.set(a, genes)
  }

  let stack!: ReturnType<typeof buildLanes>
  const tLanes = ms(() => {
    stack = buildLanes({
      assemblyNames: [ANCHOR, ...rows],
      groups: visible,
      anchorSpans,
      rowFrames,
      axisSpanOf: (_r, s, e) => [pxOf(s), pxOf(e)],
      axisSegmentsOf: (_r, s, e) => [
        { start: s, end: e, px: [pxOf(s), pxOf(e)] },
      ],
      anchorRegionSpans: [[0, WIDTH]],
      anchorBpPerPx: 1,
      contigOf: () => undefined,
      refNameAliasOf: a => canonOf.get(a),
      width: WIDTH,
      geometry: laneGeometry(HEIGHT, 1 + rows.length),
    })
  })
  const tRibbons = ms(() => {
    buildRibbonGeometry({
      stack,
      laneLinks: undefined,
      ribbonColor: 'rgb(130,130,130)',
      drawCurves: false,
    })
  })
  const tTicks = ms(() => {
    buildTickGeometry({
      stack,
      tickIntervalBp: tickIntervalFor(span),
      width: WIDTH,
      color: '#eee',
    })
  })
  const tBands = ms(() => {
    buildBandCell({
      rows: stack.lanes,
      glyphHeight: stack.glyphHeight,
      width: WIDTH,
      paper: '#fff',
      stripe: '#eee',
      page: '#fff',
    })
  })
  const freshFills = () =>
    geneColors(
      config,
      config.encoding.color.value,
      config.utrs.encoding.color.value,
      pm.jexl,
    )
  const minOf = (f: () => void) => Math.min(...[0, 1, 2, 3, 4].map(() => ms(f)))
  let geneCount = 0
  let onCanvasCount = 0
  const tGlyphs = minOf(() => {
    const fills = freshFills()
    for (const lane of stack.lanes) {
      buildLaneCells({
        lane,
        genes: laneGenes.get(lane.assemblyName) ?? [],
        glyphHeight: stack.glyphHeight,
        width: WIDTH,
        colors: {
          genes: fills,
          boxes: fills,
          stroke: '#000',
          divider: '#ccc',
          sequence: '#888',
          deletion: '#444',
        },
      })
    }
  })
  const spans: {
    lane: (typeof stack.lanes)[0]
    gene: LaneGene
    span: readonly [number, number]
  }[] = []
  const tSpan = minOf(() => {
    spans.length = 0
    geneCount = 0
    for (const lane of stack.lanes) {
      for (const gene of laneGenes.get(lane.assemblyName) ?? []) {
        geneCount++
        const span = lane.spanOf(
          gene.feature.get('refName'),
          gene.drawn.get('start'),
          gene.drawn.get('end'),
        )
        if (
          span &&
          Math.max(span[0], span[1]) >= -WIDTH / 2 &&
          Math.min(span[0], span[1]) <= 1.5 * WIDTH
        ) {
          spans.push({ lane, gene, span })
        }
      }
    }
  })
  onCanvasCount = spans.length
  const tShape = minOf(() => {
    for (const { gene } of spans) {
      geneGlyphShape(gene.feature)
    }
  })
  const tGeom = minOf(() => {
    for (const { lane, gene, span } of spans) {
      const refName = gene.feature.get('refName')
      geneGlyphGeometry(gene, span, (s, e) => lane.spansOf(refName, s, e))
    }
  })
  const tColor = minOf(() => {
    const fills = freshFills()
    for (const { gene } of spans) {
      fills.utr(gene.feature, fills.fill(gene.feature, undefined))
    }
  })
  console.log(
    `span ${Math.round(span / 1000)}kb groups ${visible.length} genes ${geneCount}: decide ${tDecide.toFixed(2)} lanes ${tLanes.toFixed(2)} ribbons ${tRibbons.toFixed(2)} ticks ${tTicks.toFixed(2)} bands ${tBands.toFixed(2)} glyphs ${tGlyphs.toFixed(2)} [onCanvas ${onCanvasCount}: spanOf ${tSpan.toFixed(2)} shape ${tShape.toFixed(2)} geom ${tGeom.toFixed(2)} color ${tColor.toFixed(2)}]`,
  )
}
