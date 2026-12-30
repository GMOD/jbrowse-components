import { STRAND_FIELD } from '@jbrowse/core/util/categoricalField'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  colorByMenuItem,
  colorFieldMenuItems,
} from '@jbrowse/display-kit/colorByMenu'
import TableRowsIcon from '@mui/icons-material/TableRows'

import { DEFAULT_ROWS_FIELD } from './multiRowRowsConfigSchema.ts'

import type { MenuItem } from '@jbrowse/core/ui'

export interface MultiRowMenuModel {
  /** A facet splitting the features into sections, which draw in the rows' place. */
  facet?: object
  /** Whether a rows field would make that facet band the rows instead. */
  facetWouldBand: boolean
  rowsField: string
  setRowsField: (field: string) => void
  openRowsFieldDialog: () => void
  colorField: string | undefined
  colorByMode: 'default' | 'solid' | 'strand' | 'attribute' | 'custom'
  colorByField: (field: string) => void
  openColorByAttributeDialog: () => void
  pickDefaultColor: () => void
  pickSolidColor: () => void
  setShowLegend: (show: boolean) => void
}

// A `jexl:` field checks no radio and lists a disabled row naming it:
// nothing here could write one back once a pick replaced it.
function customExpressionItems(field: string | undefined): MenuItem[] {
  return field !== undefined && isJexl(field)
    ? [{ label: 'Custom expression', disabled: true, onClick: () => {} }]
    : []
}

// Offered while a pick reaches the rows: with no facet, and where the facet
// would band a rows field rather than section the features in its place, which
// covers the one row written under a banding facet, whose picker is the only
// way back. Type is the default, None an explicit one row, and Attribute...
// any other field.
function rowsFieldMenuItems(self: MultiRowMenuModel): MenuItem[] {
  const current = self.rowsField
  return self.facet === undefined || self.facetWouldBand
    ? [
        {
          label: 'One row per',
          icon: TableRowsIcon,
          subMenu: [
            ...customExpressionItems(current),
            {
              label: 'None (one row)',
              type: 'radio',
              checked: current === '',
              onClick: () => {
                self.setRowsField('')
              },
            },
            {
              label: 'Type',
              type: 'radio',
              checked: current === DEFAULT_ROWS_FIELD,
              onClick: () => {
                self.setRowsField(DEFAULT_ROWS_FIELD)
              },
            },
            {
              label: 'Attribute...',
              type: 'radio',
              checked:
                current !== '' &&
                current !== DEFAULT_ROWS_FIELD &&
                !isJexl(current),
              keepMenuOpen: false,
              onClick: () => {
                self.openRowsFieldDialog()
              },
            },
          ],
        },
      ]
    : []
}

// Default, the file's own colors; Strand as the feature display offers it;
// an attribute picked from the features in view; and a solid color.
function colorByMenuItems(self: MultiRowMenuModel): MenuItem[] {
  return [
    colorByMenuItem({
      blocks: [
        {
          rows: [
            ...customExpressionItems(self.colorField),
            ...colorFieldMenuItems(self, [
              {
                label: 'Strand',
                field: STRAND_FIELD,
                checked: self.colorByMode === 'strand',
              },
            ]),
          ],
        },
      ],
    }),
  ]
}

/** The painting's own track menu rows, ahead of the mark display's, so Color by leads as on a feature track. */
export function multiRowMenuItems(self: MultiRowMenuModel): MenuItem[] {
  return [...colorByMenuItems(self), ...rowsFieldMenuItems(self)]
}
