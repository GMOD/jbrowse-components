import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { BrowserWindow, Menu, app, dialog, shell } from 'electron'

import { checkForUpdatesManually } from './autoUpdater.ts'
import { offerReloadOnCrash } from './crashRecovery.ts'
import { macAppLocation } from './macAppLocation.ts'
import {
  claudeCodeAddCommand,
  mcpClientConfigJson,
  mcpCommand,
} from './mcp/clientConfig.ts'
import { mcpDisabled } from './mcp/disabled.ts'
import { isAppUrl, isOAuthRedirect, isWebUrl } from './navigationGuard.ts'
import { logError } from './util.ts'
import windowStateKeeper from './windowStateKeeper.ts'

import type { Updater } from './autoUpdater.ts'
import type { ConnectAgentSetup } from './ipc/channelTypes.ts'
import type { LaunchTarget } from './launchTarget.ts'
import type { AuthWindowParams } from '@jbrowse/core/util/electronChannels'

const DEFAULT_WINDOW_WIDTH = 1400
const DEFAULT_WINDOW_HEIGHT = 800
const DEFAULT_DEV_SERVER_URL = 'http://localhost:3000'

// The renderer is told what to open through its own query string: `config` for
// a local session/config file, `specLink` for a JBrowse Web link that arrived
// over the jbrowse:// protocol. Both are read by the Loader on startup.
export function buildAppUrl(
  devServerUrl: string | undefined,
  target?: LaunchTarget,
  renderer?: string,
) {
  const url = app.isPackaged
    ? pathToFileURL(path.join(app.getAppPath(), 'index.html'))
    : new URL(devServerUrl ?? DEFAULT_DEV_SERVER_URL)
  if (target?.type === 'file') {
    url.searchParams.set('config', target.path)
  }
  if (target?.type === 'link') {
    url.searchParams.set('specLink', target.url)
  }
  if (target?.type === 'plan') {
    url.searchParams.set('launchPlan', JSON.stringify(target.plan))
  }
  if (target?.request) {
    url.searchParams.set('request', target.request)
  }
  if (renderer) {
    url.searchParams.set('renderer', renderer)
  }
  return url
}

// Hands a url the page supplied to the OS, but only a web one: openExternal on
// e.g. file:// would launch a local path in whatever app claims it.
function openExternal(url: string) {
  if (isWebUrl(url)) {
    shell.openExternal(url).catch(logError)
  } else {
    console.error(`Refusing to open non-web url externally: ${url}`)
  }
}

// The setup for this install, with the exact path the docs can only guess at
// per platform; the renderer's Connect an AI agent dialog shows it. A mac app
// run from the disk image or a translocated copy has an execPath that is gone
// once it quits, so the command would be too: that rides in notServing, which
// the dialog shows as a warning followed by "Relaunch JBrowse Desktop once that
// is fixed." A bridge that did not start is the bigger problem, so it wins.
export function connectAgentSetup(
  notServing: string | undefined,
): ConnectAgentSetup {
  const command = mcpCommand({
    execPath: process.execPath,
    env: process.env,
    packaged: app.isPackaged,
    mcpServerScript: path.join(app.getAppPath(), 'build/mcpServer.js'),
  })
  const transient =
    process.platform === 'darwin' &&
    app.isPackaged &&
    macAppLocation(process.execPath) === 'transient'
  return {
    version: app.getVersion(),
    disabledBy: mcpDisabled() ? process.env.JBROWSE_DISABLE_MCP : undefined,
    notServing:
      notServing ??
      (transient
        ? 'JBrowse is running from the disk image or a copy macOS has set aside, so the path below stops working once it quits. Move JBrowse 2 to the Applications folder and open it from there.'
        : undefined),
    clientConfigJson: mcpClientConfigJson(command),
    claudeCodeCommand: claudeCodeAddCommand(command),
  }
}

// A native menu on macOS alone; the other platforms use the renderer's menu bar.
export function installAppMenu(autoUpdater: Updater, connectAgent: () => void) {
  if (process.platform === 'darwin') {
    app.setAboutPanelOptions({
      applicationName: 'JBrowse 2',
      applicationVersion: app.getVersion(),
      copyright: 'Apache License 2.0',
      website: 'https://jbrowse.org',
    })
    Menu.setApplicationMenu(createMenu(autoUpdater, connectAgent))
  } else {
    Menu.setApplicationMenu(null)
  }
}

