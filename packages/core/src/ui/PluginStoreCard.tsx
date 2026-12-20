import { useState } from 'react'

import AddIcon from '@mui/icons-material/Add'
import CheckIcon from '@mui/icons-material/Check'
import PersonIcon from '@mui/icons-material/Person'
import {
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Typography,
} from '@mui/material'
import { observer } from 'mobx-react'

import {
  installablePlugins,
  isPluginInstalled,
  resolvePlugin,
} from '../util/pluginStore.ts'
import { makeStyles } from '../util/tss-react/index.ts'
import { useFetchPlugins } from '../util/useFetchPlugins.ts'
import ErrorMessage from './ErrorBanner.tsx'
import ExternalLink from './ExternalLink.tsx'
import LoadingEllipses from './LoadingEllipses.tsx'

import type { PluginDefinition } from '../pluginDefinitions.ts'
import type { ResolvedPlugin } from '../util/pluginStore.ts'
import type { JBrowsePlugin } from '../util/types/index.ts'

const useStyles = makeStyles()({
  card: {
    margin: '0.5em',
  },
  bold: {
    fontWeight: 600,
  },
  dataField: {
    display: 'flex',
    alignItems: 'center',
  },
  mr: {
    marginRight: '0.5em',
  },
  tagRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.3em',
    marginTop: '0.5em',
  },
  tagFilters: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.3em',
    margin: '0.5em 0',
  },
  noMatches: {
    margin: '1em',
  },
})

/**
 * One plugin-store entry. Presentational, and shared by every surface that
 * installs from the store (the in-session plugin store widget, Desktop's global
 * plugins dialog) so all of them install the version `resolvePlugin` picked —
 * version-pinned, integrity-carrying, and refused when no published version
 * supports this JBrowse.
 */
const PluginStoreCard = observer(function PluginStoreCard({
  plugin,
  resolved,
  installed,
  disabled,
  onInstall,
}: {
  plugin: JBrowsePlugin
  resolved: ResolvedPlugin
  installed: boolean
  disabled?: boolean
  onInstall: (definition: PluginDefinition) => void
}) {
  const { classes } = useStyles()
  const { definition, compatible, supportedRanges, pluginVersion } = resolved
  const installable = compatible && definition !== undefined
  return (
    <Card variant="outlined" className={classes.card}>
      <CardContent>
        <Typography variant="h5">
          <ExternalLink href={`${plugin.location}#readme`}>
            {plugin.name}
            {pluginVersion ? ` (v${pluginVersion})` : ''}
          </ExternalLink>
        </Typography>
        <div className={classes.dataField}>
          <PersonIcon className={classes.mr} />
          <Typography>{plugin.authors.join(', ')}</Typography>
        </div>
        <Typography className={classes.bold}>Description:</Typography>
        <Typography>{plugin.description}</Typography>
        {plugin.tags?.length ? (
          <div className={classes.tagRow}>
            {plugin.tags.map(tag => (
              <Chip key={tag} label={tag} size="small" variant="outlined" />
            ))}
          </div>
        ) : null}
        {compatible ? null : (
          <Typography color="error">
            Not compatible with this version of JBrowse (requires JBrowse{' '}
            {supportedRanges.join(' or ')})
          </Typography>
        )}
      </CardContent>
      <CardActions>
        <Button
          variant="contained"
          data-testid={`installPlugin-${plugin.name}`}
          disabled={installed || disabled || !installable}
          startIcon={installed ? <CheckIcon /> : <AddIcon />}
          onClick={() => {
            if (definition !== undefined) {
              onInstall(definition)
            }
          }}
        >
          {installed ? 'Installed' : 'Install'}
        </Button>
      </CardActions>
    </Card>
  )
})

export default PluginStoreCard

/**
 * The text and tag filters over the store listing. The in-session store
 * widget's model is one, so its filters persist with the widget.
 */
export interface PluginStoreFilter {
  filterText: string
  selectedTags: Set<string>
  toggleTagFilter: (tag: string) => void
  clearTagFilters: () => void
}

/**
 * The store's installable plugins, narrowed by `filter`'s text and tags, as
 * install cards. Every surface that installs from the store shows this list;
 * what each keeps installed, and where, stays its own.
 */
