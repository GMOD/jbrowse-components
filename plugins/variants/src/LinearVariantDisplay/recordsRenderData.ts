import { SimpleFeature } from '@jbrowse/core/util'
import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'
import { fieldReader } from '@jbrowse/core/util/fieldReader'
import { valueText } from '@jbrowse/core/util/groupKeys'
import {
  DEFAULT_TOOLTIP,
  GENE_GLYPH_DEFAULTS,
  buildFeatureRenderData,
  layoutRegionKey,
  truncateLabel,
} from '@jbrowse/plugin-features/band'

import { carrierPercent } from './recordCarriers.ts'

import type { RecordFieldReads } from '../shared/recordFields.ts'
import type { VariantFeatureInfo } from '../shared/types.ts'
import type { RecordCarrierCounter } from './recordCarriers.ts'
import type { Feature } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type {
  DisplayConfig,
  LayoutRegionData,
} from '@jbrowse/plugin-features/band'

/**
 * The per-region fields the records band reads off the cell payload, one entry
 * per record and never per genotype, so a 3202-sample callset costs the band
 * what a 1-sample one does.
 */
interface RecordsSourceData {
  featurePositions: Uint32Array
  featureColors: Uint32Array
  featureInfo: VariantFeatureInfo[]
}

/**
 * The field each label kind reads off a record, empty where `records.labels`
 * hides it.
 */
export interface RecordsLabels {
  name: string
  description: string
}

interface RecordsRegion {
  assemblyName: string
  refName: string
  start: number
  end: number
  reversed?: boolean
}

/**
 * The one-line label a record carries over genotype rows: name, description
 * and carrier percent as `recordLabel`, so neither costs a label row.
 */
export const RECORD_LABEL_LINE: RecordsLabels = {
  name: `jexl:get(feature,'recordLabel')`,
  description: '',
}

// The fields a record carries from the worker's reads (`RecordFieldReads`)
const RECORD_TOOLTIP_FIELD = 'recordTooltip'
const RECORD_GROUP_FIELD = 'recordGroup'
const RECORD_LABEL_NAME_FIELD = 'recordLabelName'
const RECORD_LABEL_DESCRIPTION_FIELD = 'recordLabelDescription'

/**
 * The label fields the band reads off its stand-in records: a field the
 * worker read off the whole record reads the text it sent, since the
 * stand-in holds only the payload's name, description and type.
 */
export function labelsReadByWorker(
  labels: RecordsLabels,
  reads: Pick<RecordFieldReads, 'labelName' | 'labelDescription'>,
): RecordsLabels {
  const sent = (shown: string, read: string, field: string) =>
    shown !== '' && read !== '' ? `jexl:get(feature,'${field}')` : shown
  return {
    name: sent(labels.name, reads.labelName, RECORD_LABEL_NAME_FIELD),
    description: sent(
      labels.description,
      reads.labelDescription,
      RECORD_LABEL_DESCRIPTION_FIELD,
    ),
  }
}

/**
 * The plugin-features display config the band lays its records out with. A
 * literal, because a band has no config node of its own. A record has no
 * subfeatures, so `findGlyph` lands on `layoutBox` and the gene half is inert.
 *
 * Each record carries its `recordColor`; `labels` is `RECORD_LABEL_LINE` over
 * rows, and with no rows the display's own label fields, laid out as a
 * feature track lays them. `filter` is empty because the worker already
 * admitted these records by the display's own `filter`. `tooltip` is the
 * field the worker read for the tooltip line, `''` for the default, which
 * reads the record's name as a feature track's does; a faceted band stamps
 * each record's section off the value the worker read for it.
 */
export function recordsDisplayConfig({
  featureHeight,
  labels,
  tooltip,
  faceted,
}: {
  featureHeight: number
  labels: RecordsLabels
  tooltip: string
  faceted: boolean
}): DisplayConfig {
  return {
    color: { value: `jexl:get(feature,'recordColor')`, field: '' },
    featureHeight,
    labels,
    tooltip: tooltip === '' ? DEFAULT_TOOLTIP : RECORD_TOOLTIP_FIELD,
    ...(faceted ? { facetField: RECORD_GROUP_FIELD } : {}),
    filter: [],
    ...GENE_GLYPH_DEFAULTS,
    transcriptMode: 'all',
  }
}

