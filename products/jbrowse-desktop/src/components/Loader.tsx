import { Suspense, useMemo, useRef, useState } from 'react'

import { deleteQueryParams, useQueryParam } from '@jbrowse/app-core'
import { StyleThemeProvider } from '@jbrowse/core/ui/PaletteContext'
import { resolveStyleTheme } from '@jbrowse/core/ui/styleTheme'
import { createJBrowseThemeFromArgs } from '@jbrowse/core/ui/theme'
import { isDataCurrent } from '@jbrowse/core/util/isDataCurrent'
import { useEventCallback } from '@jbrowse/core/util/useEventCallback'
import { storedThemeArgs } from '@jbrowse/product-core'
import { setGpuOverride } from '@jbrowse/render-core/gpuDevice'
import { prewarmGraphics } from '@jbrowse/render-core/graphicsCapabilities'
import { CssBaseline, LinearProgress, ThemeProvider } from '@mui/material'
import { observer } from 'mobx-react'

import { invokeIpc } from '../ipc.ts'
import { useMcpRequests } from '../mcp/useMcpRequests.ts'
import { useIpc } from '../useIpc.ts'
import ConnectAgentHost from './ConnectAgentHost.tsx'
import { LazyJBrowse } from './LazyJBrowse.ts'
import { NotificationProvider } from './Notifications.tsx'
import { useNotifyError } from './NotifyContext.ts'
import SessionLoadingScreen from './SessionLoadingScreen.tsx'
import StartScreen from './StartScreen/StartScreen.tsx'
import {
  destroyPluginManager,
  loadPluginManager,
  openLaunchPlan,
  openSpecLink,
} from './StartScreen/util.tsx'
import { removeRecentAction } from './removeRecentAction.ts'
import { useLaunchTarget } from './useLaunchTarget.ts'
import { usePluginManagerLoad } from './usePluginManagerLoad.ts'
import { useSessionSwap } from './useSessionSwap.ts'

import type {
  LaunchPlanJson,
  LaunchTarget,
  McpReadyState,
} from '../../electron/ipc/channelTypes.ts'
import type { DesktopRootModel } from '../rootModel/rootModel.ts'
import type PluginManager from '@jbrowse/core/PluginManager'

setGpuOverride(new URLSearchParams(window.location.search).get('renderer'))
prewarmGraphics()

// The launch params are one-shot: once the session they name is built (or has
// failed to build) they have to leave the address bar, or the next read reopens
// it. Cleared together because at most one was ever set.
function clearTarget() {
  deleteQueryParams(['config', 'specLink', 'launchPlan', 'request'])
}

/** The open session could not be saved, so what was asked for did not open */
class UnsavedSessionError extends Error {}

function loadLaunchTarget(target: LaunchTarget) {
  return target.type === 'file'
    ? loadPluginManager(target.path)
    : target.type === 'link'
      ? openSpecLink(target.url)
      : openLaunchPlan(target.plan)
}

// PluginManager types `rootModel` as the generic state-tree node it is for every
// product; on desktop it is always this one, and this is the only place that
// narrowing is written down rather than restated at each of the reads below.
function desktopRootModel(pluginManager: PluginManager | undefined) {
  return pluginManager?.rootModel as DesktopRootModel | undefined
}

