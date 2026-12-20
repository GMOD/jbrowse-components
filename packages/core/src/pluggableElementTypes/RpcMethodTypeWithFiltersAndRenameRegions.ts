import RpcMethodTypeWithRenameRegions from './RpcMethodTypeWithRenameRegions.ts'
import SerializableFilterChain from './renderers/util/serializableFilterChain.ts'

import type { Region } from '../util/index.ts'
import type { StatusCallback } from '../util/progress.ts'
import type { SerializedFilterChain } from './renderers/util/serializableFilterChain.ts'

// the subset of fields serializeArguments needs: `filters` plus the region
// renaming contract handled by the base class
interface FilterRenameArgs {
  sessionId: string
  regions?: Region[]
  adapterConfig: Record<string, unknown>
  filters?: SerializableFilterChain
}

/**
 * An RPC base that rebuilds a `filters` arg into a `SerializableFilterChain`
 * on the worker side.
 *
 * @deprecated Nothing in JBrowse uses it, and it stays published for plugins
 * that extend it. Send the filter as a plain `FieldPredicate[]` from a
 * `RpcMethodTypeWithRenameRegions` method and compile it once in `execute`
 * with `new SerializableFilterChain({ filters, jexl })`.
 */
export default abstract class RpcMethodTypeWithFiltersAndRenameRegions<
  MethodName extends string = string,
> extends RpcMethodTypeWithRenameRegions<MethodName> {
  async deserializeArguments<T>(
    // filters is `unknown` rather than SerializedFilterChain: callers' T types
    // it as the deserialized SerializableFilterChain, so a string[] intersection
    // would collapse to `never` and reject every call
    args: T & { filters?: unknown },
  ): Promise<T> {
    const l = await super.deserializeArguments(args)
    return {
      ...l,
      // on the wire filters is the serialized string[] (see serializeArguments),
      // even though T statically types it as the deserialized chain
      //
      // instanceof so a second pass is a no-op rather than reaching
      // `filters.map` on a chain — see deserializeArguments on the base
      filters:
        args.filters instanceof SerializableFilterChain
          ? args.filters
          : args.filters
            ? new SerializableFilterChain({
                filters: args.filters as SerializedFilterChain,
                jexl: this.pluginManager.jexl,
              })
            : undefined,
    }
  }

  async serializeArguments(
    args: FilterRenameArgs & {
      signal?: AbortSignal
      statusCallback?: StatusCallback
    },
  ) {
    // serialize the filter chain to its on-wire string[] form, then let the
    // base class rename region refNames and finish serialization
    return super.serializeArguments({
      ...args,
      filters: args.filters?.toJSON().filters,
    })
  }
}
