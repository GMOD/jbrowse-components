import RpcMethodType from '@jbrowse/core/pluggableElementTypes/RpcMethodType'
import { isUriLocation } from '@jbrowse/core/util'
import { getFetcher } from '@jbrowse/core/util/io'
import {
  defaultIndexingPolicy,
  indexingLocation,
} from '@jbrowse/text-indexing-core'

import { indexTrack } from '../indexTrack.ts'

import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { IndexingPolicy, Track } from '@jbrowse/text-indexing-core'

// No `signal` and no `statusCallback`: both come from `RpcHandles`, which
// every method's args carry. Declaring the status one here narrowed it to
// `(message: string) => void` — a channel that cannot carry a determinate
// fraction, so the indexer could only ever say what it was doing and never how
// far in it was, on the one operation in the app that runs for minutes.
interface TextIndexRpcMethodArgs {
  /** the directory each track's index directory is made under */
  indexRoot: string
  policy?: IndexingPolicy
  track: Track
}

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    TextIndexRpcMethod: {
      args: TextIndexRpcMethodArgs
      /** the directory holding the track's `trix/` files */
      return: string
    }
  }
}

export class TextIndexRpcMethod extends RpcMethodType<'TextIndexRpcMethod'> {
  name = 'TextIndexRpcMethod' as const

  // The track's UriLocation reaches the worker carrying the sign-in it
  // needs, attached on the main thread as for any adapter's file, and
  // getFetcher builds the signed fetch from it
  async execute(args: RpcExecuteArgs<'TextIndexRpcMethod'>) {
    const { track, indexRoot, policy, signal, statusCallback } = args
    const location = indexingLocation(track)
    return indexTrack({
      track,
      indexRoot,
      policy: policy ?? defaultIndexingPolicy,
      statusCallback,
      signal,
      fetcher: isUriLocation(location)
        ? getFetcher(location, this.pluginManager)
        : undefined,
    })
  }
}