export const AvailableStorePlugins = observer(function AvailableStorePlugins({
  version,
  installed,
  filter,
  onInstall,
}: {
  /** the running JBrowse, which picks each plugin's build */
  version: string
  installed: PluginDefinition[]
  filter: PluginStoreFilter
  /** gets the resolved definition, already named as the store names it */
  onInstall: (definition: PluginDefinition & { name: string }) => void
}) {
  const { classes } = useStyles()
  const { plugins, error } = useFetchPlugins()
  const { filterText, selectedTags } = filter
  if (error) {
    return <ErrorMessage error={error} />
  }
  if (!plugins) {
    return <LoadingEllipses />
  }
  // installablePlugins, not a bare filter: a plugin the core bundle already
  // vendors is dropped by the loader, so its card would read "Installed" for a
  // plugin that never loaded
  const textMatched = installablePlugins(plugins).filter(plugin =>
    plugin.name.toLowerCase().includes(filterText.toLowerCase()),
  )
  // Offer a tag if something surviving the text filter carries it, plus any tag
  // already selected — otherwise the last chip in a narrow result set vanishes
  // out from under the click that would have cleared it.
  const availableTags = [
    ...new Set([...textMatched.flatMap(p => p.tags ?? []), ...selectedTags]),
  ].sort()
  // AND, not OR: each tag added narrows the list, which is what makes combining
  // a setup tag with a topic tag ("plug-and-play" + "alignment") useful.
  const shown = textMatched.filter(plugin => {
    const tags = new Set(plugin.tags ?? [])
    return [...selectedTags].every(tag => tags.has(tag))
  })
  return (
    <>
      {availableTags.length > 0 && (
        <div className={classes.tagFilters}>
          {availableTags.map(tag => (
            <Chip
              key={tag}
              data-testid={`tagFilter-${tag}`}
              label={tag}
              size="small"
              color={selectedTags.has(tag) ? 'primary' : 'default'}
              variant={selectedTags.has(tag) ? 'filled' : 'outlined'}
              onClick={() => {
                filter.toggleTagFilter(tag)
              }}
            />
          ))}
          {selectedTags.size > 0 && (
            <Button
              size="small"
              onClick={() => {
                filter.clearTagFilters()
              }}
            >
              Clear tags
            </Button>
          )}
        </div>
      )}
      {shown.length > 0 ? (
        shown.map(plugin => (
          <AvailableStorePlugin
            key={plugin.name}
            plugin={plugin}
            version={version}
            installed={installed}
            onInstall={onInstall}
          />
        ))
      ) : (
        <Typography className={classes.noMatches}>
          {selectedTags.size > 0 || filterText
            ? 'No plugins match these filters.'
            : 'No plugins available.'}
        </Typography>
      )}
    </>
  )
})

const AvailableStorePlugin = observer(function AvailableStorePlugin({
  plugin,
  version,
  installed,
  onInstall,
}: {
  plugin: JBrowsePlugin
  version: string
  installed: PluginDefinition[]
  onInstall: (definition: PluginDefinition & { name: string }) => void
}) {
  // off once clicked: an install can take a moment to show in `installed`,
  // and a second click in that gap would add the plugin twice
  const [clicked, setClicked] = useState(false)
  // the build that matches this JBrowse, installed as that concrete
  // (version-pinned, integrity-carrying) definition rather than the raw store
  // entry; with no matching build the card shows, its Install button off
  const resolved = resolvePlugin(plugin, version)
  const isInstalled = isPluginInstalled(plugin, resolved, installed)
  if (clicked && isInstalled) {
    setClicked(false)
  }
  return (
    <PluginStoreCard
      plugin={plugin}
      resolved={resolved}
      installed={isInstalled}
      disabled={clicked}
      onInstall={definition => {
        // the store's name (the UMD global, e.g. "GWAS") is what the
        // definition must be installed under, not the runtime Plugin class
        // name: a nameless entry is one samePlugin() can only match by url
        onInstall({ ...definition, name: plugin.name })
        setClicked(true)
      }}
    />
  )
})
