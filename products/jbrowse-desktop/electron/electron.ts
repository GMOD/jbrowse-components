import path from 'node:path'

import { JBROWSE_PROTOCOL } from '@jbrowse/core/util/jbrowseProtocol'
import { autoUpdater as nativeAutoUpdater, app, dialog } from 'electron'
import pkg from 'electron-updater'

import { checkForUpdatesInBackground, setupAutoUpdater } from './autoUpdater.ts'
import { createCloseGuard, subscribeQuitSignals } from './closeGuard.ts'
import { createConnectAgentRequests } from './connectAgentRequests.ts'
import { registerContextMenu } from './contextMenu.ts'
import { registerDevToolsShortcuts } from './devToolsShortcuts.ts'
import { registerDownloadHandler } from './downloads.ts'
import { initializeFileSystem } from './fileSystemInit.ts'
import { registerAuthHandlers } from './ipc/authHandlers.ts'
import { ipcHandle, ipcSend } from './ipc/channels.ts'
import { registerFileHandlers } from './ipc/fileHandlers.ts'
import { registerGlobalPluginHandlers } from './ipc/globalPluginHandlers.ts'
import { registerPluginHandlers } from './ipc/pluginHandlers.ts'
import { registerQuickstartHandlers } from './ipc/quickstartHandlers.ts'
import { registerSessionHandlers } from './ipc/sessionHandlers.ts'
import { resolveLaunchMode } from './launchMode.ts'
import {
  findLaunchTarget,
  openFileTarget,
  protocolTarget,
  rendererArg,
  targetGate,
} from './launchTarget.ts'
import { describeLaunchLink } from './linkPrompt.ts'
import { macAppLocation } from './macAppLocation.ts'
import { startMcpBridge } from './mcp/bridge.ts'
import { mcpDisabled } from './mcp/disabled.ts'
import { socketPaths } from './mcp/socketPath.ts'
import { runMcpStdioServer } from './mcp/stdioServer.ts'
import { initializePaths } from './paths.ts'
import { logError } from './util.ts'
import {
  buildAppUrl,
  createMainWindow,
  installAppMenu,
  connectAgentSetup,
} from './window.ts'

import type { CloseGuard } from './closeGuard.ts'
import type { ArgvTarget, LaunchTarget } from './launchTarget.ts'
import type { BrowserWindow, WebContents } from 'electron'

const { autoUpdater } = pkg

// A rejection nobody handled left no trace at all: the main process has no
// terminal in a packaged app, so a menu item whose click handler rejected
// simply did nothing. Logging it is what makes the next one findable.
process.on('unhandledRejection', logError)

registerContextMenu()
registerDevToolsShortcuts()

const DEV_SERVER_URL = process.env.DEV_SERVER_URL

// Parsed once at launch; forwarded to every window/session load so a session
// reopened via second-instance keeps the same backend override.
const RENDERER_OVERRIDE = rendererArg(process.argv)

function showFatalError(title: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  const detail = error instanceof Error ? error.stack : undefined
  console.error(`${title}:`, error)
  dialog.showErrorBox(title, detail ? `${message}\n\n${detail}` : message)
  app.quit()
}

// Resolves to what should drive the first window: an argv argument (a file, or
// a jbrowse:// link on Windows/Linux), or the first 'open-file'/'open-url'
// event that fires before 'ready' (macOS delivers both that way on a cold
// launch). Resolves exactly once, when 'ready' fires.
//
// A file or link that cannot be opened does not settle it: a usable one
// arriving behind it (a browser that fires the handler twice, a second click)
// still opens, and the unusable one is reported only when nothing else turned
// up.
function getInitialTarget(): Promise<ArgvTarget | undefined> {
  return new Promise(resolve => {
    const gate = targetGate()
    const onOpenFile = (event: Electron.Event, filePath: string) => {
      event.preventDefault()
      const target = gate.offer(openFileTarget(filePath))
      if (target) {
        resolve(target)
      }
    }
    const onOpenUrl = (event: Electron.Event, url: string) => {
      event.preventDefault()
      const target = gate.offer(protocolTarget(url))
      if (target) {
        resolve(target)
      }
    }
    app.on('open-file', onOpenFile)
    app.on('open-url', onOpenUrl)
    void app.whenReady().then(() => {
      app.off('open-file', onOpenFile)
      app.off('open-url', onOpenUrl)
      resolve(
        gate.settle(findLaunchTarget(appArgv(process.argv), process.cwd())),
      )
    })
  })
}

