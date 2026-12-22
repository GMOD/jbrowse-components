import { ConfigurationSchema } from '../configuration/index.ts'
import { isPlainObject } from '../util/objectUtils.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

function legacyWorkerCount(drivers: unknown) {
  return ['WebWorkerRpcDriver', 'MainThreadRpcDriver']
    .map(name => (isPlainObject(drivers) ? drivers[name] : undefined))
    .map(driver => (isPlainObject(driver) ? driver.workerCount : undefined))
    .find(count => count !== undefined)
}

/**
 * #config RpcOptions
 * #category root
 * Chooses whether data fetching runs on the main thread or in web workers, and
 * how many workers to start. Found on the root config as `configuration.rpc`.
 */
const rpcConfigSchema = ConfigurationSchema(
  'RpcOptions',
  {
    /**
     * #slot
     * The RPC backend. Empty means "use the host application's
     * default": the web worker driver in web and desktop, and in an embedded
     * component whose host passed `makeWorkerInstance` (which falls back to the
     * main thread, with a console warning, when that worker cannot start); the
     * main thread otherwise. Every call in the session runs on the driver this
     * names; there is no per-track or per-call override.
     */
    defaultDriver: {
      type: 'string',
      description:
        'the RPC driver to run data fetching on: MainThreadRpcDriver or WebWorkerRpcDriver. Leave empty to use the default for this application',
      defaultValue: '',
      advanced: true,
    },
    /**
     * #slot
     * number of web workers to spawn for the web worker RPC driver. 0 lets
     * JBrowse pick based on hardware concurrency.
     */
    workerCount: {
      type: 'number',
      description:
        'The number of workers to use. If 0 (the default) JBrowse will decide how many workers to use.',
      defaultValue: 0,
      advanced: true,
    },
  },
  {
    closed: true,
    retired: {
      // v4's map of settings by driver name, of which a worker count survives
      drivers: (drivers: unknown) => {
        const workerCount = legacyWorkerCount(drivers)
        return workerCount === undefined ? {} : { workerCount }
      },
    },
  },
)

export interface RpcConfigModel extends Instance<typeof rpcConfigSchema> {}

export default rpcConfigSchema
