import { radioItems, toggleItem } from '@jbrowse/core/ui/menuItems'
import { categoryFilterItem } from '@jbrowse/display-kit/categoryFilter'

import { junctionEntries } from '../../shared/alignmentsFilter.ts'

import type { JunctionFilter } from '../../shared/types.ts'
import type { JunctionsPlacement } from '../constants.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { FieldsPatch } from '@jbrowse/core/util/fieldPredicate'

const JUNCTIONS_PLACEMENT_OPTIONS: {
  value: JunctionsPlacement
  label: string
}[] = [
  { value: 'auto', label: 'Auto (minimize overlap)' },
  { value: 'overlay', label: 'Over coverage' },
  { value: 'above', label: 'Above coverage' },
  { value: 'below', label: 'Below coverage' },
]

export interface JunctionsModel {
  showJunctions: boolean
  setShowJunctions: (show: boolean) => void
  showJunctionLabels: boolean
  setShowJunctionLabels: (show: boolean) => void
}

interface JunctionsPlacementModel {
  showJunctions: boolean
  junctionsPlacement: JunctionsPlacement
  setJunctionsPlacement: (placement: JunctionsPlacement) => void
}

interface JunctionFilterModel {
  showJunctions: boolean
  junctionFilter: JunctionFilter
  setFilterFields: (patch: FieldsPatch) => void
}

/**
 * The everyday junction filter, for "Filter by", while the arcs draw. The
 * split-read and min-reads filters are in the "More filters..." dialog.
 */
export function getJunctionFilterItems(model: JunctionFilterModel): MenuItem[] {
  return model.showJunctions
    ? [
        categoryFilterItem(
          {
            noun: 'Non-canonical junctions',
            all: 'All junctions',
            only: 'Only non-canonical junctions',
            exclude: 'Hide non-canonical junctions',
            helpText:
              'Junctions whose splice-site dinucleotides, read off the ' +
              'reference, are none of GT-AG, GC-AG or AT-AC on either strand. ' +
              'A junction whose ends were not read counts as canonical.',
          },
          model.junctionFilter.nonCanonical,
          nonCanonical => {
            model.setFilterFields(junctionEntries({ nonCanonical }))
          },
        ),
      ]
    : []
}

/** The arcs' rows in "Show": the arcs, and while they draw their counts. */
export function junctionsShowItems(model: JunctionsModel): MenuItem[] {
  return [
    toggleItem('Show aggregate arcs', model.showJunctions, show => {
      model.setShowJunctions(show)
    }),
    ...(model.showJunctions
      ? [
          toggleItem(
            'Show aggregate arc counts',
            model.showJunctionLabels,
            show => {
              model.setShowJunctionLabels(show)
            },
          ),
        ]
      : []),
  ]
}

/**
 * The placement row, for "Advanced", while the arcs draw. It stays without the
 * coverage band, where the choice is still between the strip above, arcs
 * rising, and the strip below.
 */
export function getJunctionsPlacementItems(
  model: JunctionsPlacementModel,
): MenuItem[] {
  return model.showJunctions
    ? [
        {
          label: 'Aggregate arc placement',
          type: 'subMenu' as const,
          subMenu: radioItems(
            JUNCTIONS_PLACEMENT_OPTIONS,
            model.junctionsPlacement,
            placement => {
              model.setJunctionsPlacement(placement)
            },
          ),
        },
      ]
    : []
}
