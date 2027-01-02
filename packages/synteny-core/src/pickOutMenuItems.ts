import { toLocale } from '@jbrowse/core/util'

import { pickedOutIndex } from './pickOut.ts'

import type { NameField, PickableGenome } from './pickOut.ts'
import type { MenuItem } from '@jbrowse/core/ui'

// A scaffold-level assembly shows thousands, and a menu of them is no picker.
const MAX_LISTED = 60

/** What the pick-out rows read and write: a view with `TrackColorsMixin`. */
export interface PickOutModel {
  pickedField: string | undefined
  pickedOut: readonly string[]
  pickableGenomes: () => PickableGenome[]
  togglePickedOut: (field: NameField, refName: string) => void
  clearPickedOut: () => void
}

// how many are picked on `field`, and whether a name is one under any alias
function picksOn(model: PickOutModel, field: NameField) {
  const picked = model.pickedField === field ? model.pickedOut : []
  const index = pickedOutIndex(
    picked,
    model.pickableGenomes().find(g => g.field === field)?.namePosition,
  )
  return {
    count: picked.length,
    has: (refName: string) => index !== undefined && index(refName) >= 0,
  }
}

/**
 * #api
 * The row a chromosome's own menu carries: pick it out, beside any picked
 * already, or put it back.
 */
export function pickOutMenuItem(
  model: PickOutModel,
  field: NameField,
  refName: string,
): MenuItem {
  const picks = picksOn(model, field)
  return {
    label: !picks.has(refName)
      ? `Pick out ${refName}${picks.count > 0 ? ' too' : ''}`
      : picks.count > 1
        ? `Stop picking out ${refName}`
        : 'Color all chromosomes',
    onClick: () => {
      model.togglePickedOut(field, refName)
    },
  }
}

/**
 * #api
 * A submenu per genome with a box per sequence it shows, which is the way to a
 * chromosome too narrow to carry its name.
 */
export function pickOutMenuItems(model: PickOutModel): MenuItem[] {
  return model
    .pickableGenomes()
    .filter(({ refNames }) => refNames.length > 1)
    .map(({ field, genome, refNames }) => {
      const picks = picksOn(model, field)
      // a pick past the cut still needs a box to untick, and one within it
      // keeps its place under the pointer
      const listed = refNames.filter(
        (name, i) => i < MAX_LISTED || picks.has(name),
      )
      const unlisted = refNames.length - listed.length
      return {
        label: `Pick out in ${genome}`,
        subMenu: [
          ...(picks.count > 0
            ? [
                {
                  label: 'Color all chromosomes',
                  onClick: () => {
                    model.clearPickedOut()
                  },
                },
              ]
            : []),
          ...[...listed.slice(MAX_LISTED), ...listed.slice(0, MAX_LISTED)].map(
            refName => ({
              label: refName,
              type: 'checkbox' as const,
              checked: picks.has(refName),
              onClick: () => {
                model.togglePickedOut(field, refName)
              },
            }),
          ),
          ...(unlisted > 0
            ? [
                {
                  type: 'subHeader' as const,
                  label: `${toLocale(unlisted)} more not listed`,
                },
              ]
            : []),
        ],
      }
    })
}
