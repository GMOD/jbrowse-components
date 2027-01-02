import { lazy } from 'react'

import SubmitDialog from '@jbrowse/core/ui/SubmitDialog'
import { getDialogHost } from '@jbrowse/core/util'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'
import type React from 'react'

// display models import this module for `queueSolidColorDialog`
const ColorPicker = lazy(() => import('@jbrowse/core/ui/ColorPicker'))

/**
 * Color by's Solid color... picker: `label`'s color, with `children` as the
 * display's further pickers, and a note where the color object holds an
 * expression a pick would replace.
 */
const SolidColorDialog = observer(function SolidColorDialog({
  label,
  color,
  written,
  onChange,
  onReset,
  handleClose,
  children,
}: {
  label: string
  color: string
  written: string | undefined
  onChange: (color: string) => void
  onReset: () => void
  handleClose: () => void
  children?: React.ReactNode
}) {
  return (
    <SubmitDialog
      open
      title="Set colors"
      submitText="Close"
      onCancel={handleClose}
      onSubmit={handleClose}
      onReset={onReset}
    >
      <Typography>{label}</Typography>
      {written !== undefined && isJexl(written) ? (
        <Typography variant="body2" color="textSecondary">
          Picking a color replaces the track&apos;s expression{' '}
          <code>{written}</code>
        </Typography>
      ) : null}
      <ColorPicker color={color} onChange={onChange} />
      {children}
    </SubmitDialog>
  )
})

export default SolidColorDialog

/**
 * The body of a display's `openSolidColorDialog`: the picker on `color`,
 * writing each pick through `setColor` and Reset as `setColor(undefined)`.
 */
export function queueSolidColorDialog(
  self: IAnyStateTreeNode,
  {
    label,
    color,
    written,
    setColor,
  }: {
    label: string
    color: string
    written: string | undefined
    setColor: (color: string | undefined) => void
  },
) {
  getDialogHost(self).queueDialog(handleClose => [
    SolidColorDialog,
    {
      label,
      color,
      written,
      onChange: (c: string) => {
        setColor(c)
      },
      onReset: () => {
        setColor(undefined)
      },
      handleClose,
    },
  ])
}
