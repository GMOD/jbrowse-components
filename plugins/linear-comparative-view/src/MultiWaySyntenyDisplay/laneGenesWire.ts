import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import SerializableFilterChain from '@jbrowse/core/pluggableElementTypes/renderers/util/serializableFilterChain'
import { SimpleFeature } from '@jbrowse/core/util'

import { LaneGene, laneGeneFeatures } from './geneGlyph.ts'

import type { GeneGlyphShape, LaneGeneSettings } from './geneGlyph.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcArgs, RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Feature, SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'

interface DrawnGeneWire extends Pick<GeneGlyphShape, 'full' | 'thin'> {
  lineage: SimpleFeatureSerialized[]
  transcript?: SimpleFeatureSerialized
}

export type LaneGenesWire =
  | { genes: DrawnGeneWire[] }
  | { rows: SimpleFeatureSerialized[] }

function ownFields(feature: Feature): SimpleFeatureSerialized {
  const { subfeatures: _parts, ...fields } = feature.toJSON()
  return fields
}

// an ancestor's own fields read its whole subtree, so siblings share one read
function lineageReader() {
  const read = new Map<Feature, SimpleFeatureSerialized[]>()
  return function lineageOf(feature: Feature): SimpleFeatureSerialized[] {
    const parent = feature.parent?.()
    const lineage = read.get(feature) ?? [
      ...(parent ? lineageOf(parent) : []),
      ownFields(feature),
    ]
    read.set(feature, lineage)
    return lineage
  }
}

function drawnGeneWire(
  { feature, shape }: LaneGene,
  lineageOf: (feature: Feature) => SimpleFeatureSerialized[],
): DrawnGeneWire {
  const { transcript, full, thin } = shape
  return {
    lineage: lineageOf(feature),
    ...(transcript === feature ? {} : { transcript: ownFields(transcript) }),
    full,
    thin,
  }
}

/** The rows a gene track's file gave, as they cross to the lane drawing them */
export function laneGenesWireOf(
  features: Feature[],
  {
    filter,
    settings,
    withParts,
  }: Pick<RpcArgs<'MultiWayGetLaneGenes'>, 'filter' | 'settings' | 'withParts'>,
  jexl: JexlInstance,
): LaneGenesWire {
  const admitted = new SerializableFilterChain({ filters: filter, jexl })
  const rows = features.filter(f => admitted.passes(f))
  const lineageOf = lineageReader()
  return withParts
    ? { rows: rows.map(row => row.toJSON()) }
    : {
        genes: laneGeneFeatures(rows, settings).map(gene =>
          drawnGeneWire(gene, lineageOf),
        ),
      }
}

export async function executeLaneGenes({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'MultiWayGetLaneGenes'>
}) {
  const { regions, signal, statusCallback } = args
  const dataAdapter = await getFeatureAdapterOrThrow({ ...args, pluginManager })
  return laneGenesWireOf(
    await dataAdapter.getFeaturesInMultipleRegionsArray(regions, {
      signal,
      statusCallback,
    }),
    args,
    pluginManager.jexl,
  )
}

export function laneGenesOf(wire: LaneGenesWire, settings: LaneGeneSettings) {
  const inflate = (data: SimpleFeatureSerialized, parent?: Feature) =>
    new SimpleFeature({ id: data.uniqueId, data, parent })
  return 'rows' in wire
    ? laneGeneFeatures(
        wire.rows.map(row => inflate(row)),
        settings,
      )
    : wire.genes.map(({ lineage, transcript, full, thin }) => {
        const [outermost, ...within] = lineage
        const feature = within.reduce(
          (parent, data) => inflate(data, parent),
          inflate(outermost!),
        )
        return new LaneGene(feature, settings, {
          transcript: transcript ? inflate(transcript, feature) : feature,
          full,
          thin,
        })
      })
}
