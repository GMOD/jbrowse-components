import { makeSizeMenu, makeSizeSubMenu } from '@jbrowse/core/ui'
import { toggleItem } from '@jbrowse/core/ui/menuItems'
import { toLocale } from '@jbrowse/core/util'
import ShuffleIcon from '@mui/icons-material/Shuffle'

import {
  DEFAULT_MIN_ALIGNMENT_LENGTH,
  MAX_MIN_LENGTH_BP,
} from './minLengthRange.ts'

import type { MenuItem } from '@jbrowse/core/ui'

/**
 * #api
 * The Opacity row of a view with `SyntenyViewMixin`, reset to that view's
 * default. Under a field it moves the field's most opaque end.
 */
export function opacityMenuItem(model: {
  opacityLevel: number
  defaultOpacity: number
  setOpacity: (value: number) => void
}): MenuItem {
  return makeSizeSubMenu({
    label: 'opacity',
    title: 'Opacity',
    min: 0,
    max: 1,
    step: 0.01,
    // fine control near 0, where a small change is perceptually large
    scale: 'cubic',
    format: n => n.toFixed(3),
    getValue: () => model.opacityLevel,
    isDefault: model.opacityLevel === model.defaultOpacity,
    onChange: value => {
      model.setOpacity(value)
    },
    onReset: () => {
      model.setOpacity(model.defaultOpacity)
    },
  })
}

/**
 * #api
 * The Identity fade toggle of a view with `SyntenyViewMixin`: `opacity`
 * read from `identity`, or back to the constant.
 */
export function identityFadeMenuItem(model: {
  opacityField: string | undefined
  setOpacityField: (field: string | undefined) => void
}): MenuItem {
  return toggleItem('Identity fade', model.opacityField === 'identity', v => {
    model.setOpacityField(v ? 'identity' : undefined)
  })
}

/**
 * #api
 * The Re-order chromosomes row every comparative view offers; `open` queues
 * that view's own dialog.
 */
export function reorderChromosomesMenuItem(open: () => void): MenuItem {
  return {
    label: 'Re-order chromosomes...',
    icon: ShuffleIcon,
    onClick: open,
  }
}

/** What the short-alignment row reads and writes, on a view that has one. */
interface ShortRowModel {
  declutter: boolean
  shortAlignments: { hidden: number }
  setDeclutter: (value: boolean) => void
}

/** What the filter rows read and write: the view's `filter`. */
interface FilterRowModel {
  lowerBound: (field: string) => number
  setLowerBound: (field: string, value: number) => void
}

function minLengthRow(model: FilterRowModel): MenuItem {
  const bp = model.lowerBound('length')
  return makeSizeMenu({
    label: 'min length',
    title: 'Min length',
    min: DEFAULT_MIN_ALIGNMENT_LENGTH,
    max: MAX_MIN_LENGTH_BP,
    step: 1,
    scale: 'log',
    format: n => `${toLocale(n)}bp`,
    commitOnRelease: true,
    getValue: () => model.lowerBound('length'),
    isDefault: bp === DEFAULT_MIN_ALIGNMENT_LENGTH,
    onChange: value => {
      model.setLowerBound('length', value)
    },
    onReset: () => {
      model.setLowerBound('length', DEFAULT_MIN_ALIGNMENT_LENGTH)
    },
  })
}

// A filter on identity drops an alignment that reports none, so while no loaded
// alignment reports one the slider gives way to a disabled row saying why.
function minIdentityRow(
  model: FilterRowModel & { attributeRanges: Record<string, unknown> },
): MenuItem {
  const fraction = model.lowerBound('identity')
  return 'identity' in model.attributeRanges || fraction > 0
    ? makeSizeMenu({
        label: 'min identity',
        title: 'Min identity',
        min: 0,
        max: 1,
        step: 0.01,
        format: n => `${(n * 100).toFixed(0)}%`,
        commitOnRelease: true,
        getValue: () => model.lowerBound('identity'),
        isDefault: fraction === 0,
        onChange: value => {
          model.setLowerBound('identity', value)
        },
        onReset: () => {
          model.setLowerBound('identity', 0)
        },
      })
    : {
        label: 'Min identity',
        disabled: true,
        disabledHelpText: 'No alignment in these tracks reports an identity.',
        onClick: () => {},
      }
}

function shortRow(model: ShortRowModel): MenuItem {
  const { hidden } = model.shortAlignments
  return toggleItem(
    hidden > 0
      ? `Hide short alignments when zoomed out (${toLocale(hidden)} hidden)`
      : 'Hide short alignments when zoomed out',
    model.declutter,
    v => {
      model.setDeclutter(v)
    },
    {
      helpText:
        'Hides alignments under a tenth of a pixel wide while the rest still span 90% of the aligned sequence on both genomes. Zoom in to see them.',
    },
  )
}

/**
 * #api
 * The Filter row of a view with `SyntenyFilterMixin`: sliders for the
 * `filter`'s lower bounds on `length` and `identity`.
 */
export function filterMenuItem(
  model: FilterRowModel & {
    attributeRanges: Record<string, unknown>
  } & (ShortRowModel | { declutter?: undefined }),
): MenuItem {
  return {
    label: 'Filter',
    helpText: 'Min identity also hides alignments that report no identity.',
    subMenu: [
      ...(model.declutter === undefined ? [] : [shortRow(model)]),
      minLengthRow(model),
      minIdentityRow(model),
    ],
  }
}
