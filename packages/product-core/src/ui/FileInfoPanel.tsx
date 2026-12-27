import Attributes from '@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail/Attributes'
import BaseCard from '@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail/BaseCard'
import { readConfObject } from '@jbrowse/core/configuration'
import { withAdapterSession } from '@jbrowse/core/data_adapters/adapterSessionRefcount'
import { ErrorBanner, LoadingEllipses } from '@jbrowse/core/ui'
import { statusProgressLabel } from '@jbrowse/core/util'
import {
  getConfAssemblyNamesOrNone,
  getConfRpcSessionId,
} from '@jbrowse/core/util/tracks'
import { useFetch } from '@jbrowse/core/util/useFetch'
import { observer } from 'mobx-react'

import type { AboutPanelProps } from '@jbrowse/core/ui/aboutPanels'

type FileInfo = Record<string, unknown> | string

const FileInfoPanel = observer(function FileInfoPanel({
  config,
  session,
}: AboutPanelProps) {
  const { rpcManager } = session
  const adapterConfig = readConfObject(config, 'adapter')
  const sessionId = getConfRpcSessionId(config)
  // named so a reference-reading adapter resolves to the instance the track's
  // own requests built, not a spare one
  const [assemblyName] = getConfAssemblyNamesOrNone(config)

  const {
    data: info,
    error,
    isLoading,
    status,
    mutate,
  } = useFetch(
    ['CoreGetInfo', sessionId] as const,
    // reading a header can mean walking a v8 .hic's norm-vector index or a
    // multi-megabyte VCF header, so it gets both handles: closing the About
    // dialog stops it, and the wait says what it is
    (_name, _sessionId, signal, statusCallback) =>
      withAdapterSession(
        rpcManager,
        sessionId,
        async () =>
          (await rpcManager.call(sessionId, 'CoreGetInfo', {
            adapterConfig,
            assemblyName,
            signal,
            statusCallback,
          })) as FileInfo,
      ),
  )

  const details =
    typeof info === 'string'
      ? {
          header: `<pre>${info
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')}</pre>`,
        }
      : (info ?? {})

  // `BaseFeatureDataAdapter.getHeader` returns null unless an adapter overrides
  // it, and `CoreGetInfo` returns null outright for anything that isn't a
  // feature adapter — so most tracks reached this with nothing to say and got a
  // FILE INFO heading with blank space under it. A panel with no content is not
  // a panel
  const empty = Object.values(details).every(v => v == null)
  if (!error && !isLoading && empty) {
    return null
  }

  return (
    <BaseCard title="File info">
      {error ? (
        <ErrorBanner error={error} onReset={mutate} />
      ) : isLoading ? (
        <LoadingEllipses
          message={statusProgressLabel(status) || 'Loading file data'}
        />
      ) : (
        <Attributes attributes={details} />
      )}
    </BaseCard>
  )
})

export default FileInfoPanel
