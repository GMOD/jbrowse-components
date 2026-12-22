import { getSequenceAdapterConfig } from '../assemblyManager/getSequenceAdapterConfig.ts'

import type { StatusCallback } from './progress.ts'
import type { AbstractSessionModel } from './types/index.ts'

export async function fetchSeq({
  start,
  end,
  refName,
  assemblyName,
  session,
  signal,
  statusCallback,
}: {
  start: number
  end: number
  refName: string
  assemblyName: string
  session: AbstractSessionModel
  signal?: AbortSignal
  statusCallback?: StatusCallback
}) {
  const { rpcManager, assemblyManager } = session
  const assembly = await assemblyManager.requireAssembly(assemblyName)

  const sessionId = 'getSequence'
  const adapterConfig = getSequenceAdapterConfig(assembly)
  if (!adapterConfig) {
    throw new Error(`assembly ${assemblyName} has no sequence adapter`)
  }

  // Get the canonical refName, then translate to the sequence adapter refName
  // (in FASTA). These may differ when refNameAliases override.
  const canonicalRefName = assembly.getCanonicalRefName2(refName)
  const seqAdapterRefName = assembly.getSeqAdapterRefName(canonicalRefName)

  const seq = await rpcManager.call(sessionId, 'CoreGetSequence', {
    adapterConfig,
    region: {
      start,
      end,
      refName: seqAdapterRefName,
      assemblyName,
    },
    signal,
    statusCallback,
  })

  return seq ?? ''
}
