import { showLegendCheckboxItem, toggleItem } from '@jbrowse/core/ui/menuItems'
import { getBpDisplayStr, toLocale } from '@jbrowse/core/util'
import {
  identityFadeMenuItem,
  lodMenuItems,
  minIdentityMenuItem,
  minLengthMenuItem,
  opacityMenuItem,
} from '@jbrowse/synteny-core'
import WarningIcon from '@mui/icons-material/WarningAmber'

import { CIGAR_MODE_OPTIONS } from '../cigarModes.ts'

import type { LinearSyntenyViewModel } from '../model.ts'
import type { MenuItem } from '@jbrowse/core/ui'

/**
 * Every setting that decides what the ribbons look like and how much detail
 * feeds them. The header menu answers what the view IS; this one answers what
 * it LOOKS LIKE.
 *
 * Grouped by row shape, not by subject: the checkboxes, then the submenus
 * (choices before values). Subject sections mixed the two shapes in
 * each section, so the eye had to switch between flipping and opening on
 * every other row. The dotplot's settings menu uses the same order.
 *
 * CIGAR indels and Level of detail are absent rather than disabled when the
 * data has nothing to switch between.
 */
export function syntenySettingsMenuItems(
  model: LinearSyntenyViewModel,
): MenuItem[] {
  const { cigarMode, hasCigarData, unplacedScaffolds } = model
  return [
    identityFadeMenuItem(model),
    toggleItem('Curved lines', model.interpolate === 'bump', v => {
      model.setInterpolate(v ? 'bump' : 'linear')
    }),
    toggleItem('Gridlines', model.axisGrid, v => {
      model.setAxisGrid(v)
    }),
    toggleItem(
      'Off-screen mates',
      model.offscreenDrawn,
      v => {
        model.setOffscreenDrawn(v)
      },
      {
        helpText: 'Costs a second query per panel pair on an indexed file.',
      },
    ),
    ...(unplacedScaffolds
      ? [
          toggleItem(
            `Scaffolds outside the chromosomes (${toLocale(unplacedScaffolds.count)}, ${getBpDisplayStr(unplacedScaffolds.bp)})`,
            unplacedScaffolds.shown,
            v => {
              model.setUnplacedScaffoldsShown(v)
            },
            {
              helpText:
                'Unplaced and unlocalized scaffolds, alts and patches, on every row whose assembly report lists its chromosomes. They can hold genes, and a region whose only match is on one looks unaligned while they are hidden.',
              disabled: !unplacedScaffolds.canToggle,
              disabledHelpText:
                'No row shows its whole genome. Show whole genome is in the menu beside this one.',
            },
          ),
        ]
      : []),
    ...(model.hasLegendKey
      ? [
          showLegendCheckboxItem(model.showLegend, () => {
            model.setLegendShow(!model.showLegend)
          }),
        ]
      : []),
    ...(hasCigarData
      ? [
          {
            label: 'CIGAR indels',
            subMenu: CIGAR_MODE_OPTIONS.map(({ value, label, ...rest }) => ({
              label,
              ...rest,
              icon: value === 'off' ? WarningIcon : undefined,
              type: 'radio' as const,
              checked: cigarMode === value,
              onClick: () => {
                model.setCigarMode(value)
              },
            })),
          },
        ]
      : []),
    ...lodMenuItems(model),
    opacityMenuItem(model),
    minLengthMenuItem(model),
    minIdentityMenuItem(model),
  ] satisfies MenuItem[]
}