function createMenu(autoUpdater: Updater, connectAgent: () => void) {
  return Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        ...(app.isPackaged
          ? []
          : [{ role: 'reload' } as const, { role: 'forceReload' } as const]),
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
    {
      label: 'Help',
      role: 'help',
      submenu: [
        {
          label: 'Visit jbrowse.org',
          click: () => {
            shell.openExternal('https://jbrowse.org').catch(logError)
          },
        },
        {
          label: 'Documentation',
          click: () => {
            shell
              .openExternal(
                `https://jbrowse.org/jb2/docs/?v=${app.getVersion()}`,
              )
              .catch(logError)
          },
        },
        {
          label: 'Report an issue',
          click: () => {
            shell
              .openExternal(
                'https://github.com/GMOD/jbrowse-components/issues/new/choose',
              )
              .catch(logError)
          },
        },
        { type: 'separator' },
        {
          label: 'Connect an AI agent...',
          click: connectAgent,
        },
        { type: 'separator' },
        {
          label: 'Check for updates...',
          click: () => {
            checkForUpdatesManually(autoUpdater).catch(logError)
          },
        },
      ],
    },
  ])
}

// Returns the window with its first page still loading, so the caller can watch
// it close during that load.
export function createMainWindow(
  devServerUrl: string | undefined,
  initialTarget: LaunchTarget | undefined,
  renderer: string | undefined,
) {
  const mainWindowState = windowStateKeeper({
    defaultWidth: DEFAULT_WINDOW_WIDTH,
    defaultHeight: DEFAULT_WINDOW_HEIGHT,
  })

  const { x, y, width, height } = mainWindowState

  const mainWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    webPreferences: {
      webSecurity: false,
      nodeIntegration: true,
      nodeIntegrationInWorker: true,
      contextIsolation: false,
    },
  })

  mainWindowState.manage(mainWindow)

  const appUrl = buildAppUrl(devServerUrl, initialTarget, renderer)

  // Attached before loadURL: a page that calls window.open while still loading
  // would otherwise get Chromium's default behavior (a real BrowserWindow)
  // instead of the external browser.
  mainWindow.webContents.setWindowOpenHandler(edata => {
    openExternal(edata.url)
    return { action: 'deny' }
  })

  // This window has nodeIntegration, so any document it navigates to gets
  // require() and with it the user's machine. window.open is covered above, but
  // an in-place navigation (window.location = …, a plain link click) is a
  // separate path that Chromium would otherwise just follow. Send it to the
  // real browser instead — which is also the right answer for a link, since
  // navigating this window away would destroy the session in it.
  //
  // Programmatic loadURL from the main process does not emit will-navigate, so
  // this does not interfere with loadTarget opening a new session.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, appUrl.href)) {
      event.preventDefault()
      openExternal(url)
    }
  })

  offerReloadOnCrash(mainWindow, {
    showMessageBox: (win, options) => dialog.showMessageBox(win, options),
    reload: () => {
      mainWindow
        .loadURL(buildAppUrl(devServerUrl, undefined, renderer).href)
        .catch(logError)
    },
    quit: () => {
      app.quit()
    },
  })

  return { win: mainWindow, loaded: mainWindow.loadURL(appUrl.href) }
}

export function createAuthWindow(
  params: AuthWindowParams,
): Promise<string | undefined> {
  if (!isWebUrl(params.url)) {
    return Promise.reject(
      new Error(
        `Refusing to open a non-web login url for internet account ${params.internetAccountId}: ${params.url}`,
      ),
    )
  }
  const win = new BrowserWindow({
    width: 1000,
    height: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  win.loadURL(params.url).catch(logError)

  return new Promise(resolve => {
    const finishOnRedirect = (details: {
      url: string
      preventDefault: () => void
    }) => {
      if (isOAuthRedirect(details.url, params.data.redirect_uri)) {
        details.preventDefault()
        resolve(details.url)
        win.close()
      }
    }
    win.webContents.on('will-redirect', finishOnRedirect)
    // a provider that returns from a script or a link sends no redirect
    win.webContents.on('will-navigate', finishOnRedirect)
    win.on('closed', () => {
      resolve(undefined)
    })
  })
}
