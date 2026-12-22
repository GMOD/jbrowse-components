import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { createBaseTrackConfig } from '@jbrowse/core/pluggableElementTypes/models'
import { types } from '@jbrowse/mobx-state-tree'
import { linearWiggleDisplayConfigSchema } from '@jbrowse/plugin-wiggle'

import { gcWiggleConfigSchema } from './gcWiggleConfigSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

/**
 * #config GCContentTrack
 * GC content, or GC skew, of the assembly's sequence, computed as the view
 * moves by a `GCContentAdapter` and drawn by the wiggle display. The adapter
 * holds the op, the window and the step; the track menu's GC parameters
 * write them there. The reference sequence track's menu has "Add GC
 * content track", which makes one.
 *
 * #example
 * ```js
 * {
 *   type: 'GCContentTrack',
 *   trackId: 'gc',
 *   name: 'GC content',
 *   assemblyNames: ['hg38'],
 *   adapter: { type: 'GCContentAdapter' },
 * }
 * ```
 *
 * #example
 * GC skew over a small, overlapping sliding window for a smoother signal
 * (a `step` under the `window` overlaps the windows):
 * ```js
 * {
 *   type: 'GCContentTrack',
 *   trackId: 'gc_skew',
 *   name: 'GC skew',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'GCContentAdapter',
 *     op: 'skew',
 *     window: 50,
 *     step: 10,
 *   },
 * }
 * ```
 *
 * #example
 * Cumulative GC skew as a line in one color, since where the count crosses 0
 * marks nothing:
 * ```js
 * {
 *   type: 'GCContentTrack',
 *   trackId: 'gc_cumulative_skew',
 *   name: 'Cumulative GC skew',
 *   assemblyNames: ['hpylori'],
 *   adapter: { type: 'GCContentAdapter', op: 'cumulativeSkew' },
 *   displays: [
 *     {
 *       type: 'LinearWiggleDisplay',
 *       mark: { type: 'line', interpolate: 'linear' },
 *       encoding: { color: { value: '#0068d1' } },
 *     },
 *   ],
 * }
 * ```
 */
const configSchema = (pluginManager: PluginManager) =>
  ConfigurationSchema(
    'GCContentTrack',
    {
      /**
       * #slot
       * As on [every track](../basetrack#slot-displays), except that a
       * `LinearWiggleDisplay` entry defaults to `mark.extent: 'none'`.
       */
      displays: types.array(
        types.union(
          ...pluginManager
            .getDisplayElements()
            .map(d =>
              d.configSchema === linearWiggleDisplayConfigSchema
                ? gcWiggleConfigSchema
                : d.configSchema,
            ),
        ),
      ),
    },
    {
      /**
       * #baseConfiguration
       */
      baseConfiguration: createBaseTrackConfig(pluginManager),
    },
  )

export default configSchema
