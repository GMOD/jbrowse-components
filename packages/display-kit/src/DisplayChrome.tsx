import { useChromeOverlayOverride } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import { ConfigProblemsCorner } from './ConfigProblemsIndicator.tsx'
import DisplayBackgroundProgress from './DisplayBackgroundProgress.tsx'
import DisplayChromeBase from './DisplayChromeBase.tsx'
import { DisplayContextMenu, isContextMenuHost } from './DisplayContextMenu.tsx'
import DisplayErrorBar from './DisplayErrorBar.tsx'
import DisplayLoadingOverlay from './DisplayLoadingOverlay.tsx'
import DisplayRenderErrorOverlay from './DisplayRenderErrorOverlay.tsx'
import TooLargeMessage from './TooLargeMessage.tsx'

import type { DisplayChromeBaseProps } from './DisplayChromeBase.tsx'
import type { DisplayChromeOverlays } from '@jbrowse/display-ui'
import type { RenderingBackend } from '@jbrowse/render-core/renderingBackendBase'

export type { AxisHost } from './axisHost.ts'
export type { ChromeModel } from './DisplayChromeBase.tsx'

// The MUI overlay set, and the only reason MUI is on a display's startup path;
// scripts/chromeBundleSizes.json holds what it costs. Module scope, so the
// object identity is stable across renders.
const muiOverlays: DisplayChromeOverlays = {
  RenderError: DisplayRenderErrorOverlay,
  TooLarge: TooLargeMessage,
  ErrorBar: DisplayErrorBar,
  Loading: DisplayLoadingOverlay,
  BackgroundProgress: DisplayBackgroundProgress,
}

// The context lives in `chromeOverlayContext.ts` and not here: this module
// binds the Material set above, so anything importing the provider from here
// would pull all of Material UI in on the way to asking for less of it.
function useChromeOverlays() {
  return useChromeOverlayOverride() ?? muiOverlays
}

/**
 * The chrome every in-tree GPU/Canvas2D display renders: `DisplayChromeBase`
 * with JBrowse's own MUI overlays bound in, unless a
 * `DisplayUIProvider` above it says otherwise, the display's
 * notice chip (`ConfigProblemsCorner`) in the corner every display shares, and
 * the right-click menu of a display composing `ContextMenuMixin`.
 *
 * All the behavior lives in `DisplayChromeBase` — see that file for the
 * `displayPhase` contract, the subtree-replacing terminal states, and the
 * canvas dispose/re-init lifecycle.
 */
const DisplayChrome = observer(function DisplayChrome<
  B extends RenderingBackend,
>(props: Omit<DisplayChromeBaseProps<B>, 'overlays'>) {
  const { children, model } = props
  return (
    <DisplayChromeBase {...props} overlays={useChromeOverlays()}>
      {handle => (
        <>
          {children(handle)}
          <ConfigProblemsCorner model={model} />
          {isContextMenuHost(model) ? (
            <DisplayContextMenu model={model} />
          ) : null}
        </>
      )}
    </DisplayChromeBase>
  )
})

export default DisplayChrome