// Navigate the window to a target. This is a page load: whatever the renderer
// had is gone, which is why ensureWindow only takes this route when there is
// nothing to lose.
function loadTarget(win: BrowserWindow, target: LaunchTarget) {
  win
    .loadURL(buildAppUrl(DEV_SERVER_URL, target, RENDERER_OVERRIDE).href)
    .catch(logError)
}

// Asked before the window closes, or another session opens, over one that did
// not reach the disk
async function confirmDiscard(parent: BrowserWindow, discardLabel: string) {
  if (parent.isMinimized()) {
    parent.restore()
  }
  const { response } = await dialog.showMessageBox(parent, {
    type: 'warning',
    buttons: ['Keep open', discardLabel],
    defaultId: 0,
    cancelId: 0,
    title: 'Session not saved',
    message: 'Your latest changes could not be saved',
    detail:
      'To keep them, stay here and use File → Session → Save session as... to save somewhere else.',
  })
  return response === 1
}

// A jbrowse:// link is handed to us by whatever web page wanted it opened, and
// acting on one replaces the open session with the one the link describes. So
// confirm the destination first, the way the paste-a-link dialog does in-app:
// this is the only consent point on the protocol route when the linked config
// declares no plugins (an untrusted plugin has its own prompt). A file argument
// is not gated — it only ever comes from the user's own machine (argv or an OS
// open-file).
//
// The config's origin leads, because the session is built on it. The page the
// link points at is no answer: any page can write a link to jbrowse.org whose
// config is its own. The link itself follows, shortened — see
// describeLaunchLink for why it cannot be shown whole.
async function confirmOpenLink(
  url: string,
  parent: BrowserWindow | null,
  sessionOpen: boolean,
) {
  const { configUrl, origin, displayUrl, refusal } = describeLaunchLink(url)
  const options = refusal
    ? {
        type: 'error' as const,
        buttons: ['OK'],
        defaultId: 0,
        cancelId: 0,
        title: 'Open JBrowse Web link',
        message: 'This link cannot be opened',
        detail: `${refusal}\n\n${displayUrl}`,
      }
    : {
        type: 'question' as const,
        buttons: ['Open', 'Cancel'],
        defaultId: 0,
        cancelId: 1,
        title: 'Open JBrowse Web link',
        message: origin
          ? `Open a new session from ${origin}?`
          : 'Open a new session from this link?',
        detail: `${configUrl ? `Config: ${configUrl}\n\n` : ''}${displayUrl}${sessionOpen ? '\n\nThis replaces the session you have open.' : ''}`,
      }
  // a macOS sheet on a minimized window, or a Windows dialog its minimized
  // owner hides, would ask a question nobody can see
  if (parent?.isMinimized()) {
    parent.restore()
  }
  parent?.focus()
  const { response } = await (parent
    ? dialog.showMessageBox(parent, options)
    : dialog.showMessageBox(options))
  return !refusal && response === 0
}

// What a second launch sends the running one about itself. Chromium hands the
// 'second-instance' event an argv with its switches moved ahead of everything
// else, so `--loc chr1:1-100` arrived as `--loc <app path> … chr1:1-100`; the
// launch's own argv, sent as the lock's data, keeps its order.
function forwardedLaunch(data: unknown) {
  return typeof data === 'object' &&
    data !== null &&
    'argv' in data &&
    'cwd' in data &&
    Array.isArray(data.argv) &&
    data.argv.every((a: unknown): a is string => typeof a === 'string') &&
    typeof data.cwd === 'string'
    ? { argv: data.argv, cwd: data.cwd }
    : undefined
}

