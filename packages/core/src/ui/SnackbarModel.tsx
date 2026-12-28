import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import { observable } from 'mobx'

import type { NotificationLevel, SnackAction } from '../util/types/index.ts'

export interface SnackbarProgress {
  /** 0 to 1; absent while the work has no fraction to report */
  fraction?: number
  /** what the work is doing now, under the message */
  detail?: string
}

export interface SnackbarMessage {
  message: string
  level?: NotificationLevel
  actions?: SnackAction[]
  /** present on a toast that tracks running work, drawn as a progress bar */
  progress?: SnackbarProgress
}

// an actionable toast (Undo) stacks, so each repeat keeps its own action; an
// error's Report action and a plain toast show the latest one instead
function replacesRepeat({ level, actions }: Omit<SnackbarMessage, 'message'>) {
  return level === 'error' || !actions?.length
}

export interface ErrorDialogState {
  error: unknown
  extra?: unknown
}

/**
 * #stateModel SnackbarModel
 * #category session
 * Adds notifications to a session: the snackbar messages on screen, and the
 * error shown in the stack-trace dialog.
 */
export default function SnackbarModel() {
  return types
    .model({})
    .volatile(() => ({
      /**
       * #volatile
       */
      snackbarMessages: observable.array<SnackbarMessage>(),
      /**
       * #volatile
       * the error currently shown in the stack-trace dialog. Kept off the
       * dialog queue so it can stack on top of an already-open dialog (e.g. the
       * one whose action raised the error) instead of waiting behind it
       */
      errorDialog: undefined as ErrorDialogState | undefined,
    }))
    .views(self => ({
      /**
       * #getter
       */
      get snackbarMessageSet() {
        return new Map(self.snackbarMessages.map(s => [s.message, s]))
      },
    }))
    .actions(self => {
      // A pending auto-dismiss would otherwise fire on a destroyed session, and
      // in node keeps the process alive for its five seconds.
      // keyed by message, as removal is: an identical toast notified again
      // restarts the clock rather than vanishing on the first one's timer
      const dismissTimers = new Map<string, ReturnType<typeof setTimeout>>()
      addDisposer(self, () => {
        for (const timer of dismissTimers.values()) {
          clearTimeout(timer)
        }
      })
      return {
        /**
         * #action
         */
        notify(
          message: string,
          level?: NotificationLevel,
          action?: SnackAction | SnackAction[],
        ) {
          const actions = action
            ? Array.isArray(action)
              ? action
              : [action]
            : undefined
          const entry = this.pushSnackbarMessage(message, level, actions)
          // A plain info/success toast auto-hides; an actionable one persists
          // until acted on or dismissed (5s is too short to read and click the
          // action, and warning/error already persist).
          if ((level === 'info' || level === 'success') && !actions?.length) {
            clearTimeout(dismissTimers.get(message))
            dismissTimers.set(
              message,
              setTimeout(() => {
                dismissTimers.delete(message)
                this.removeSnackbarEntry(entry)
              }, 5000),
            )
          }
        },

        /**
         * #action
         */
        notifyError(
          errorMessage: string,
          error?: unknown,
          extra?: unknown,
          action?: SnackAction,
        ) {
          const reportAction: SnackAction = {
            name: 'report',
            onClick: () => {
              this.setErrorDialog({ error: error ?? errorMessage, extra })
            },
          }
          const actions = action ? [reportAction, action] : [reportAction]
          this.pushSnackbarMessage(errorMessage, 'error', actions)
        },
        /**
         * #action
         */
        setErrorDialog(state: ErrorDialogState | undefined) {
          self.errorDialog = state
        },
        /**
         * #action
         */
        pushSnackbarMessage(
          message: string,
          level?: NotificationLevel,
          actions?: SnackAction[],
        ) {
          if (replacesRepeat({ level, actions })) {
            for (const old of self.snackbarMessages.filter(
              m => m.message === message && replacesRepeat(m),
            )) {
              self.snackbarMessages.remove(old)
            }
          }
          self.snackbarMessages.push({
            message,
            level,
            actions,
          })
          return self.snackbarMessages.at(-1)
        },
        /**
         * #action
         * A toast for work that runs for a while, which stays until
         * `removeSnackbarEntry` takes it down and draws the progress that
         * `setSnackbarProgress` reports. It goes under the toasts already
         * showing, so a notice is never hidden behind it.
         */
        notifyProgress(message: string, actions?: SnackAction[]) {
          self.snackbarMessages.unshift({
            message,
            level: 'info',
            actions,
            progress: {},
          })
          return self.snackbarMessages[0]!
        },
        /**
         * #action
         */
        setSnackbarProgress(
          entry: SnackbarMessage,
          progress: SnackbarProgress,
        ) {
          entry.progress = progress
        },
        /**
         * #action
         */
        popSnackbarMessage() {
          return self.snackbarMessages.pop()
        },
        /**
         * #action
         */
        removeSnackbarMessage(message: string) {
          const element = self.snackbarMessageSet.get(message)
          if (element !== undefined) {
            self.snackbarMessages.remove(element)
          }
        },
        /**
         * #action
         * removes this toast, not whichever toast last had its text
         */
        removeSnackbarEntry(entry: SnackbarMessage | undefined) {
          if (entry !== undefined) {
            self.snackbarMessages.remove(entry)
          }
        },
      }
    })
}
