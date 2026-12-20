import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import { adapterSpelledFilter } from './adapterSpelledFilter.ts'

import type { RenameRegionsArgs } from '@jbrowse/core/pluggableElementTypes/RpcMethodType'

/**
 * An alignments RPC that reads the region's reads under the display's read
 * filter: the filter's mate references are respelled in the file's spelling
 * beside the regions.
 */
export default abstract class AlignmentsReadsRpcMethod<
  MethodName extends string = string,
> extends RpcMethodTypeWithRenameRegions<MethodName> {
  protected override async renameRegions<T extends RenameRegionsArgs>(args: T) {
    return super.renameRegions(
      await adapterSpelledFilter(
        this.pluginManager.rootModel?.session?.assemblyManager,
        args,
      ),
    )
  }
}
