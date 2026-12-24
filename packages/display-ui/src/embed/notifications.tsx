import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { observer } from 'mobx-react'

import type { SnackbarMessage } from '@jbrowse/core/ui/SnackbarModel'
import type React from 'react'

export interface NotificationsSession {
  snackbarMessages: readonly SnackbarMessage[]
  removeSnackbarEntry: (entry: SnackbarMessage | undefined) => unknown
  queueOfDialogs: readonly unknown[]
  removeActiveDialog: () => void
}

/**
 * Draws the two session channels a host with its own UI otherwise drops: the
 * latest of `session.snackbarMessages`, where a failed navigation, track launch
 * or config lands, and a line for each dialog JBrowse queued, which only a
 * Material host can open. A name search's picker is not one: it is
 * `view.searchPicker`, drawn by `SearchPicker`.
 *
 * `EmbedProvider` mounts one below its children. Pass it
 * `notifications={false}` to place this elsewhere or to draw the two queues
 * yourself.
 */
export const Notifications = observer(function Notifications({
  session,
  style,
}: {
  session: NotificationsSession
  style?: React.CSSProperties
}) {
  const palette = usePalette()
  const latest = session.snackbarMessages.at(-1)
  const queued = session.queueOfDialogs.length
  const row: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    padding: '4px 8px',
    fontSize: '0.8rem',
    colorScheme: palette.mode,
    color: palette.text.primary,
    background: `color-mix(in srgb, ${palette.text.primary} 8%, ${palette.background.paper})`,
  }
  return (
    <>
      {latest ? (
        <div
          role={latest.level === 'error' ? 'alert' : 'status'}
          data-testid="embed-notification"
          style={{ ...row, ...style }}
        >
          <span style={{ flex: 1, overflowWrap: 'anywhere' }}>
            {latest.message}
          </span>
          {latest.actions
            // 'report' opens the stack-trace dialog, which is Material
            ?.filter(action => action.name !== 'report')
            .map((action, i) => (
              <button
                // eslint-disable-next-line @eslint-react/no-array-index-key -- an action has no id, and its name may be an element
                key={i}
                type="button"
                onClick={() => {
                  action.onClick()
                  session.removeSnackbarEntry(latest)
                }}
              >
                {action.name}
              </button>
            ))}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              session.removeSnackbarEntry(latest)
            }}
          >
            ✕
          </button>
        </div>
      ) : null}
      {queued ? (
        <div
          role="status"
          data-testid="queued-dialog-notice"
          style={{ ...row, ...style }}
        >
          <span style={{ flex: 1 }}>
            JBrowse queued {queued} dialog{queued > 1 ? 's' : ''}, and this page
            draws none.
          </span>
          <button
            type="button"
            onClick={() => {
              session.removeActiveDialog()
            }}
          >
            Dismiss
          </button>
        </div>
      ) : null}
    </>
  )
})
