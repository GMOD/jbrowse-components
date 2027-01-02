import { deepEqual } from '@jbrowse/core/util/deepEqual'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import {
  categoryEntries,
  categoryOf,
} from '@jbrowse/display-kit/categoryFilter'
import { isMethylationFillType } from '@jbrowse/modifications-utils'

import {
  JUNCTION_KINDS,
  junctionSource,
} from '../../features/junctions/junctionClass.ts'
import { admitsJunctionKind } from '../../features/junctions/junctions.ts'
import {
  DEFAULT_MIN_INTERCHROM_READS,
  DEFAULT_MIN_JUNCTION_READS,
  connectionEntries,
  connectionFilterOf,
  junctionEntries,
  junctionFilterOf,
  mergeFilter,
  sectionEntries,
} from '../../shared/alignmentsFilter.ts'
import {
  PROBABILITY,
  basesFilterOf,
  codeEntries,
  probabilityEntries,
} from '../../shared/basesFilter.ts'
import { admitsCode } from '../../shared/types.ts'

import type { Declared } from '../../shared/alignmentsFilter.ts'
import type {
  BaseLayer,
  BasesFilter,
  BasesPatch,
  ConnectionFilter,
  JunctionFilter,
  JunctionFilterPatch,
} from '../../shared/types.ts'
import type { ReadConnectionsMode } from '../constants.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { CategoryFilter } from '@jbrowse/display-kit/categoryFilter'

/**
 * A display's filters as the track's config declares them, merged over the
 * defaults as the live ones are: what the dialog's Reset returns it to.
 */
export interface DeclaredFilters {
  filterPredicates: FieldPredicate[]
  junctionFilter: JunctionFilter
  connectionFilter: ConnectionFilter
  basesFilter: BasesFilter
}

/** `DeclaredFilters` off a written `filter` and `pileup.bases.filter`. */
export function declaredFiltersOf(
  filter: unknown,
  basesFilter: unknown,
): DeclaredFilters {
  const filterPredicates = mergeFilter(predicatesOf(filter))
  return {
    filterPredicates,
    junctionFilter: junctionFilterOf(filterPredicates),
    connectionFilter: connectionFilterOf(filterPredicates),
    basesFilter: basesFilterOf(basesFilter),
  }
}

/**
 * What the "More filters..." dialog reads off a display beyond `filter`:
 * the layers whose own filters it offers while they draw. Optional, since a
 * display sharing the dialog (LGVSyntenyDisplay) may draw none of them.
 */
export interface LayerFiltersModel {
  filterPredicates: FieldPredicate[]
  declaredFilters: DeclaredFilters
  showJunctions?: boolean
  junctionFilter?: JunctionFilter
  drawnReadConnections?: ReadConnectionsMode
  drawsConnectors?: boolean
  connectionFilter?: ConnectionFilter
  baseLayer?: BaseLayer
  basesFilter?: BasesFilter
  detectedModificationTypes?: string[]
  modificationsReady?: boolean
  setBases?: (patch: BasesPatch) => void
}

/** The split-read junctions as a category, over the kinds the filter admits. */
export function splitJunctionsCategory(
  filter: JunctionFilter,
): CategoryFilter | undefined {
  const admitted = JUNCTION_KINDS.filter(k => admitsJunctionKind(filter, k))
  const split = admitted.filter(k => junctionSource(k) === 'split')
  return split.length === 0
    ? 'exclude'
    : split.length === admitted.length
      ? 'only'
      : undefined
}

export function splitJunctionsPatch(
  value: CategoryFilter | undefined,
): JunctionFilterPatch {
  return {
    classes: undefined,
    sources:
      value === undefined ? undefined : [value === 'only' ? 'split' : 'gap'],
  }
}

/**
 * Which per-base filters the drawn layer applies: the type list wherever
 * modifications draw, and the probability floor in the by-type view and beside
 * any type but 5mC and 5hmC, every call of which the blue view paints. Until
 * the types are known, one may be coming. The cytosine context is a Color by row (`cytosineContextItems`), since it picks
 * what the coloring scores.
 */
export function basesRefinementsApplied(model: {
  baseLayer?: BaseLayer
  detectedModificationTypes?: string[]
  modificationsReady?: boolean
}) {
  const layer = model.baseLayer
  const isMods = layer?.field === 'modifications'
  return {
    code: isMods,
    probability:
      isMods &&
      (!layer.unmodified ||
        model.modificationsReady === false ||
        !!model.detectedModificationTypes?.some(
          t => !isMethylationFillType(t),
        )),
  }
}

/** The dialog's editable state for the layer filters, as a display holds them. */
export interface LayerFilterState {
  alone: CategoryFilter | undefined
  junctions?: {
    split: CategoryFilter | undefined
    minReads: string
  }
  connections?: {
    offscreenMates: CategoryFilter | undefined
    interchrom: CategoryFilter | undefined
    minInterchromReads: string
  }
  bases?: {
    types: string[]
    shown: string[]
    // the listed codes no loaded read carries: no box shows them, and a write
    // keeps them listed
    unloaded: string[]
    probabilityPercent?: string
    strict: boolean
  }
}

function percentOf(min: number) {
  return `${Number((min * 100).toFixed(2))}`
}

/**
 * Which derived rows' filters narrow something drawn: the junctions while the
 * junction arcs draw, the connections while the band or the connectors do.
 */
export function layersInEffect(
  model: Pick<
    LayerFiltersModel,
    'showJunctions' | 'drawnReadConnections' | 'drawsConnectors'
  >,
) {
  return {
    junctions: model.showJunctions === true,
    connections:
      (model.drawnReadConnections !== undefined &&
        model.drawnReadConnections !== 'off') ||
      model.drawsConnectors === true,
  }
}

