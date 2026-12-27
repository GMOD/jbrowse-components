import { readConfObject } from '@jbrowse/core/configuration'
import { withAdapterSession } from '@jbrowse/core/data_adapters/adapterSessionRefcount'
import {
  adapterNamespaceNames,
  getConfAssemblyNamesOrNone,
  getConfRpcSessionId,
} from '@jbrowse/core/util/tracks'
import {
  getCoarseBpPerPxThreshold,
  regionsInAdapterNamespace,
  resolveLodTier,
} from '@jbrowse/synteny-core'

import type { MateDiscoveryResult } from './pickMatesForRegion.ts'
import type { AdapterSessionFreer } from '@jbrowse/core/data_adapters/adapterSessionRefcount'
import type { TrackConfigModel } from '@jbrowse/core/pluggableElementTypes/models'
import type {
  AssemblyHost,
  Region,
  RpcCaller,
  StatusCallback,
} from '@jbrowse/core/util'

export interface MateDiscoveryHost extends AssemblyHost {
  rpcManager: RpcCaller & AdapterSessionFreer
}

export type MateDiscovery = (
  signal: AbortSignal | undefined,
  statusCallback: StatusCallback | undefined,
) => Promise<MateDiscoveryResult>

// Which assemblies a region aligns to, and on which alignment each.
//
// Fetched straight from the track's adapter rather than read off a display: the
// launch is offered for any synteny track in the session, so there may be no
// display to read (and what a display holds is packed worker output keyed by
// feature index, while the panels need whole Features with their mate and
// CIGAR).
//
// The reduction to one alignment per mate assembly happens in the worker, beside
// the fetch — see executeDiscoverMates for why that side of the boundary.
//
// Both of the caller's handles travel with the RPC, and both for the same
// reason: a selection can be a whole chromosome, so the download+parse behind
// this is long enough to want stopping and long enough to want narrating. The
// signal is what makes closing the dialog abort the work rather than leave a
// worker grinding on a view nobody is waiting for; the callback is what turns
// the dialog's hardcoded "Finding assemblies that align to this region" into
// the phase actually running, with a bar where the adapter reports bytes.
//
// Declared on `MateDiscovery` rather than left for the RPC call to reach for,
// because the interface is what drops these — see PROGRESS_REPORTING.md, "A
// fetcher that declares no parameters is opted out, silently".
export function makeMateDiscovery({
  session,
  track,
  region,
  widthPx,
}: {
  // passed rather than reached for with getSession: `track` is a track *config*,
  // and a config node is not under the session in the state tree (a connection's
  // configs are not even under the config root), so getSession throws there
  session: MateDiscoveryHost
  track: TrackConfigModel
  region: Region
  // the width the panels open at, which with the region's span is the zoom the
  // tier is resolved against
  widthPx: number
}): MateDiscovery {
  return async (signal, statusCallback) => {
    const { rpcManager } = session
    const sessionId = getConfRpcSessionId(track)
    const adapterConfig = readConfObject(track, 'adapter')
    const trackAssemblyNames = getConfAssemblyNamesOrNone(track)
    // Spelled as the ADAPTER spells it, because that is the namespace the far
    // side runs in: the worker has no assembly manager, the adapter answers
    // only a region whose assembly it recognizes, and a mate's `assemblyName`
    // is whatever it resolved out of its own config. The view supplies an
    // alias of the same assembly often enough — `getSyntenyTracks` resolves
    // aliases to decide this track is launchable at all.
    const [anchor] = regionsInAdapterNamespace([region], {
      adapterConfig,
      trackAssemblyNames,
      assemblyManager: session.assemblyManager,
    })
    return withAdapterSession(rpcManager, sessionId, () =>
      rpcManager.call(sessionId, 'SyntenyDiscoverMates', {
        adapterConfig,
        regions: [anchor!],
        trackAssemblyNames: adapterNamespaceNames(
          adapterConfig,
          trackAssemblyNames,
        ),
        anchorAssembly: anchor!.assemblyName,
        lodTier: resolveLodTier({
          bpPerPx: (region.end - region.start) / widthPx,
          coarseBpPerPxThreshold: getCoarseBpPerPxThreshold({
            configuration: track,
          }),
          lodMode: 'auto',
          tierInfo: undefined,
        }),
        signal,
        statusCallback,
      }),
    )
  }
}
