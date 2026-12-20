import type { MessageBoxOptions } from 'electron'

/**
 * A crashed renderer otherwise leaves a blank window with no way back: there is
 * no app menu on Windows and Linux, and Reload is a menu item only in an
 * unpackaged build. So the main window offers one.
 *
 * Reload goes to the start screen, not the page that crashed: reopening the
 * same session could crash the same way, and the start screen lists the
 * recent sessions and autosaves to pick it up from.
 *
 * The close guard and the MCP bridge listen for the same event; this changes
 * nothing they rely on. If something else loads a page first (the MCP open
 * tool, a jbrowse:// link) the question is moot and the dialog goes away.
 */
export function offerReloadOnCrash(
  win: Electron.BrowserWindow,
  {
    showMessageBox,
    reload,
    quit,
  }: {
    showMessageBox: (
      win: Electron.BrowserWindow,
      options: MessageBoxOptions,
    ) => Promise<{ response: number }>
    reload: () => void
    quit: () => void
  },
) {
  let asking: AbortController | undefined
  const stopAsking = () => {
    asking?.abort()
    asking = undefined
  }
  win.webContents.on('did-navigate', stopAsking)
  win.on('closed', stopAsking)

  win.webContents.on('render-process-gone', (_event, { reason, exitCode }) => {
    // clean-exit is a renderer that ended on purpose, nothing to recover
    if (reason === 'clean-exit' || asking || win.isDestroyed()) {
      return
    }
    const controller = new AbortController()
    asking = controller
    showMessageBox(win, {
      type: 'error',
      message: 'JBrowse stopped unexpectedly',
      detail: `The page crashed (${reason}, exit code ${exitCode}). Reload returns to the start screen, where your recent sessions and autosaves are.`,
      buttons: ['Reload', 'Quit'],
      defaultId: 0,
      cancelId: 0,
      signal: controller.signal,
    })
      .then(({ response }) => {
        if (controller.signal.aborted) {
          return
        }
        asking = undefined
        if (response === 1) {
          quit()
        } else if (!win.isDestroyed()) {
          reload()
        }
      })
      .catch((e: unknown) => {
        console.error(e)
      })
  })
}
