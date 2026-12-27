import { Suspense, lazy } from 'react'

import { observer } from 'mobx-react'

import JBrowse from './JBrowse.tsx'
import Loading from './Loading.tsx'

import type { SessionLoaderModel } from '../SessionLoader.ts'

const SessionTriaged = lazy(() => import('./SessionTriaged.tsx'))
const LoaderErrorBanner = lazy(() => import('./LoaderErrorBanner.tsx'))
const CrashedSessionBanner = lazy(() => import('./CrashedSessionBanner.tsx'))

const Renderer = observer(function Renderer({
  loader,
}: {
  loader: SessionLoaderModel
}) {
  const { configError, pluginManager, pluginManagerError, prompt } = loader
  const err = configError || pluginManagerError
  if (err) {
    // `data-app-error` is how @jbrowse/capture tells a failed load from a slow
    // one without waiting out its timeout
    return (
      <>
        <span hidden data-app-error={`${err}`} />
        <Suspense fallback={null}>
          <LoaderErrorBanner error={err} />
        </Suspense>
      </>
    )
  } else if (prompt) {
    return (
      <Suspense fallback={null}>
        {prompt.type === 'crashed' ? (
          <CrashedSessionBanner prompt={prompt} />
        ) : (
          <SessionTriaged prompt={prompt} />
        )}
      </Suspense>
    )
  } else if (pluginManager) {
    return (
      <JBrowse
        pluginManager={pluginManager}
        linkFailed={
          loader.link.type === 'imported' &&
          loader.sessionSource?.type === 'error'
        }
      />
    )
  } else {
    return <Loading />
  }
})

export default Renderer
