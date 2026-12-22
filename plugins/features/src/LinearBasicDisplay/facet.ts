import {
  STRAND_FIELD,
  categoricalField,
} from '@jbrowse/core/util/categoricalField'
import { fieldTextReader } from '@jbrowse/core/util/fieldReader'
import {
  CHIPLESS_SECTION_GAP_PX,
  GROUP_LABEL_HEIGHT,
} from '@jbrowse/display-kit/groupLabelStyle'
import { knownSectionsOf } from '@jbrowse/display-kit/sectionHost'

import { isPlacedRow } from './rowPlacement.ts'

import type {
  FeatureDataResult,
  SectionStamp,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { Feature } from '@jbrowse/core/util'
import type { GroupId } from '@jbrowse/core/util/groupKeys'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type { FacetSetting } from '@jbrowse/display-kit/facetConfigSchema'

/**
 * The `facet` object as written. The multi-row display's `rows` is the same
 * partition with one fixed row per value; a section here packs its own rows.
 */
export type FeatureFacet = FacetSetting

// The facet's field, which orders its sections and names their chips.
export function facetField({ field, sort }: FeatureFacet) {
  return categoricalField(field, { domain: sort })
}

// Read off the hit item rather than the feature: the worker stamps what a
// section needs, and strand is already on every item, so a strand facet
// never refetches.
export function sectionIdsOf(facet: FeatureFacet) {
  const field = facetField(facet)
  return (item: SectionStamp): GroupId => {
    const key = field.key(
      field.field === STRAND_FIELD ? item.strand : item.groupKey,
    )
    return { key, label: field.sectionLabel(key) }
  }
}

// The features of the sections the user hid, which sit unplaced by choice
// and so count as nothing the track failed to show, nor as on screen.
export function hiddenSectionFeatureIds(
  regions: Iterable<{
    flatbushItems: readonly (SectionStamp & { featureId: string })[]
  }>,
  facet: FeatureFacet | undefined,
  hiddenKeys: ReadonlySet<string>,
): ReadonlySet<string> | undefined {
  const sectionOf =
    facet && hiddenKeys.size > 0 ? sectionIdsOf(facet) : undefined
  return sectionOf
    ? new Set(
        [...regions].flatMap(data =>
          data.flatbushItems
            .filter(item => hiddenKeys.has(sectionOf(item).key))
            .map(item => item.featureId),
        ),
      )
    : undefined
}

/**
 * Whether a feature sits in a section the user hid, read off the feature, so
 * it answers for one no loaded region holds. Undefined while none is hidden.
 */
export function hiddenSectionTest(
  facet: FeatureFacet | undefined,
  hiddenKeys: ReadonlySet<string>,
  jexl: JexlInstance,
) {
  if (!facet || hiddenKeys.size === 0) {
    return undefined
  }
  const sectionOf = sectionIdsOf(facet)
  const groupKeyOf = fieldTextReader(facet.field, jexl)
  return (feature: Feature) =>
    hiddenKeys.has(
      sectionOf({
        strand: feature.get('strand') || undefined,
        groupKey: groupKeyOf(feature),
      }).key,
    )
}

/**
 * Every section the display can name, labelled by its value: each one the
 * fetched regions hold, hidden or not, and each `known` key besides, the
 * facet's `sort` and its hidden ones among them, so a section absent from
 * this window still lists. In stacking order.
 */
export function knownSections(
  regions: Iterable<{ flatbushItems: readonly SectionStamp[] }>,
  facet: FeatureFacet,
  known: Iterable<string>,
): GroupId[] {
  const sectionOf = sectionIdsOf(facet)
  function* keysSeen() {
    for (const data of regions) {
      for (const item of data.flatbushItems) {
        yield sectionOf(item).key
      }
    }
  }
  return knownSectionsOf(keysSeen(), facetField(facet), [
    ...facet.sort,
    ...known,
  ])
}

/**
 * The px above each section's first row: its chip's row, or a gap on a host
 * that draws no chips.
 */
export function sectionHeadPxOn(host: { showsCanvasOnly?: boolean }) {
  return host.showsCanvasOnly ? CHIPLESS_SECTION_GAP_PX : GROUP_LABEL_HEIGHT
}

export interface FeatureGroupSection extends GroupId {
  top: number
  height: number
}

// Derived from the laid-out items rather than carried beside them: every y in
// the layout already holds the section offset the packer stacked it at, so
// the chip row reads the same rows the glyphs paint. `chipPx` is the
// reservation above each section's first row.
export function featureGroupSections(
  map: ReadonlyMap<number, FeatureDataResult>,
  facet: FeatureFacet,
  chipPx: number,
): FeatureGroupSection[] {
  const sectionOf = sectionIdsOf(facet)
  const bounds = new Map<
    string,
    { label: string; top: number; bottom: number }
  >()
  for (const data of map.values()) {
    for (const item of data.flatbushItems) {
      if (!isPlacedRow(item.topPx)) {
        continue
      }
      const { key, label } = sectionOf(item)
      const b = bounds.get(key)
      if (b) {
        b.top = Math.min(b.top, item.topPx)
        b.bottom = Math.max(b.bottom, item.bottomPx)
      } else {
        bounds.set(key, { label, top: item.topPx, bottom: item.bottomPx })
      }
    }
  }
  const { compare } = facetField(facet)
  const ordered = [...bounds].sort(([a], [b]) => compare(a, b))
  return ordered.map(([key, b], i) => {
    const top = b.top - chipPx
    const next = ordered[i + 1]?.[1]
    const bottom = next ? next.top - chipPx : b.bottom
    return { key, label: b.label, top, height: bottom - top }
  })
}
