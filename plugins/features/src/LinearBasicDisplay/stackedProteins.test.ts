import JexlF from '@jbrowse/core/util/jexl'
import { mergeSpans, subtractSpans } from '@jbrowse/core/util/mergeSpans'
import { autorun } from 'mobx'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Gff3Adapter from '../../../gff3/src/Gff3Adapter/Gff3Adapter.ts'
import gff3ConfigSchema from '../../../gff3/src/Gff3Adapter/configSchema.ts'
import { buildFeatureRenderData } from '../RenderFeatureDataRPC/buildFeatureRenderData.ts'
import { GENE_GLYPH_DEFAULTS } from '../RenderFeatureDataRPC/renderConfig.ts'
import { mockDisplayConfig } from '../RenderFeatureDataRPC/testUtils.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { Feature } from '@jbrowse/core/util'
import type { Span } from '@jbrowse/core/util/mergeSpans'

// Six genes of human adenovirus C, each naming two to six proteins
const GFF =
  require.resolve('../../../gff3/src/test_data/adenovirus_c_NC_001405.1.gff3')

const region = {
  assemblyName: 'volvox',
  refName: 'ctgA',
  start: 0,
  end: 35937,
}

function loadGenes() {
  const adapter = new Gff3Adapter(
    gff3ConfigSchema.create({ gffLocation: { localPath: GFF } }),
  )
  return firstValueFrom(
    adapter
      .getFeatures({ refName: 'NC_001405.1', start: 0, end: region.end })
      .pipe(toArray()),
  )
}

function display(
  features: Feature[],
  transcriptMode: 'all' | 'representative',
  height?: number,
) {
  const data = buildFeatureRenderData({
    features,
    config: mockDisplayConfig({
      ...GENE_GLYPH_DEFAULTS,
      transcriptMode,
      subfeatureLabels: 'overlay',
    }),
    jexl: JexlF(),
    regionStart: region.start,
    regionEnd: region.end,
  })
  const { createDisplay } = createTestEnvironment()
  const { display, view } = createDisplay()
  view.setDisplayedRegions([region])
  view.setWidth(1200)
  view.showAllRegions()
  if (height !== undefined) {
    display.setHeight(height)
  }
  display.setRpcData(0, data, region)
  const dispose = autorun(() => {
    void display.renderDataMap
  })
  const laid = display.laidOutDataMap.get(0)!
  dispose()
  return { data, laid }
}

const bases = (spans: Span[]) =>
  mergeSpans(spans).reduce((sum, [start, end]) => sum + end - start, 0)

function codingSpans(feature: Feature): Span[] {
  const subs = feature.get('subfeatures') ?? []
  return feature.get('type') === 'CDS' && subs.length === 0
    ? [[feature.get('start'), feature.get('end')]]
    : subs.flatMap(codingSpans)
}

// Each gene's coding bases, those a box lies over first
function codingBasesDrawn(
  genes: Feature[],
  { laid }: ReturnType<typeof display>,
) {
  return genes.map(gene => {
    const boxes: Span[] = []
    for (const [i, item] of laid.rectFeatureIndices.entries()) {
      if (laid.flatbushItems[item]!.featureId === gene.id()) {
        boxes.push([laid.rectPositions[i * 2]!, laid.rectPositions[i * 2 + 1]!])
      }
    }
    const coding = mergeSpans(codingSpans(gene))
    const total = bases(coding)
    return [
      gene.get('name'),
      total - bases(subtractSpans(coding, mergeSpans(boxes))),
      total,
    ]
  })
}

describe.each(['all', 'representative'] as const)(
  'adenovirus genes over 1200 px, transcripts %s',
  mode => {
    test.each([undefined, 30, 200])(
      'draw every coding base at height %s, and offer no isoforms',
      async height => {
        const genes = await loadGenes()
        const shown = display(genes, mode, height)
        const drawn = codingBasesDrawn(genes, shown)
        expect(drawn).toHaveLength(6)
        expect(drawn.map(([name, , total]) => [name, total, total])).toEqual(
          drawn,
        )
        expect(shown.data.hasMultiIsoformGenes).toBe(false)
        expect(
          [...shown.laid.floatingLabelsData.values()].filter(
            label => label.moreIsoformsLabel,
          ),
        ).toEqual([])
      },
    )
  },
)
