import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import { respellRefNamesForAdapter } from './respellRefNames.ts'

import type { RenameRegionsArgs } from '@jbrowse/core/pluggableElementTypes/RpcMethodType'

/**
 * An alignments RPC that reads the region's reads under the display's
 * settings: the reference names they list or key by are respelled beside the
 * regions.
 */
export default abstract class AlignmentsReadsRpcMethod<
  MethodName extends string = string,
> extends RpcMethodTypeWithRenameRegions<MethodName> {
  protected override async renameRegions<T extends RenameRegionsArgs>(args: T) {
    return super.renameRegions(
      await respellRefNamesForAdapter(
        this.pluginManager.rootModel?.session?.assemblyManager,
        args,
      ),
    )
  }
}
