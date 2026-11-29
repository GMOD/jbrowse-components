import { pluginLabel, pluginName } from '@jbrowse/core/pluginDefinitions'
import DeleteIcon from '@mui/icons-material/Delete'
import { IconButton, ListItem, Tooltip, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { ReactNode } from 'react'

// Removing takes no confirmation, unlike uninstalling a loaded plugin: nothing
// in this session is using it, so there is nothing the click can break.
const UnloadedPluginRow = observer(function UnloadedPluginRow({
  entry,
  toggle,
  removeTitle,
  removeTestIdPrefix,
  onRemove,
}: {
  entry: PluginDefinition
  toggle?: ReactNode
  removeTitle: string
  removeTestIdPrefix: string
  onRemove: () => void
}) {
  const name = pluginName(entry) ?? pluginLabel(entry)
  return (
    <ListItem disableGutters>
      {toggle}
      <Tooltip title={pluginLabel(entry)}>
        <Typography style={{ flexGrow: 1, overflowWrap: 'anywhere' }}>
          {name}
        </Typography>
      </Tooltip>
      <Tooltip title={removeTitle}>
        <IconButton
          data-testid={`${removeTestIdPrefix}-${name}`}
          onClick={onRemove}
        >
          <DeleteIcon />
        </IconButton>
      </Tooltip>
    </ListItem>
  )
})

export default UnloadedPluginRow
