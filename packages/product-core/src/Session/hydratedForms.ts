import {
  canonicalSpelling,
  getConfigurationSchemaMetadata,
  keyedWritesAt,
  writesWholeAt,
} from '@jbrowse/core/configuration'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { DisplayForms } from '@jbrowse/core/util'
import type { IAnyType } from '@jbrowse/mobx-state-tree'

// A track config snapshot, loosely typed.
export interface TrackSnapshot {
  trackId: string
  [key: string]: unknown
}

// An assembly config snapshot, loosely typed the same way: planWebExport diffs
// the whole object against its base assembly.
export interface AssemblySnapshot {
  name: string
  [key: string]: unknown
}

/** An assembly config as its own schema writes it back; see {@link hydratedTrackForm}. */
export type AssemblyForm = (conf: AssemblySnapshot) => AssemblySnapshot

/**
 * A track-config delta's `DisplayForms`, off each display type's schema. A
 * type no loaded plugin registers writes nothing whole and keeps its spelling.
 */
export function displayForms(pluginManager: PluginManager): DisplayForms {
  const schemaOf = (displayType: string): unknown =>
    pluginManager.displayTypes.has(displayType)
      ? pluginManager.getDisplayType(displayType).configSchema
      : undefined
  return {
    wholeAt: (displayType, path) => writesWholeAt(schemaOf(displayType), path),
    keyedAt: (displayType, path) => keyedWritesAt(schemaOf(displayType), path),
    canonical: (displayType, display) => {
      const meta = getConfigurationSchemaMetadata(schemaOf(displayType))
      return meta ? canonicalSpelling(meta, display) : display
    },
  }
}

function snapshotThrough<T>(schema: IAnyType, pluginManager: PluginManager) {
  return (conf: T) => getSnapshot<T>(schema.create(conf, { pluginManager }))
}

/**
 * A track config as its own schema writes it back: shorthand expanded, a stub
 * per compatible display injected, every slot at its default left out. A
 * track-config delta is only exact between two configs in this form, because a
 * member one has and the other lacks then means a reset rather than two
 * spellings of one config.
 */
export function hydratedTrackForm(pluginManager: PluginManager) {
  return snapshotThrough<TrackSnapshot>(
    pluginManager.pluggableConfigSchemaType('track'),
    pluginManager,
  )
}

export function hydratedAssemblyForm(
  pluginManager: PluginManager,
  assemblyConfigSchema: IAnyType,
): AssemblyForm {
  return snapshotThrough<AssemblySnapshot>(assemblyConfigSchema, pluginManager)
}
