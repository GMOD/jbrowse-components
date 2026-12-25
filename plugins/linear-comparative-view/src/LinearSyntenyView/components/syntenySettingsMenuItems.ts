import { showLegendCheckboxItem, toggleItem } from '@jbrowse/core/ui/menuItems'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import { getBpDisplayStr, toLocale } from '@jbrowse/core/util'
import {
  filterMenuItem,
  identityFadeMenuItem,
  lodMenuItems,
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
 * The top level stays short: what is drawn or left out is under "Show", what
 * the alignments must pass is under "Filter", and no row is more than one
 * submenu deep. The dotplot's settings menu uses the same order.
 *
 * CIGAR indels and Level of detail are absent rather than disabled when the
 * data has nothing to switch between.
 */
export function syntenySettingsMenuItems(
  model: LinearSyntenyViewModel,
  extraShowRows: MenuItem[] = [],
): MenuItem[] {
  const { cigarMode, hasCigarData } = model
  return [
    toggleItem('Curved lines', model.interpolate === 'bump', v => {
      model.setInterpolate(v ? 'bump' : 'linear')
    }),
    identityFadeMenuItem(model),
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
    filterMenuItem(model),
    ...makeShowSubMenu([...showRows(model), ...extraShowRows]),
  ] satisfies MenuItem[]
}

function showRows(model: LinearSyntenyViewModel): MenuItem[] {
  const { unplacedScaffolds } = model
  return [
    toggleItem('Show gridlines', model.axisGrid, v => {
      model.setAxisGrid(v)
    }),
    ...(model.hasLegendKey
      ? [
          showLegendCheckboxItem(model.showLegend, () => {
            model.setLegendShow(!model.showLegend)
          }),
        ]
      : []),
    toggleItem(
      'Show off-screen mates',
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
            'Show unplaced scaffolds',
            unplacedScaffolds.shown,
            v => {
              model.setUnplacedScaffoldsShown(v)
            },
            {
              helpText: `${toLocale(unplacedScaffolds.count)} sequences (${getBpDisplayStr(unplacedScaffolds.bp)}) outside the chromosomes: unplaced and unlocalized scaffolds, alts and patches, on every row whose assembly report lists its chromosomes. They can hold genes, and a region whose only match is on one looks unaligned while they are hidden.`,
              disabled: !unplacedScaffolds.canToggle,
              disabledHelpText:
                'No row shows its whole genome. Show whole genome is in the menu beside this one.',
            },
          ),
        ]
      : []),
  ]
}
