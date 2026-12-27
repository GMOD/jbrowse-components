---
title: RPC and worker system
description: How to register and call RPC methods that run in web workers
guide_category: Core concepts
---

For a plugin that has work to do off the UI thread, such as parsing a file or
packing arrays to draw. Subclass `RpcMethodType` with an `execute()`, register
it with `addRpcMethod` in your plugin's `install()`, and call it with
`rpcManager.call(sessionId, name, args)`.

## The RPC lifecycle

<Figure caption="serializeArguments() and deserializeReturn() at the two crossings. statusCallback stays on the main thread, and a side channel reports progress to it." src="/img/rpc_lifecycle.png" />

`serializeArguments` and `deserializeReturn` are yours to override. The
serialize step is where refNames are renamed, which is why a method taking a
region extends [a renaming base](#renaming-regions).

A `sessionId` is pinned to one worker, so adapter caches stay warm across calls
from the same session.

## Implementing an RPC method

`GetScoreData` from
[`example-plugins/score-example`](/docs/developer_guides/plotting_features) gets
the adapter, fetches, and packs the result into typed arrays:

<!-- include: example-plugins/score-example/src/ScoreRPC/GetScoreData.ts -->

```ts
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegion from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegion'
import { rpcResult } from '@jbrowse/core/util/librpc'
import {
  encodeFeatures,
  encodedChannelTransferables,
} from '@jbrowse/core/util/markEncoding'

import type { GetScoreDataArgs, ScoreRegionData } from './rpcTypes.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'

// Registering the name here is what types `rpcManager.call(…, 'GetScoreData', …)`
// at every call site: the args are checked and the return type is inferred. A
// name with no entry is a compile error.
declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    GetScoreData: {
      args: GetScoreDataArgs
      return: ScoreRegionData
      // wrapped in rpcResult so postMessage transfers its buffers
      transferables: true
    }
  }
}

// The base renames `region.refName` from the assembly's spelling (`chr1`) to the
// file's (`1`) before the worker sees it; on plain RpcMethodType a file that
// spells its chromosomes another way would come back empty.
export default class GetScoreData extends RpcMethodTypeWithRenameRegion<'GetScoreData'> {
  name = 'GetScoreData' as const

  async execute(args: RpcExecuteArgs<'GetScoreData'>) {
    const {
      sessionId,
      adapterConfig,
      region,
      scoreColumn,
      signal,
      statusCallback,
    } = args
    const dataAdapter = await getFeatureAdapterOrThrow({
      pluginManager: this.pluginManager,
      sessionId,
      adapterConfig,
    })
    // statusCallback arrives as an ordinary function: the caller's never
    // crossed the boundary, the RPC layer replaced it with a side channel and
    // rebuilt one here. Hand it to whatever does the slow work rather than only
    // bracketing that work, so the message tracks the download.
    statusCallback?.('Fetching features')
    const features = await dataAdapter.getFeaturesArray(region, {
      signal,
      statusCallback,
    })
    // The encoder is the packer: one walk reads `scoreColumn` as `y`, skips a
    // feature with no finite score, and ships the dense arrays with their
    // extremes. The lane list is what the shape reads — `y` here; a display
    // that hovers through a Flatbush adds `index`. A packer of your own is for
    // a payload the encoder's channels cannot say.
    const encoded = encodeFeatures(features, { y: scoreColumn }, ['y'], {
      jexl: this.pluginManager.jexl,
    })
    return rpcResult(encoded, encodedChannelTransferables(encoded))
  }
}
```

### Renaming regions

A `Region` names its chromosome as the _assembly_ does, and the file may use
another name (`chr1` vs `1`). A method on plain `RpcMethodType` sends the
assembly's name, and the file answers with nothing. Extend the base that matches
your arguments:

- **`RpcMethodTypeWithRenameRegion`** for a single `region`, as above.
- **`RpcMethodTypeWithRenameRegions`** for a `regions` array, as
  `CoreGetFeatures` does.

The base is one override of `serializeArguments`. To change the arguments
further, override it again and call `super`:

<!-- include: packages/core/src/pluggableElementTypes/RpcMethodTypeWithRenameRegions.ts -->

```ts
import RpcMethodType from './RpcMethodType.ts'

import type { RenameRegionsArgs } from './RpcMethodType.ts'

// Base for RPC methods whose serialize step just maps region refNames into the
// data adapter's naming scheme. Subclasses inherit region renaming;
// override serializeArguments only to add extra transforms, calling super to
// keep the renaming.
export default abstract class RpcMethodTypeWithRenameRegions<
  MethodName extends string = string,
> extends RpcMethodType<MethodName> {
  async serializeArguments<T extends RenameRegionsArgs>(args: T) {
    return super.serializeArguments(await this.renameRegions(args))
  }
}
```

To send a filter, pass a plain `FieldPredicate[]` and compile it once in
`execute` with `new SerializableFilterChain({ filters, jexl })`.
`RpcMethodTypeWithFiltersAndRenameRegions` is deprecated.

### Returning ArrayBuffers zero-copy

Wrap the result with `rpcResult` to transfer its `ArrayBuffer`s instead of
copying them. The second argument lists the buffers, and `transferableBuffers`
collects them from the objects you name. It takes the typed arrays directly on
each object, so name a nested object too:

<!-- include: plugins/maf/src/LinearMafGetAlignmentDataRpc/executeMafAlignmentData.ts#zeroCopy -->

```ts
const regionData: MafWireRegionData = {
  ...packed,
  coverage,
  refSampleId,
  unmatchedSources,
}
const result: LinearMafGetAlignmentDataResult = {
  samples,
  treeNewick,
  samplesCanonical: hasConfiguredSamples,
  sampleWarnings,
  regionData,
  bytes,
}
// the transfer list, rpcResult's second arg: these buffers are moved to the
// main thread, not structured-cloned. Every one is freshly allocated in this
// RPC (the packer's arena and columns, the coverage packers), and the
// dictionaries (`sampleIds`, `refNames`) and `refSampleId` clone.
const transfer = transferableBuffers([regionData, regionData.coverage])
return rpcResult(result, transfer)
```

When the call allocated every typed array in the result,
`rpcResultWithArrayBuffers(result)` does both steps, looking one level into
nested objects (`{ depth: 2 }` for two).

A transferred buffer has zero length in the worker afterwards. Leave out any
buffer the worker keeps, such as a cached array or a shared empty one, or the
next call that returns it fails.

## Registering the method

`addRpcMethod` takes a factory, called once on the main thread and once in each
worker:

<!-- include: example-plugins/score-example/src/ScoreRPC/index.ts -->

```ts
import GetScoreData from './GetScoreData.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function ScoreRPCF(pluginManager: PluginManager) {
  pluginManager.addRpcMethod(() => new GetScoreData(pluginManager))
}
```

Call that from your plugin's `install()`:

<!-- include: example-plugins/score-example/src/index.ts -->

```ts
import Plugin from '@jbrowse/core/Plugin'

import LinearScoreDisplayF from './LinearScoreDisplay/index.ts'
import ScoreFeaturePanelF from './ScoreFeaturePanel/index.tsx'
import ScoreRPCF from './ScoreRPC/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default class ScoreExamplePlugin extends Plugin {
  name = 'ScoreExamplePlugin'

  install(pluginManager: PluginManager) {
    LinearScoreDisplayF(pluginManager)
    ScoreRPCF(pluginManager)
    ScoreFeaturePanelF(pluginManager)
  }
}
```

## Calling from the main thread

A one-off call, such as from a dialog a display opens, where `model` is the
display:

```ts
import { getConf } from '@jbrowse/core/configuration'
import { getContainingTrack, getSession } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'

const { rpcManager } = getSession(model)
const scores = await rpcManager.call(getRpcSessionId(model), 'GetScoreData', {
  adapterConfig: getConf(getContainingTrack(model), 'adapter'),
  region,
  scoreColumn: 'score',
  signal,
  statusCallback,
})
```

Every method accepts `signal` and `statusCallback`, so leave those and
`sessionId` out of your method's registry entry.

A display fetching by region hands its call to `fetchEachRegion`, which handles
cancellation and progress.
[](/docs/developer_guides/data_fetching#implementing-fetchneeded) shows it.

## What can cross the worker boundary

Arguments and results are copied with the [Structured Clone Algorithm][sca]:

- `string`, `number`, `boolean`, `null`, `undefined`
- `ArrayBuffer` and typed arrays
- `File`, `Blob`
- plain objects and arrays of these
- `Map`, `Set`, `Date`, `RegExp`

These do not cross:

- functions, except `statusCallback`
- MST model nodes and observables; send `getSnapshot(node)`

### Status callbacks

`statusCallback` stays on the main thread. The worker gets a function that
reports back to it. Pass it down to whatever does the slow work, as
`GetScoreData` passes it to `getFeaturesArray`, so the message follows the
download.

## Type-registering your method

The `declare module '@jbrowse/core/rpc/RpcRegistry'` block in `GetScoreData`
types every call to the method, through `rpcManager.call` and `ctx.callRpc`.
Without it the call is a compile error saying there is no `RpcRegistry` entry
for that name.

A method another plugin registers is typed where that plugin exports the
method's argument type and your code imports it, as a type import of
`MultiSampleVariantGetSourcesArgs` from `@jbrowse/plugin-variants` does.

For one that exports none, write the name as `'MarkGetRowSources' as string`,
which leaves its arguments unchecked and its return `unknown`.

## Worker count and configuration

By default the pool leaves one core for the UI and stops at five workers:
`clamp(hardwareConcurrency - 1, 1, 5)`. Set
[`workerCount`](/docs/config/rpcoptions#slot-workercount) to fix a number, where
`0` means the default:

```json
{
  "configuration": {
    "rpc": {
      "defaultDriver": "WebWorkerRpcDriver",
      "workerCount": 4
    }
  }
}
```

## See also

- [](/docs/developer_guides/dataflow)
- [](/docs/developer_guides/data_fetching)
- [](/docs/developer_guides/creating_gpu_display)
- [](/docs/developer_guides/creating_adapter)
- [](/docs/developer_guides/refname_aliasing)
- [PROGRESS_REPORTING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/PROGRESS_REPORTING.md)
  — what the `statusCallback` above feeds: determinate bars, aggregation across
  concurrent fetches, and cancel

[sca]:
  https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm
