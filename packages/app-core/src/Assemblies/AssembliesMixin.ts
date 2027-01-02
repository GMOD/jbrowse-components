import { readConfObject } from '@jbrowse/core/configuration'
import { editableConfig } from '@jbrowse/core/util'
import { recordStep } from '@jbrowse/core/util/TimeTraveller'
import { genbankTrackId } from '@jbrowse/core/util/assemblyConfigUtils'
import { getSnapshot, types } from '@jbrowse/mobx-state-tree'
import { asSession } from '@jbrowse/product-core'

import { AssemblyManager } from '../AssemblyManager/index.ts'

import type { AssemblyManagerSession } from '../AssemblyManager/types.ts'
import type {
  BaseAssemblyConfigModel,
  BaseAssemblyConfigSchema,
} from '@jbrowse/core/assemblyManager'
import type { AnyConfiguration } from '@jbrowse/core/configuration'
import type {
  SessionWithReferenceManagement,
  SessionWithSessionTracks,
} from '@jbrowse/product-core'

// the session this mixin is composed onto is the whole app session the manager
// is declared over; the mixin's own `self` is only the slice composed so far
function asAssemblyManagerSession(self: unknown) {
  return self as AssemblyManagerSession
}

/**
 * #stateModel AssembliesMixin
 * #category root
 *
 * Adds `sessionAssemblies` (admin-aware, persisted-with-session assemblies) and
 * `temporaryAssemblies` (used for ad-hoc read-vs-ref style assemblies).
 */
export function AssembliesMixin(
  assemblyConfigSchemasType: BaseAssemblyConfigSchema,
) {
  return types
    .model({
      /**
       * #property
       */
      sessionAssemblies: types.stripDefault(
        types.array(assemblyConfigSchemasType),
        [],
      ),
      /**
       * #property
       */
      temporaryAssemblies: types.stripDefault(
        types.array(assemblyConfigSchemasType),
        [],
      ),
    })
    .views(s => {
      const self = asSession(s)
      const assemblyConfsInScope = () => [
        ...self.jbrowse.assemblies,
        ...self.sessionAssemblies,
        ...self.temporaryAssemblies,
      ]
      return {
        /**
         * #getter
         * Every name and alias `findAssemblyConf` answers for, so a form can
         * refuse one before doing work under it.
         */
        get takenAssemblyNames(): string[] {
          return assemblyConfsInScope().flatMap(a => [a.name, ...a.aliases])
        },
        /**
         * #method
         * The assembly config whose name or one of whose aliases is `name`,
         * from any of the three arrays the assemblyManager draws on, or
         * undefined.
         *
         * One namespace, because the manager looks a name up across all three
         * and the first config with it wins: a second one would be listed and
         * never used. So each add path checks all three, not just the array it
         * pushes to. Aliases count too: a new assembly named `GRCh38` beside an `hg38`
         * aliased `GRCh38` would leave `get('GRCh38')` to array order.
         */
        findAssemblyConf(name: string): BaseAssemblyConfigModel | undefined {
          const confs = assemblyConfsInScope()
          return (
            confs.find(f => f.name === name) ??
            confs.find(f => f.aliases.includes(name))
          )
        },
        /**
         * #method
         * A session assembly is always the user's to change; one from the
         * config is only an admin's.
         */
        canEditAssembly(name: string) {
          return (
            self.adminMode || self.sessionAssemblies.some(a => a.name === name)
          )
        },
      }
    })
    .actions(s => {
      const self = asSession(s)
      return {
        /**
         * #action
         */
        addSessionAssembly(conf: AnyConfiguration) {
          const asm = self.findAssemblyConf(conf.name)
          if (asm) {
            console.warn(`Assembly ${conf.name} already exists`)
            return asm
          }
          const length = self.sessionAssemblies.push(conf)
          return self.sessionAssemblies[length - 1]
        },

        /**
         * #action
         */
        addAssembly(conf: AnyConfiguration) {
          // checked here rather than left to jbrowse.addAssemblyConf, which
          // sees only its own array: in admin mode the name still has to clear
          // the session-scoped arrays as well
          const asm = self.findAssemblyConf(conf.name)
          if (asm) {
            console.warn(`Assembly ${conf.name} already exists`)
            return
          }
          if (self.adminMode) {
            editableConfig(self).addAssemblyConf(conf)
          } else {
            this.addSessionAssembly(conf)
          }
        },

        /**
         * #action
         * Its sequence track is hidden first: the track's config is the
         * assembly's, so one left open would throw wherever it is read. The
         * feature track a GenBank file brought with its sequence goes with it.
         * One from the config goes as an undoable step, since the history
         * snapshots the session alone.
         */
        removeAssembly(name: string) {
          const session = self as typeof self &
            SessionWithReferenceManagement &
            Pick<SessionWithSessionTracks, 'deleteTrackConf'>
          const removeTracks = (trackId: string, featureTrackId?: string) => {
            session.dereferenceTrack(trackId, session.getReferring(trackId))
            if (featureTrackId) {
              session.deleteTrackConf({ trackId: featureTrackId })
            }
          }
          const own = self.sessionAssemblies.find(a => a.name === name)
          const { assemblies } = self.jbrowse
          const conf = assemblies.find(a => a.name === name)
          if (own) {
            removeTracks(own.sequence.trackId, genbankTrackId(own.sequence))
            this.removeSessionAssembly(name)
          } else if (conf && self.adminMode) {
            const { trackId } = conf.sequence
            const featureTrackId = genbankTrackId(conf.sequence)
            const { tracks } = self.jbrowse
            const trackIndex = tracks.findLastIndex(
              t => t.trackId === featureTrackId,
            )
            const featureTrack = tracks[trackIndex]
            const index = assemblies.indexOf(conf)
            const snapshot = getSnapshot<AnyConfiguration>(conf)
            recordStep(self.root, {
              redo: () => {
                removeTracks(trackId, featureTrackId)
                editableConfig(self).removeAssemblyConf(name)
              },
              undo: () => {
                // one of that name may have been added since
                if (!self.findAssemblyConf(name)) {
                  editableConfig(self).addAssemblyConf(snapshot, index)
                  if (featureTrack) {
                    editableConfig(self).addTrackConf(featureTrack, trackIndex)
                  }
                }
              },
            })
          }
        },

        /**
         * #action
         */
        removeSessionAssembly(assemblyName: string) {
          const elt = self.sessionAssemblies.find(a => a.name === assemblyName)
          if (elt) {
            self.sessionAssemblies.remove(elt)
          }
        },

        /**
         * #action
         * used for read vs ref type assemblies.
         */
        addTemporaryAssembly(conf: AnyConfiguration) {
          const asm = self.findAssemblyConf(conf.name)
          if (asm) {
            console.warn(`Assembly ${conf.name} already exists`)
            return asm
          }
          const length = self.temporaryAssemblies.push(conf)
          return self.temporaryAssemblies[length - 1]
        },

        /**
         * #action
         */
        removeTemporaryAssembly(name: string) {
          const elt = self.temporaryAssemblies.find(a => a.name === name)
          if (elt) {
            self.temporaryAssemblies.remove(elt)
          }
        },
      }
    })
    .views(s => {
      const self = asSession(s)
      return {
        /**
         * #getter
         * sessionAssemblies plus jbrowse config assemblies. Does not include
         * temporaryAssemblies; this is the list shown in the AssemblySelector
         * dropdown.
         */
        get assemblies(): BaseAssemblyConfigModel[] {
          return [...self.jbrowse.assemblies, ...self.sessionAssemblies]
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * names of the assemblies returned by the `assemblies` getter
       */
      get assemblyNames(): string[] {
        return self.assemblies.map(a => readConfObject(a, 'name'))
      },
    }))
    .actions(s => {
      const self = asSession(s)
      return {
        /**
         * #action
         * Opens the assembly manager on that assembly's editor
         */
        editAssembly(name: string) {
          self.queueDialog(onClose => [
            AssemblyManager,
            {
              session: asAssemblyManagerSession(self),
              onClose,
              editAssemblyName: name,
            },
          ])
        },
      }
    })
}
