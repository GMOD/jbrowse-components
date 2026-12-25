import { getSession, isSessionWithMultipleViews } from '@jbrowse/core/util'
import { isTextEntryFocused } from '@jbrowse/core/util/isTextEntryFocused'
import { addDisposer, getRoot } from '@jbrowse/mobx-state-tree'

import type { LinearGenomeViewModel } from './model.ts'
import type { KeyboardShortcut } from '@jbrowse/core/pluggableElementTypes'

interface LgvShortcut extends KeyboardShortcut {
  code: string
  shift?: boolean
  run: (self: LinearGenomeViewModel) => void
}

export const lgvKeyboardShortcuts: readonly LgvShortcut[] = [
  {
    keys: 'Ctrl/Cmd + ←',
    description: 'Pan left',
    code: 'ArrowLeft',
    run: self => {
      self.slide(-0.9)
    },
  },
  {
    keys: 'Ctrl/Cmd + →',
    description: 'Pan right',
    code: 'ArrowRight',
    run: self => {
      self.slide(0.9)
    },
  },
  {
    keys: 'Ctrl/Cmd + ↑',
    description: 'Zoom in',
    code: 'ArrowUp',
    run: self => {
      self.zoom(self.bpPerPx / 2)
    },
  },
  {
    keys: 'Ctrl/Cmd + ↓',
    description: 'Zoom out',
    code: 'ArrowDown',
    run: self => {
      self.zoom(self.bpPerPx * 2)
    },
  },
  {
    keys: 'Ctrl/Cmd + Shift + D',
    description: 'Highlight the region in view',
    code: 'KeyD',
    shift: true,
    run: self => {
      self.highlightCurrentRegion()
      getSession(self).notify('Region highlighted.', 'success')
    },
  },
  {
    keys: 'Ctrl/Cmd + Shift + M',
    description: 'Go to the newest highlight',
    code: 'KeyM',
    shift: true,
    run: self => {
      self.navigateNewestHighlight().catch((e: unknown) => {
        console.error(e)
        getSession(self).notifyError(`${e}`, e)
      })
    },
  },
]

// The only view answers before anything is clicked where the app owns the page:
// web and desktop, whose roots keep an undo history. An embed shares its page,
// so its root has `holdsKeys`, false once the reader presses outside it.
function takesShortcuts(self: LinearGenomeViewModel) {
  const root = getRoot<{ holdsKeys?: boolean }>(self)
  if (root.holdsKeys === false) {
    return false
  }
  const session = getSession(self)
  const { focusedViewId } = session
  return focusedViewId === undefined
    ? 'history' in root &&
        !('holdsKeys' in root) &&
        isSessionWithMultipleViews(session) &&
        session.views.length === 1 &&
        session.views[0]!.id === self.id
    : focusedViewId === self.id && bodyOnScreen(self)
}

// The focus stays on a view whose tab was switched away from. A view collapsed
// to its ruler draws no displays, so `effectiveBodyMounted` is false for it.
function bodyOnScreen(self: LinearGenomeViewModel) {
  return self.scalebarOnly ? self.bodyMounted : self.effectiveBodyMounted
}

export function setupKeyboardHandler(self: LinearGenomeViewModel) {
  if (typeof document === 'undefined') {
    return
  }
  function handler(e: KeyboardEvent) {
    if (
      (e.ctrlKey || e.metaKey) &&
      takesShortcuts(self) &&
      self.initialized &&
      !isTextEntryFocused()
    ) {
      const shortcut = lgvKeyboardShortcuts.find(
        s => s.code === e.code && (!s.shift || e.shiftKey),
      )
      if (shortcut) {
        e.preventDefault()
        shortcut.run(self)
      }
    }
  }
  document.addEventListener('keydown', handler)
  addDisposer(self, () => {
    document.removeEventListener('keydown', handler)
  })
}
