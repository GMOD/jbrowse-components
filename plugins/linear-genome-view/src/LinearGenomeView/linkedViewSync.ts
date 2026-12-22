import { addDisposer, addMiddleware } from '@jbrowse/mobx-state-tree'

import type { LinearGenomeViewModel } from './model.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

const LINKED_ACTIONS = [
  'horizontalScroll',
  'zoomTo',
  'showTrack',
  'toggleTrack',
  'launchTrack',
  'launchToggleTrack',
  'hideTrack',
  'setTrackLabels',
  'setShowCenterLine',
] as const satisfies readonly (keyof LinearGenomeViewModel)[]

type LinkedAction = (typeof LINKED_ACTIONS)[number]

function isLinkedAction(name: string): name is LinkedAction {
  return (LINKED_ACTIONS as readonly string[]).includes(name)
}

interface LinkableViews {
  linkViews: boolean
  views: LinearGenomeViewModel[]
}

export function installLinkedViewSync(self: IStateTreeNode & LinkableViews) {
  addDisposer(
    self,
    addMiddleware(self, (call, next) => {
      next(call)
      const { name, args, context } = call
      if (call.type === 'action' && call.id === call.rootId && self.linkViews) {
        for (const view of self.views.filter(v => v !== context)) {
          if (isLinkedAction(name)) {
            const action = view[name] as (...a: unknown[]) => unknown
            void action(...args)
          } else if (name === 'slide') {
            // an animation still running from another row moves this one too,
            // which the new animation would take as its cue to stop
            view.cancelSlideAnimation()
          } else if (name === 'zoom') {
            view.cancelZoomAnimation()
          }
        }
      }
    }),
  )
}