function labelOf(labels: RecordsLabels, jexl: JexlInstance) {
  const readers = [labels.name, labels.description]
    .filter(field => field !== '')
    .map(field => fieldReader(field, jexl))
  return (feature: Feature) =>
    readers
      .map(read => valueText(read(feature)))
      .filter(text => text !== '')
      .join(' ')
}

/**
 * Each drawn record's span under its region's layout key, the shape
 * `featureIdsTouchingBlocks` counts on-screen records from. Read off the
 * payload, not the render data, whose labels depend on that count.
 */
export function recordSpans({
  data,
  region,
}: {
  data: Pick<RecordsSourceData, 'featurePositions' | 'featureInfo'>
  region: RecordsRegion
}) {
  const { featureInfo, featurePositions } = data
  return {
    regionKey: layoutRegionKey(region),
    flatbushItems: featureInfo.map((info, f) => ({
      featureId: info.featureId,
      startBp: featurePositions[f * 2]!,
      endBp: featurePositions[f * 2 + 1]!,
      groupKey: info.groupKey,
      strand: 0,
    })),
  }
}

/**
 * The band's records as plugin-features render data, rebuilt from the cell
 * payload, which already holds each record's span, ID, description, SV class
 * and resolved color: the band costs no RPC, and `records.show` stays a
 * render-tier setting. It is every record the display's filter admitted,
 * with genotype rows under it or none.
 */
export function buildRecordsRenderData({
  data,
  region,
  labels,
  carriersOf,
  config,
  jexl,
}: {
  data: RecordsSourceData
  region: RecordsRegion
  labels: RecordsLabels
  /** Asked only for a record whose label has text for the share to follow. */
  carriersOf: RecordCarrierCounter | undefined
  config: DisplayConfig
  jexl: JexlInstance
}): LayoutRegionData {
  const { featureInfo, featurePositions, featureColors } = data
  const label = labelOf(labels, jexl)
  const recordFeature = (info: VariantFeatureInfo, f: number) => {
    const record = {
      uniqueId: info.featureId,
      refName: region.refName,
      start: featurePositions[f * 2]!,
      end: featurePositions[f * 2 + 1]!,
      name: info.name,
      description: info.description,
      type: info.type,
      recordColor: abgrToCssRgba(featureColors[f]!),
      [RECORD_TOOLTIP_FIELD]: info.tooltip,
      [RECORD_GROUP_FIELD]: info.groupKey,
      [RECORD_LABEL_NAME_FIELD]: info.labelName,
      [RECORD_LABEL_DESCRIPTION_FIELD]: info.labelDescription,
      recordLabel: '',
    }
    // one feature per record, holding `record` itself: the label is read off
    // it and written back before anything else sees it
    const feature = new SimpleFeature(record)
    const text = label(feature)
    const percent = text && carriersOf ? carrierPercent(carriersOf(info)) : ''
    record.recordLabel = percent ? truncateLabel(text, ` ${percent}`) : text
    return feature
  }
  // the packer places by bp, so this orders only the paint and the pick: an
  // SV draws over the small records it shares a row with, as a collapsed
  // band packs them all
  const isSv = (f: number) => Number(featureInfo[f]!.svType !== '')
  const features = featureInfo
    .map((_, f) => f)
    .sort((a, b) => isSv(a) - isSv(b))
    .map(f => recordFeature(featureInfo[f]!, f))
  return {
    ...buildFeatureRenderData({
      features,
      config,
      jexl,
      regionStart: region.start,
      regionEnd: region.end,
    }),
    regionKey: layoutRegionKey(region),
    regionStart: region.start,
    regionEnd: region.end,
    reversed: region.reversed === true,
  }
}