// A dev run is the bare Electron binary with the app's path as its first
// argument, which is not one of the user's.
function appArgv(argv: readonly string[]) {
  return process.defaultApp ? argv.slice(1) : argv
}

// A launch named something to open and it could not be built, so the start
// screen is up with nothing on it; say why.
async function reportInvalidLaunch(
  message: string,
  parent: BrowserWindow | null,
) {
  console.error(`jbrowse-desktop: ${message}`)
  const options = {
    type: 'error' as const,
    message: 'JBrowse Desktop could not open what it was asked to',
    detail: message,
  }
  await (parent
    ? dialog.showMessageBox(parent, options)
    : dialog.showMessageBox(options))
}

// Tracks the single main window. Concurrent ensureWindow calls during creation
// share the in-flight promise; the 'closed' handler nulls both bindings
// together so the next call rebuilds the window.
//
// A window the user closes before its first page loads resolves to undefined:
// loadURL rejects with ERR_FAILED when its window goes, and at launch that
// rejection reached the fatal-error dialog. A load that fails with its window
// still up keeps that window rather than destroying it, since the last window
// going quits the app on Windows and Linux before the dialog can show.
function createWindowManager(closeGuard: CloseGuard) {
  let mainWindow: BrowserWindow | null = null
  let creating: Promise<BrowserWindow | undefined> | null = null
  let checkedForUpdates = false

  async function startCreate(target: LaunchTarget | undefined) {
    const { win, loaded } = createMainWindow(
      DEV_SERVER_URL,
      target,
      RENDERER_OVERRIDE,
    )
    // the rejection lands between the page's teardown and the window's, so it
    // is the page that says whether the window is going
    const { webContents } = win
    try {
      await loaded
    } catch (error) {
      // Clear the in-flight promise so a later ensureWindow can retry instead
      // of awaiting a permanently-rejected creating promise
      creating = null
      if (!webContents.isDestroyed()) {
        throw error
      }
    }
    const open = !webContents.isDestroyed()
    if (open) {
      mainWindow = win
      // Once per launch, after the first page has loaded so it does not compete
      // with it. A macOS Dock reopen builds another window, and a check per
      // window asked again about an update the user had just declined.
      if (!checkedForUpdates) {
        checkedForUpdates = true
        checkForUpdatesInBackground(autoUpdater)
      }
      // before the 'closed' handler below, so a close still gets held for the
      // session flush rather than racing the bookkeeping here
      closeGuard.register(win)
      win.on('closed', () => {
        mainWindow = null
        creating = null
      })
    }
    return open ? win : undefined
  }

  // Hand a target to a window that already exists.
  //
  // Navigating is a page load, and a page load is not a session close, so
  // nothing flushes: the autosave runs on a 1s debounce, and the last second of
  // edits went with the old page. The in-app route for this exact operation
  // (File -> Session -> "Open JBrowse Web link...") has always flushed first,
  // so an OS-delivered link and a pasted one did the same thing with different
  // amounts of data loss.
  //
  // So when the renderer has a session, ask *it* to do the swap — it flushes,
  // then replaces the plugin manager in place, which is the same code the menu
  // item runs. Two things fall out of that beyond the flush: no full reload of
  // the plugin graph, and a link that fails to load now leaves the session it
  // failed to replace still open, instead of having already navigated away from
  // it.
  //
  // With no session there is nothing to flush and no manager to swap, so the
  // navigating path stays — it is also the only one that works before the
  // renderer can answer at all, which is exactly when sessionOpen is false.
  function sendTarget(win: BrowserWindow, target: LaunchTarget) {
    if (closeGuard.sessionOpen) {
      ipcSend(win.webContents, 'openLaunchTarget', target)
    } else {
      loadTarget(win, target)
    }
  }

  async function ensureWindow(target?: LaunchTarget) {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore()
      }
      mainWindow.focus()
      if (target) {
        sendTarget(mainWindow, target)
      }
      return mainWindow
    }
    if (creating) {
      const win = await creating
      if (win && target) {
        sendTarget(win, target)
      }
      return win
    }
    creating = startCreate(target)
    return creating
  }

  return {
    ensureWindow,
    get current() {
      return mainWindow
    },
  }
}

