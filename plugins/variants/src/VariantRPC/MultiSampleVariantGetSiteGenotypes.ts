import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { RowSite, SiteGenotypesRead } from '../shared/siteGenotypes.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Region } from '@jbrowse/core/util'

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MultiSampleVariantGetSiteGenotypes: {
      args: {
        adapterConfig: Record<string, unknown>
        sites: RowSite[]
        // each site's first base, in `sites` order
        regions: Region[]
      }
      return: SiteGenotypesRead
    }
  }
}

export class MultiSampleVariantGetSiteGenotypes extends RpcMethodTypeWithRenameRegions<'MultiSampleVariantGetSiteGenotypes'> {
  name = 'MultiSampleVariantGetSiteGenotypes' as const

  async execute(args: RpcExecuteArgs<'MultiSampleVariantGetSiteGenotypes'>) {
    const adapter = await getFeatureAdapterOrThrow({
      ...args,
      pluginManager: this.pluginManager,
    })
    const { readSiteGenotypes } = await import('../shared/siteGenotypes.ts')
    return readSiteGenotypes(adapter, args.sites, args.regions, args)
  }
}
