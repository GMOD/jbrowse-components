import { pluginLabel, pluginName } from '@jbrowse/core/pluginDefinitions'
import { Switch, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import UnloadedPluginRow from './UnloadedPluginRow.tsx'

import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { SessionWithPermanentPlugins } from '@jbrowse/core/util/types'

// A plugin this browser keeps for every visit that no loaded plugin came from:
// switched off, skipped because safe mode is on, or shadowed by a config naming
// the same plugin. The switch is the half that makes safe mode actionable — a
// user with three installed finds the one that crashed the app without
// reinstalling the innocent two.
const UnloadedPermanentPlugin = observer(function UnloadedPermanentPlugin({
  session,
  entry,
}: {
  session: SessionWithPermanentPlugins
  entry: PluginDefinition & { disabled?: boolean }
}) {
  const name = pluginName(entry) ?? pluginLabel(entry)
  return (
    <UnloadedPluginRow
      entry={entry}
      toggle={
        <Tooltip
          title={entry.disabled ? 'Switched off' : 'Loaded on every visit'}
        >
          <Switch
            checked={!entry.disabled}
            slotProps={{ input: { 'aria-label': `Keep loading ${name}` } }}
            onChange={event => {
              session.setPermanentPluginDisabled(entry, !event.target.checked)
            }}
          />
        </Tooltip>
      }
      removeTitle="Stop keeping this plugin"
      removeTestIdPrefix="removeKeptPlugin"
      onRemove={() => {
        session.removePermanentPlugin(entry)
      }}
    />
  )
})

export default UnloadedPermanentPlugin
