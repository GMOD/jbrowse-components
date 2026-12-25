import { types } from '@jbrowse/mobx-state-tree'

/**
 * #stateModel HoldsKeysMixin
 * #category root
 * Whether an embed answers its keyboard shortcuts, for a root that shares its
 * page with a host. The mounted component keeps it (`useHoldsKeys`).
 */
export function HoldsKeysMixin() {
  return types
    .model({})
    .volatile(() => ({
      /**
       * #volatile
       * true while the reader's last press or focus was inside the embed,
       * undefined before a component mounts
       */
      holdsKeys: undefined as boolean | undefined,
    }))
    .actions(self => ({
      /**
       * #action
       */
      setHoldsKeys(arg: boolean) {
        self.holdsKeys = arg
      },
    }))
}
