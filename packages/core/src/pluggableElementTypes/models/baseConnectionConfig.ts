import { ConfigurationSchema } from '../../configuration/index.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config BaseConnection
 * Holds a connection's name and the assemblies its tracks belong to. Every
 * connection type has these slots.
 *
 * #gotcha JBrowse fetches the hub's track list when the connection loads and
 * holds it in memory, and does **not** write it into a saved or shared session.
 * The session stores only the tracks you open or edit (under
 * `connectionTrackConfigs`, keyed by `trackId`) and a JBrowse 2 hub's search
 * indexes, so a shared session stays small even for a very large hub.
 */

const BaseConnectionConfig = ConfigurationSchema(
  'BaseConnection',
  {
    /**
     * #slot
     */
    name: {
      type: 'string',
      defaultValue: 'nameOfConnection',
      description: 'a unique name for this connection',
    },
    /**
     * #slot
     */
    assemblyNames: {
      type: 'stringArray',
      defaultValue: [],
      description: 'optional list of the genomes to load from this connection',
    },
  },
  {
    explicitlyTyped: true,
    /**
     * #identifier
     */
    explicitIdentifier: 'connectionId',
  },
)

export default BaseConnectionConfig
export type BaseConnectionConfigSchema = typeof BaseConnectionConfig
export type BaseConnectionConfigModel = Instance<BaseConnectionConfigSchema>

/**
 * A live connection config of any connection type, its other members a raw
 * `unknown`. Not `PluggableConfigNode &`: a second node brand in the
 * intersection widens every slot read back to `any`.
 */
export type BaseConnectionConfigNode = BaseConnectionConfigModel & {
  readonly [key: string]: unknown
}