function runApp() {
  const initialTarget = getInitialTarget()
  // registers its ipc handlers here, before 'ready', for the same reason the
  // app-level listeners below are registered before any await
  const closeGuard = createCloseGuard({
    onQuitting: subscribeQuitSignals(app, nativeAutoUpdater),
    quitApp: () => {
      app.quit()
    },
    confirmDiscard: window => confirmDiscard(window, 'Close without saving'),
  })
  const wm = createWindowManager(closeGuard)
  ipcHandle('confirmDiscard', () =>
    wm.current ? confirmDiscard(wm.current, 'Open without saving') : false,
  )

  // Every route that can carry a launch target funnels through here so a link
  // is confirmed exactly once, wherever it arrived from (cold launch, macOS
  // open-url, Windows/Linux second-instance). A declined link still yields a
  // window — the start screen if none exists yet — rather than opening the
  // linked session.
  async function openTarget(target: ArgvTarget | undefined) {
    if (target?.type === 'invalid') {
      await reportInvalidLaunch(
        target.message,
        (await wm.ensureWindow()) ?? null,
      )
    } else if (
      target?.type === 'link' &&
      !(await confirmOpenLink(target.url, wm.current, closeGuard.sessionOpen))
    ) {
      await wm.ensureWindow()
    } else {
      await wm.ensureWindow(target)
    }
  }

  // Claims the jbrowse:// scheme so an "open in Desktop" link resolves here.
  // An installed app is already registered by its packaging — Info.plist on
  // macOS (scripts/packaging/packager.ts), the NSIS installer on Windows, the
  // .desktop file on Linux — so this mainly covers a dev run, and re-asserts
  // the claim if another install took the scheme over. A dev run is the bare
  // Electron binary, which without the app's path as its argument registered
  // an Electron that opened its own welcome page for every link.
  if (process.defaultApp) {
    const appPath = process.argv[1]
    if (appPath) {
      app.setAsDefaultProtocolClient(JBROWSE_PROTOCOL, process.execPath, [
        path.resolve(appPath),
      ])
    }
  } else {
    app.setAsDefaultProtocolClient(JBROWSE_PROTOCOL)
  }

  // Chromium stops rendering a window another window fully covers: the
  // document reads hidden, ResizeObserver never delivers, and a view a spec
  // just created never measures its width. An agent driving the app over MCP
  // has its own window in front, so a two-second spec load took thirty behind
  // it, or never finished. Occlusion and the renderer's own backgrounding are
  // separate knobs, and an eval window behind others still left its views
  // `initializing` with only the first off, so both are. Off with the
  // endpoint, since the endpoint is what makes an unwatched window one that is
  // still in use.
  if (!mcpDisabled()) {
    app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
    app.commandLine.appendSwitch('disable-renderer-backgrounding')
  }

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  void app.whenReady().then(async () => {
    try {
      // app.getPath() is only reliable after 'ready'
      const paths = initializePaths()
      registerSessionHandlers(paths, () => wm.current)
      registerQuickstartHandlers(paths)
      registerFileHandlers(paths)
      registerGlobalPluginHandlers(paths)
      registerAuthHandlers()
      registerPluginHandlers()
      registerDownloadHandler()
      // why this app serves no MCP bridge, when it does not
      let mcpNotServing: string | undefined
      const connectAgentRequests = createConnectAgentRequests({
        ensureWindow: () => wm.ensureWindow(),
        push: (page: WebContents) => {
          ipcSend(page, 'connectAgentSetup', connectAgentSetup(mcpNotServing))
        },
      })
      const connectAgent = () => {
        connectAgentRequests.request().catch(logError)
      }
      // macOS's native menu and the renderer's Help menus both land here
      ipcHandle('showConnectAgent', connectAgent)
      ipcHandle('takeHeldConnectAgent', event =>
        connectAgentRequests.take(event.sender)
          ? connectAgentSetup(mcpNotServing)
          : undefined,
      )
      setupAutoUpdater({
        autoUpdater,
        logPath: paths.updateLogPath,
        getProgressBar: () => wm.current,
        appLocation:
          process.platform === 'darwin'
            ? {
                location: () => macAppLocation(process.execPath),
                moveToApplicationsFolder: () => app.moveToApplicationsFolder(),
              }
            : null,
      })
      installAppMenu(autoUpdater, connectAgent)
      // Register app-level event handlers before any await so a second-instance
      // launch or macOS open-file/open-url that fires during filesystem init is
      // not dropped for lack of a listener
      app.on(
        'second-instance',
        (_event, argv, workingDirectory, additionalData) => {
          // Windows/Linux hand a jbrowse:// link to the running instance here,
          // as an argv entry — the same path a file argument takes
          const launch = forwardedLaunch(additionalData) ?? {
            argv,
            cwd: workingDirectory,
          }
          openTarget(findLaunchTarget(appArgv(launch.argv), launch.cwd)).catch(
            logError,
          )
        },
      )
      app.on('open-file', (event, filePath) => {
        event.preventDefault()
        openTarget(openFileTarget(filePath)).catch(logError)
      })
      // macOS delivers a jbrowse:// link this way, whether or not the app is
      // already running
      app.on('open-url', (event, url) => {
        event.preventDefault()
        openTarget(protocolTarget(url)).catch(logError)
      })
      app.on('activate', () => {
        wm.ensureWindow().catch(logError)
      })

      // After the listeners above, and guarded: an optional control endpoint
      // must not be able to stop the app from starting. ensureSocketDir throws
      // on a socket directory this account does not exclusively own, and that
      // throw would otherwise reach the fatal-error dialog below with no window
      // ever opened — so it is kept for the "Connect an AI agent" dialog
      // instead. JBROWSE_DISABLE_MCP turns the endpoint off entirely, for
      // deployments that don't want a code-executing socket at all (shared
      // workstations, kiosk installs) — see electron/mcp/README.md for the
      // threat model the default accepts.
      if (!mcpDisabled()) {
        try {
          const stopMcpBridge = startMcpBridge({
            paths,
            appVersion: app.getVersion(),
            getWindow: () => wm.current,
            onNotServing: reason => {
              mcpNotServing = reason
            },
            openTarget: target => wm.ensureWindow(target),
          })
          app.on('will-quit', stopMcpBridge)
        } catch (e) {
          console.error('MCP bridge not started:', e)
          mcpNotServing = e instanceof Error ? e.message : String(e)
        }
      }

      await initializeFileSystem(paths)
      await openTarget(await initialTarget)
    } catch (error) {
      showFatalError('Failed to initialize application', error)
    }
  })
}

const launchMode = resolveLaunchMode(process.argv, app.getVersion(), () =>
  app.requestSingleInstanceLock({ argv: process.argv, cwd: process.cwd() }),
)
if (launchMode.type === 'info') {
  console.log(launchMode.output)
  app.exit(0)
} else if (launchMode.type === 'mcp') {
  app.dock?.hide()
  runMcpStdioServer({
    socketPaths: socketPaths(),
    version: app.getVersion(),
    onExit: () => {
      app.exit(0)
    },
  })
} else if (launchMode.type === 'run') {
  runApp()
} else {
  app.quit()
}