const LoaderContents = observer(function LoaderContents() {
  const [pluginManager, setPluginManager] = useState<PluginManager>()
  const [config] = useQueryParam('config')
  // a jbrowse:// link the main process resolved to a JBrowse Web url
  const [specLink] = useQueryParam('specLink')
  // files, a genome and a location named on the command line
  const [launchPlan] = useQueryParam('launchPlan')
  const [urlRequest] = useQueryParam('request')
  const notifyError = useNotifyError()

  // The installed manager, readable synchronously. Replacing one is a side
  // effect — it terminates RPC worker threads and destroys an MST tree — and
  // React may call a state updater more than once, so that work must not live
  // inside one. A ref rather than the `pluginManager` state because two loads
  // can resolve before a re-render, and the second must still see what the
  // first installed.
  const installedRef = useRef<PluginManager | undefined>(undefined)
  const [launchError, setLaunchError] =
    useState<McpReadyState['launchError']>(undefined)
  const [announcedRequest, setAnnouncedRequest] =
    useState<McpReadyState['request']>(undefined)

  // Install a manager, tearing down whatever it replaces so its worker pool and
  // autosave loop don't leak. undefined installs nothing, which is what
  // returning to the start screen wants.
  const replacePluginManager = useEventCallback((pm?: PluginManager) => {
    const previous = installedRef.current
    if (previous && previous !== pm) {
      destroyPluginManager(previous)
    }
    installedRef.current = pm
    setPluginManager(pm)
    // The main process holds the window's close only while there is a session
    // to flush, so this has to be told both ways round — including on the way
    // back to the start screen, or closing from there would wait for a flush
    // nothing is going to send.
    invokeIpc('setSessionOpen', Boolean(pm)).catch(console.error)
  })

  // Closing the window (title bar, Cmd+W, macOS Quit, the Exit menu item)
  // would take the last second of edits with it. Main asks; this answers, and
  // must answer even when the flush fails, or the close it is holding never
  // completes.
  useIpc('flushSessionForClose', () => {
    const rootModel = desktopRootModel(installedRef.current)
    Promise.resolve(rootModel?.flushSession() ?? true)
      .catch((e: unknown) => {
        console.error(e)
        return false
      })
      .then(saved => invokeIpc('sessionFlushed', saved))
      .catch(console.error)
  })

  // The open session's own file is behind it by up to the autosave's throttle,
  // and the session stays editable while the file loads, which takes seconds
  // where there are plugins to fetch. An edit made meanwhile, a second plugin
  // install say, is in the file by the time the load ends but not in what was
  // loaded, whose first autosave would write over it. So load again until
  // nothing was edited.
  const loadFile = useEventCallback(async (path: string) => {
    for (;;) {
      const open = desktopRootModel(installedRef.current)
      if (open?.sessionPath !== path) {
        return loadPluginManager(path)
      }
      const saving = open.flushSession()
      const saved = open.sessionToSave()
      if (!(await saving)) {
        throw new UnsavedSessionError(
          `The open session could not be saved, so ${path} was not reopened over it`,
        )
      }
      const loaded = await loadPluginManager(path)
      if (
        desktopRootModel(installedRef.current) !== open ||
        isDataCurrent(saved, open.sessionToSave())
      ) {
        return loaded
      }
      destroyPluginManager(loaded)
    }
  })

  const handleSetPluginManager = useEventCallback((pm: PluginManager) => {
    const rootModel = desktopRootModel(pm)
    // Both in-app routes to a session replacement go through the same swap the
    // pushed one does, so all three flush at the same moment — between the load
    // resolving and the install. Their menu items used to call flushSession
    // before invoking these, which left everything edited during the load unsaved
    // when replacePluginManager destroyed the old manager.
    //
    // Rejections are left to propagate: each caller has somewhere better to put
    // them than this does — the link dialog reports inline, and the file route's
    // menu item catches into the session's error reporter.
    rootModel?.setOpenNewSessionCallback(async (path: string) => {
      await swap(() => loadFile(path))
    })
    rootModel?.setOpenLinkCallback(async (link, signal) => {
      await swap(() => openSpecLink(link, signal))
    })
    rootModel?.setReturnToStartScreenCallback(() => {
      // or a link still loading would open over whatever is picked there
      cancelSwap()
      // "Return to start screen": tear down the manager and leave none, so its
      // RPC workers + autosave loop don't leak behind the start screen
      replacePluginManager(undefined)
    })

    replacePluginManager(pm)
    clearTarget()
  })

  // The start screen is only on screen while no session is, so a manager it
  // hands over once one is showing is a launch the user has already moved past:
  // a slow hub clicked before a recent session that opened first, or a pushed
  // link that beat it. Installing it would replace the session they are in.
  const installFromStartScreen = useEventCallback((pm: PluginManager) => {
    if (desktopRootModel(installedRef.current)?.session) {
      destroyPluginManager(pm)
    } else {
      handleSetPluginManager(pm)
    }
  })

  const installLaunch = useEventCallback(
    (pm: PluginManager, launchRequest?: string) => {
      handleSetPluginManager(pm)
      setAnnouncedRequest(launchRequest)
    },
  )

  const { swap, cancelSwap, swapping } = useSessionSwap({
    flush: useEventCallback(async (request?: string) => {
      const open = desktopRootModel(installedRef.current)
      const saved = (await open?.flushSession()) ?? true
      if (!saved && (request || !(await invokeIpc('confirmDiscard')))) {
        throw new UnsavedSessionError(
          'The open session could not be saved, so nothing was opened over it',
        )
      }
    }),
    onLoad: installLaunch,
  })

  // A launch that arrived while a session is already open (a jbrowse:// link, an
  // OS open-file, a second-instance argv). The only swap trigger with nowhere to
  // return a rejection to, so it reports its own.
  useLaunchTarget({
    swap,
    load: useEventCallback((target: LaunchTarget) =>
      target.type === 'file' ? loadFile(target.path) : loadLaunchTarget(target),
    ),
    onError: useEventCallback((e: unknown, target: LaunchTarget) => {
      // The session this failed to replace is still open and still on screen —
      // nothing was torn down — so this notifies rather than falling back to
      // the start screen the way the query-string route has to. Which is also
      // why the MCP bridge has to be told separately: nothing else about this
      // page changes, and `open` would poll out its whole deadline waiting for
      // a session that is not coming.
      setLaunchError({
        request: target.request,
        message: e instanceof Error ? e.message : String(e),
      })
      notifyError(
        e,
        target.type === 'file' && !(e instanceof UnsavedSessionError)
          ? removeRecentAction(target.path)
          : undefined,
      )
    }),
  })

  // What the main process asked this window to open, if anything. buildAppUrl
  // writes at most one of the params, so one load covers every route.
  const target = config ?? specLink ?? launchPlan

  useMcpRequests(
    () => installedRef.current,
    pluginManager?.rootModel?.session
      ? 'session'
      : target
        ? 'loading'
        : 'startScreen',
    launchError,
    announcedRequest,
  )

  const loadTarget = useEventCallback((source: string) =>
    loadLaunchTarget(
      config
        ? { type: 'file', path: source }
        : specLink
          ? { type: 'link', url: source }
          : { type: 'plan', plan: JSON.parse(source) as LaunchPlanJson },
    ),
  )

  const handleTargetError = useEventCallback((e: unknown) => {
    notifyError(e, config ? removeRecentAction(config) : undefined)
    setAnnouncedRequest(urlRequest)
    // fall back to the start screen so the user can pick another session
    clearTarget()
  })

  usePluginManagerLoad(
    target,
    loadTarget,
    useEventCallback((pm: PluginManager) => {
      installLaunch(pm, urlRequest)
    }),
    handleTargetError,
  )

  const loading = <SessionLoadingScreen fullscreen />

  return (
    <>
      {/* A launch pushed from the main process keeps the open session up while
      it loads, so this bar is the only sign the click did anything. Not a
      blocking overlay: the load can be a config fetch over a slow link, and the
      session underneath is still perfectly usable — and still autosaving, with
      the flush that precedes the swap taking whatever is edited meanwhile. */}
      {swapping ? (
        <LinearProgress
          aria-label="Opening link"
          sx={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            // over the app chrome, which is what it is reporting on
            zIndex: theme => theme.zIndex.tooltip,
          }}
        />
      ) : null}
      {pluginManager?.rootModel?.session ? (
        <Suspense fallback={loading}>
          <LazyJBrowse pluginManager={pluginManager} />
        </Suspense>
      ) : target ? (
        loading
      ) : (
        <StartScreen setPluginManager={installFromStartScreen} />
      )}
    </>
  )
})

const Loader = observer(function Loader() {
  const { theme, styleTheme } = useMemo(() => {
    const args = storedThemeArgs()
    return {
      theme: createJBrowseThemeFromArgs(args),
      styleTheme: resolveStyleTheme(args),
    }
  }, [])

  return (
    <ThemeProvider theme={theme}>
      <StyleThemeProvider theme={styleTheme}>
        <CssBaseline />
        <NotificationProvider>
          <LoaderContents />
          <ConnectAgentHost />
        </NotificationProvider>
      </StyleThemeProvider>
    </ThemeProvider>
  )
})

export default Loader
