import { useState } from 'react'

import {
  pluginLabel,
  pluginName,
  vendoredPluginNames,
} from '@jbrowse/core/pluginDefinitions'
import { Dialog, ErrorMessage, LoadingEllipses } from '@jbrowse/core/ui'
import AddCustomPluginDialog from '@jbrowse/core/ui/AddCustomPluginDialog'
import ClearableSearchField from '@jbrowse/core/ui/ClearableSearchField'
import { AvailableStorePlugins } from '@jbrowse/core/ui/PluginStoreCard'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import DeleteIcon from '@mui/icons-material/Delete'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Accordion,
  AccordionSummary,
  Alert,
  Button,
  DialogContent,
  IconButton,
  List,
  ListItem,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material'
import { observer } from 'mobx-react'

import packageJSON from '../../../package.json' with { type: 'json' }
import { useGlobalPluginsState } from './useGlobalPluginsState.ts'

import type { GlobalPluginEntry } from './globalPlugins.ts'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { PluginStoreFilter } from '@jbrowse/core/ui/PluginStoreCard'

const useStyles = makeStyles()({
  section: {
    margin: '1em',
  },
  filter: {
    marginBottom: 8,
  },
  toolbar: {
    display: 'flex',
    gap: 8,
    margin: '1em 0',
  },
})

const InstalledGlobalPlugins = observer(function InstalledGlobalPlugins({
  plugins,
  filter,
  onRemove,
  onSetDisabled,
}: {
  plugins: GlobalPluginEntry[]
  filter: string
  onRemove: (index: number) => void
  onSetDisabled: (index: number, disabled: boolean) => void
}) {
  const { classes } = useStyles()
  const matching = plugins
    .map((plugin, index) => ({
      index,
      label: pluginLabel(plugin),
      disabled: Boolean(plugin.disabled),
      // installed by an older build that still offered it, and dropped by the
      // loader ever since: it reads as installed here and runs nowhere
      bundled: isBundled(plugin),
    }))
    .filter(({ label }) => label.toLowerCase().includes(filter.toLowerCase()))

  return (
    <div className={classes.section}>
      {plugins.length === 0 ? (
        <Typography>No global plugins installed</Typography>
      ) : matching.length === 0 ? (
        <Typography>No installed plugins match the filter</Typography>
      ) : (
        <List dense>
          {matching.map(({ index, label, disabled, bundled }) => (
            // keyed by position, which is also what the callbacks address: the
            // stored list is not deduped, so two entries can share a label
            <ListItem key={index}>
              <Tooltip
                title={
                  disabled
                    ? 'Load this plugin again'
                    : 'Stop loading this plugin, without removing it'
                }
              >
                <Switch
                  size="small"
                  edge="start"
                  checked={!disabled}
                  onChange={event => {
                    onSetDisabled(index, !event.target.checked)
                  }}
                  slotProps={{ input: { 'aria-label': `Enable ${label}` } }}
                />
              </Tooltip>
              <Tooltip title="Remove global plugin">
                <IconButton
                  onClick={() => {
                    onRemove(index)
                  }}
                >
                  <DeleteIcon />
                </IconButton>
              </Tooltip>
              <Typography color={disabled ? 'textDisabled' : undefined}>
                {label}
                {disabled ? ' — disabled' : ''}
                {bundled
                  ? ' — built into JBrowse Desktop, this entry is not loaded'
                  : ''}
              </Typography>
            </ListItem>
          ))}
        </List>
      )}
    </div>
  )
})

function isBundled(plugin: PluginDefinition) {
  const name = pluginName(plugin)
  return name !== undefined && vendoredPluginNames.has(name)
}

const GlobalPluginsDialog = observer(function GlobalPluginsDialog({
  onClose,
}: {
  onClose: () => void
}) {
  const { classes } = useStyles()
  const [filterText, setFilterText] = useState('')
  const [tagFilters, setTagFilters] = useState<string[]>([])
  const filter: PluginStoreFilter = {
    filterText,
    selectedTags: new Set(tagFilters),
    toggleTagFilter: tag => {
      setTagFilters(tags =>
        tags.includes(tag) ? tags.filter(t => t !== tag) : [...tags, tag],
      )
    },
    clearTagFilters: () => {
      setTagFilters([])
    },
  }
  const [showCustomDialog, setShowCustomDialog] = useState(false)
  const { plugins, loadError, saveError, add, remove, removeAll, setDisabled } =
    useGlobalPluginsState()

  return (
    <>
      <Dialog
        open
        onClose={() => {
          onClose()
        }}
        maxWidth="sm"
        fullWidth
        title="Global plugins"
      >
        <DialogContent>
          <Typography variant="body2" color="textSecondary" gutterBottom>
            These plugins load automatically in every session. One that crashes
            on load can be switched off here — which keeps it installed, so it
            can be switched back on — or removed outright; and the whole list
            can be skipped for one launch with &quot;Reload without global
            plugins&quot; in the start screen&apos;s Tools menu.
          </Typography>
          {loadError && !plugins ? <ErrorMessage error={loadError} /> : null}
          {saveError ? <ErrorMessage error={saveError} /> : null}
          {loadError && !plugins ? (
            // The list cannot be read, so there is nothing to edit and every
            // control below is hidden — which used to leave this dialog with no
            // way out of a corrupt globalPlugins.json at all, short of a factory
            // reset that also costs the user every session they have.
            <div className={classes.toolbar}>
              <Button
                variant="outlined"
                color="error"
                onClick={() => {
                  removeAll()
                }}
              >
                Reset the global plugin list
              </Button>
            </div>
          ) : null}
          {plugins ? (
            <>
              <div className={classes.toolbar}>
                <Button
                  variant="contained"
                  onClick={() => {
                    setShowCustomDialog(true)
                  }}
                >
                  Add custom plugin
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  disabled={plugins.length === 0}
                  onClick={() => {
                    removeAll()
                  }}
                >
                  Remove all
                </Button>
              </div>
              <ClearableSearchField
                fullWidth
                label="Filter plugins"
                value={filter.filterText}
                onChange={text => {
                  setFilterText(text)
                }}
                className={classes.filter}
              />
              <Accordion defaultExpanded>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="h6">Installed global plugins</Typography>
                </AccordionSummary>
                <InstalledGlobalPlugins
                  plugins={plugins}
                  filter={filter.filterText}
                  onRemove={remove}
                  onSetDisabled={setDisabled}
                />
              </Accordion>
              <Accordion defaultExpanded>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="h6">Available plugins</Typography>
                </AccordionSummary>
                <AvailableStorePlugins
                  version={packageJSON.version}
                  installed={plugins}
                  filter={filter}
                  onInstall={definition => {
                    // The store ref beside the pinned url is what lets this
                    // entry outlive the Desktop it was installed on: it
                    // resolves against the store for whatever version is
                    // running at the next launch, and falls back to the url
                    // when the store cannot be reached.
                    add({ ...definition, storePlugin: definition.name })
                  }}
                />
              </Accordion>
              <Alert severity="info">
                Changes take effect the next time a session is opened.
              </Alert>
            </>
          ) : loadError ? null : (
            <LoadingEllipses />
          )}
        </DialogContent>
      </Dialog>
      {showCustomDialog ? (
        <AddCustomPluginDialog
          onClose={() => {
            setShowCustomDialog(false)
          }}
          onAdd={definition => {
            add(definition)
            return true
          }}
        />
      ) : null}
    </>
  )
})

export default GlobalPluginsDialog