/** Whether a `filter` field narrows something drawn, for the Filter by count. */
export function filterFieldInEffect(
  field: string,
  layers: ReturnType<typeof layersInEffect>,
) {
  return field.startsWith('junction.')
    ? layers.junctions
    : field.startsWith('connection.') || field.startsWith('breakpoint.')
      ? layers.connections
      : true
}

type FilterValues = Pick<
  LayerFiltersModel,
  'filterPredicates' | 'junctionFilter' | 'connectionFilter' | 'basesFilter'
>

/**
 * The dialog's state off the display, each layer only while it draws, its
 * values read from `filters`.
 */
export function layerFilterStateOf(
  model: LayerFiltersModel,
  filters: FilterValues = model,
): LayerFilterState {
  const applied = basesRefinementsApplied(model)
  const types = model.detectedModificationTypes ?? []
  const { junctionFilter, connectionFilter, basesFilter: bases } = filters
  const layers = layersInEffect(model)
  return {
    alone: categoryOf(filters.filterPredicates, 'alone'),
    ...(layers.junctions && junctionFilter
      ? {
          junctions: {
            split: splitJunctionsCategory(junctionFilter),
            minReads: `${junctionFilter.minReads}`,
          },
        }
      : {}),
    ...(layers.connections
      ? connectionFilter
        ? {
            connections: {
              offscreenMates: connectionFilter.offscreenMates,
              interchrom: connectionFilter.interchrom,
              minInterchromReads: `${connectionFilter.minInterchromReads}`,
            },
          }
        : {}
      : {}),
    ...(bases && applied.code
      ? {
          bases: {
            types,
            shown: types.filter(t => admitsCode(bases, t)),
            unloaded: bases.codes?.filter(c => !types.includes(c)) ?? [],
            ...(applied.probability
              ? { probabilityPercent: percentOf(bases.probability.min) }
              : {}),
            strict: bases.probability.strict,
          },
        }
      : {}),
  }
}

/** The same state at the track's declared filters, for the dialog's Reset. */
export function declaredLayerFilterState(
  model: LayerFiltersModel,
): LayerFilterState {
  return layerFilterStateOf(model, model.declaredFilters)
}

function countOf(value: string, fallback: number) {
  const n = Number(value)
  return value !== '' && Number.isFinite(n) && n >= 1 ? Math.round(n) : fallback
}

/**
 * The `filter` entries the state writes, by field: only the fields it changed
 * from `initial` (`sectionEntries`), so a declared entry the dialog shows
 * another way (a `gt` floor, an `lte` cap, a `junction.class` list under the
 * split-read choice) stays as written, and returns as written on Reset. A
 * changed floor keeps `written`'s other tests on its field.
 */
export function layerFilterEntries(
  state: LayerFilterState,
  initial: LayerFilterState,
  written: readonly FieldPredicate[] = [],
  declared?: Declared<LayerFilterState>,
): Record<string, FieldPredicate[]> {
  const section = (
    of: (s: LayerFilterState) => unknown,
    entries: () => Record<string, FieldPredicate[]>,
  ) => sectionEntries(of, state, initial, declared, entries)
  const junctionReads = (s: LayerFilterState) =>
    countOf(s.junctions?.minReads ?? '', DEFAULT_MIN_JUNCTION_READS)
  const interchromReads = (s: LayerFilterState) =>
    countOf(
      s.connections?.minInterchromReads ?? '',
      DEFAULT_MIN_INTERCHROM_READS,
    )
  const { junctions, connections } = state
  return {
    ...section(
      s => s.alone,
      () => ({ alone: categoryEntries('alone', state.alone) }),
    ),
    ...(junctions
      ? {
          ...section(
            s => s.junctions?.split,
            () => junctionEntries(splitJunctionsPatch(junctions.split)),
          ),
          ...section(junctionReads, () =>
            junctionEntries({ minReads: junctionReads(state) }, written),
          ),
        }
      : {}),
    ...(connections
      ? {
          ...section(
            s => s.connections?.offscreenMates,
            () =>
              connectionEntries({ offscreenMates: connections.offscreenMates }),
          ),
          ...section(
            s => s.connections?.interchrom,
            () => connectionEntries({ interchrom: connections.interchrom }),
          ),
          ...section(interchromReads, () =>
            connectionEntries(
              { minInterchromReads: interchromReads(state) },
              written,
            ),
          ),
        }
      : {}),
  }
}

/**
 * The `pileup.bases` write the state makes, undefined where it shows no
 * per-base layer or the section is as it opened. Unticking every type turns
 * the layer off, since an empty list is "every type"; ticking every type
 * stores none, so a type first seen as more reads stream in still draws.
 */
export function layerBasesPatch(
  state: LayerFilterState,
  initial: LayerFilterState,
): BasesPatch | undefined {
  const { bases } = state
  if (!bases || deepEqual(bases, initial.bases)) {
    return undefined
  }
  const { strict, unloaded } = bases
  const codes = [...bases.shown, ...unloaded]
  if (bases.types.length > 0 && codes.length === 0) {
    return { show: false }
  }
  const percent =
    bases.probabilityPercent === undefined
      ? undefined
      : Number(bases.probabilityPercent)
  return {
    filter: {
      ...(bases.types.length > 0
        ? {
            code: codeEntries(
              unloaded.length === 0 &&
                bases.types.every(t => bases.shown.includes(t))
                ? undefined
                : codes,
            ),
          }
        : {}),
      ...(percent === undefined || !Number.isFinite(percent)
        ? {}
        : {
            [PROBABILITY]: probabilityEntries({
              min: Math.min(Math.max(percent, 0), 100) / 100,
              strict,
            }),
          }),
    },
  }
}
