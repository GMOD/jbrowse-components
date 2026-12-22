import { getSequenceAdapterConfig } from '@jbrowse/core/assemblyManager/assembly'
import { assembleLocString, getSession } from '@jbrowse/core/util'

import type { StatusCallback } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export async function fetchSequence(
  model: IAnyStateTreeNode,
  regions: Region[],
  opts: { signal?: AbortSignal; statusCallback?: StatusCallback } = {},
) {
  const session = getSession(model)
  const assemblyNames = new Set(regions.map(r => r.assemblyName))
  if (assemblyNames.size > 1) {
    throw new Error(
      'not able to fetch sequences from multiple assemblies currently',
    )
  }
  const { rpcManager, assemblyManager } = session
  const assemblyName = regions[0]?.assemblyName
  if (!assemblyName) {
    throw new Error('no assemblyName found on the selected region')
  }
  const assembly = assemblyManager.get(assemblyName)
  if (!assembly) {
    throw new Error(`assembly ${assemblyName} not found`)
  }
  const adapterConfig = getSequenceAdapterConfig(assembly)
  if (!adapterConfig) {
    throw new Error(
      `assembly ${assemblyName} has no resolved configuration, so its sequence adapter cannot be read`,
    )
  }

  // one call per region: a multi-region fetch loses order and drops missing regions
  return Promise.all(
    regions.map(async region => {
      const [feature] = await rpcManager.call(
        'getSequence',
        'CoreGetFeatures',
        {
          adapterConfig,
          regions: [region],
          ...opts,
        },
      )
      if (!feature) {
        throw new Error(
          `no sequence found for ${assembleLocString(region)} in assembly ${assemblyName}`,
        )
      }
      return feature
    }),
  )
}
