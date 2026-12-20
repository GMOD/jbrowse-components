import { lazy } from 'react'

import {
  holdsPlugin,
  pluginLabel,
  samePlugin,
} from '@jbrowse/core/pluginDefinitions'
import ClearableSearchField from '@jbrowse/core/ui/ClearableSearchField'
import { AvailableStorePlugins } from '@jbrowse/core/ui/PluginStoreCard'
import {
  editableConfig,
  getEnv,
  getSession,
  isElectron,
} from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { isSessionWithPermanentPlugins } from '@jbrowse/core/util/types'
import { useFetchPlugins } from '@jbrowse/core/util/useFetchPlugins'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { Accordion, AccordionSummary, Button, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import InstalledPluginsList from './InstalledPluginsList.tsx'
import PermanentPluginSafeModeAlert from './PermanentPluginSafeModeAlert.tsx'
import { addPluginTo, newPluginHome } from './util.ts'

import type { PluginStoreModel } from '../model.ts'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

// lazies
const AddCustomPluginDialog = lazy(
  () => import('@jbrowse/core/ui/AddCustomPluginDialog'),
)

const useStyles = makeStyles()(theme => ({
  adminBadge: {
    borderRadius: 3,
    backgroundColor: theme.palette.quaternary.main,
    padding: '1em',
    display: 'flex',
    alignContent: 'center',
  },
  customPluginButton: {
    margin: '1em auto',
    display: 'flex',
  },
  mr: {
    marginRight: '0.3em',
  },
  m: {
    margin: '1em',
  },
}))

const PluginStoreWidget = observer(function PluginStoreWidget({
  model,
}: {
  model: PluginStoreModel
}) {
  const { classes } = useStyles()
  const { plugins } = useFetchPlugins()
  const session = getSession(model)
  const { adminMode } = session
  const { pluginManager } = getEnv(model)

  return (
    <div>
      {isSessionWithPermanentPlugins(session) ? (
        <PermanentPluginSafeModeAlert session={session} />
      ) : null}
      {adminMode && (
        <>
          {!isElectron && (
            <div className={classes.adminBadge}>
              <InfoOutlinedIcon className={classes.mr} />
              <Typography>
                You are using the <code>admin-server</code>. Any changes you
                make will be saved to your configuration file. You also have the
                ability to add custom plugins that are not in the store.
              </Typography>
            </div>
          )}
          <Button
            className={classes.customPluginButton}
            variant="contained"
            onClick={() => {
              session.queueDialog(onClose => [
                AddCustomPluginDialog,
                {
                  onClose,
                  onAdd: (definition: PluginDefinition) => {
                    const config = editableConfig(session)
                    const installed =
                      pluginManager.runtimePluginDefinitions.some(
                        d =>
                          samePlugin(d, definition) &&
                          config.plugins.some(p => holdsPlugin(p, d)),
                      )
                    if (installed) {
                      session.notify(
                        `${pluginLabel(definition)} is already installed`,
                        'error',
                      )
                    } else {
                      config.addPlugin(definition)
                    }
                    return !installed
                  },
                },
              ])
            }}
          >
            Add custom plugin
          </Button>
        </>
      )}
      <ClearableSearchField
        fullWidth
        label="Filter plugins"
        value={model.filterText}
        onChange={text => {
          model.setFilterText(text)
        }}
      />
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h5">Installed plugins</Typography>
        </AccordionSummary>
        <div className={classes.m}>
          <InstalledPluginsList
            pluginManager={pluginManager}
            model={model}
            storePlugins={plugins}
          />
        </div>
      </Accordion>
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h5">Available plugins</Typography>
        </AccordionSummary>
        <AvailableStorePlugins
          version={session.version}
          installed={pluginManager.runtimePluginDefinitions}
          filter={model}
          onInstall={definition => {
            addPluginTo(session, newPluginHome(session), definition)
          }}
        />
      </Accordion>
    </div>
  )
})

export default PluginStoreWidget
