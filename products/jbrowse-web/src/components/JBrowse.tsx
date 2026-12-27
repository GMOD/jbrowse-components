import { Suspense, lazy, useEffect, useRef, useState } from 'react'

import {
  App,
  createJbApi,
  deleteQueryParams,
  drainPageErrors,
  readQueryParams,
  webFileDropRoutes,
} from '@jbrowse/app-core'
import { StyleThemeProvider } from '@jbrowse/core/ui/PaletteContext'
import { onSnapshot } from '@jbrowse/mobx-state-tree'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { observer } from 'mobx-react'

import { clearCrashedSession } from '../crashedSession.ts'
import { pointUrlAtSession } from '../createSessionLoader.ts'
import { rememberBootShell } from '../rememberBootShell.ts'
import { configForAdminSave } from '../resolveConfigPath.ts'
import { parseTour } from '../tour/tour.ts'
import BootFrameHold from './BootFrameHold.tsx'
import FileHandleRestoreBanner from './FileHandleRestoreBanner.tsx'
import ShareButton from './ShareButton.tsx'
import { adminServerErrorMessage } from './adminServerError.ts'

import type { WebRootModel } from '../rootModel/rootModel.ts'
import type { WebSessionModel } from '../sessionModel/index.ts'
import type PluginManager from '@jbrowse/core/PluginManager'

const TourPlayer = lazy(() => import('../tour/TourPlayer.tsx'))

const JBrowse = observer(function JBrowse({
  pluginManager,
  linkFailed = false,
}: {
  pluginManager: PluginManager
  /** the link's own session could not be read, so the default one is open */
  linkFailed?: boolean
}) {
  const [{ adminKey, adminServer, config: configPath }] = useState(() =>
    readQueryParams(['adminKey', 'adminServer', 'config']),
  )
  const { rootModel } = pluginManager
  const { error, jbrowse, session: s } = rootModel!
  const session = s as WebSessionModel
  const { id, theme, styleTheme } = session

  // the link stays in the address bar, so a refresh tries it again, until there
  // is work in the session it fell back to or another session opens
  const fallbackId = useRef(linkFailed ? id : undefined)
  const undoIdx = linkFailed ? (rootModel as WebRootModel).history.undoIdx : 0

  // Read once and taken out of the address bar: the session moves on as the
  // reader takes the steps, so a reload could not resume the route.
  const [tour, setTour] = useState(() => {
    const text = readQueryParams(['tour']).tour
    return text ? parseTour(text) : undefined
  })
  useEffect(() => {
    deleteQueryParams(['tour'])
  }, [])

  useEffect(() => {
    // opening a session writes to it too, so an entry in the history is the
    // reader's work only once they have clicked or typed
    const edited =
      undoIdx > 0 &&
      (!('userActivation' in navigator) ||
        navigator.userActivation.hasBeenActive)
    if (edited || id !== fallbackId.current) {
      fallbackId.current = undefined
      pointUrlAtSession(id)
    }
  }, [id, undoIdx])

  useEffect(() => {
    // This is "far enough to be called a successful boot". React runs a
    // parent's effects after its children's, so reaching here means the whole
    // app tree below rendered and committed without reaching the app-level
    // ErrorBoundary — the first moment that is true.
    //
    // Earlier is worthless: the plugin manager being built and the session
    // being applied are both points the crash we mark happens *after*, and
    // createPluginManager already catches its own throws into
    // pluginManagerError. Later (a timer, a first interaction) would leave the
    // offer standing over a boot that is plainly fine. Clearing at the first
    // success costs nothing even for a crash that arrives seconds in, or out of
    // a lazily-loaded view chunk that lands after this commit: the boundary
    // writes the marker again, always after this ran.
    clearCrashedSession()
    window.JBrowseRootModel = rootModel
    window.JBrowseSession = session
    // The same helper library desktop serves to MCP. It reads the session
    // through the plugin manager on every call rather than capturing the one
    // above, so it survives a session swap; reassigning here rather than
    // memoizing is what keeps it in step with the two globals beside it.
    window.jb = createJbApi(pluginManager, {
      reExports: () => import('../reExports.generated.ts'),
      pageErrors: drainPageErrors,
    })
    // the one channel a browser agent that only reads console output gets;
    // the DOM channel is the ai-instructions meta tag in index.html
    if (process.env.NODE_ENV !== 'test') {
      // eslint-disable-next-line no-console
      console.info(
        'window.jb drives this app programmatically — read jb.help, then orient with jb.sessionSummary()',
      )
    }
    // a fatal error unmounts this and the rootModel is destroyed a task later;
    // a global left pointing at it makes every reader, the error report dialog
    // included, throw on a dead tree
    return () => {
      window.JBrowseRootModel = undefined
      window.JBrowseSession = undefined
      window.jb = undefined
    }
  }, [id, pluginManager, rootModel, session])

  useEffect(() => {
    rememberBootShell(theme)
  }, [theme])

  useEffect(() => {
    return adminKey
      ? onSnapshot(jbrowse, async snapshot => {
          try {
            const response = await fetch(adminServer || '/updateConfig', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                adminKey,
                configPath,
                config: configForAdminSave(snapshot, configPath),
              }),
            })
            if (!response.ok) {
              throw new Error(
                adminServerErrorMessage(
                  response.status,
                  response.statusText,
                  await response.text(),
                ),
              )
            }
          } catch (e) {
            session.notify(`Admin server error: ${e}`)
          }
        })
      : undefined
  }, [jbrowse, session, adminKey, adminServer, configPath])

  if (error) {
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    throw error
  }

  return (
    <ThemeProvider theme={theme}>
      <StyleThemeProvider theme={styleTheme}>
        <CssBaseline />
        <BootFrameHold session={session} />
        <FileHandleRestoreBanner session={session} />
        {/* key={id} forces React to remount App when session changes (e.g.
          duplicate session) preventing stale references to old session views */}
        <App
          key={id}
          session={session}
          HeaderButtons={<ShareButton session={session} />}
          fileDrop={webFileDropRoutes(session)}
        />
        {tour ? (
          <Suspense fallback={null}>
            <TourPlayer
              tour={tour}
              onClose={() => {
                setTour(undefined)
              }}
            />
          </Suspense>
        ) : null}
      </StyleThemeProvider>
    </ThemeProvider>
  )
})

export default JBrowse
