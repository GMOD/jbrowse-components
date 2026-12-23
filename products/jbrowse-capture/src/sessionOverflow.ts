/**
 * How many CSS pixels of the session lie below the window: the most any
 * scrolling column holding a view overflows, less the empty room `ViewStack`
 * leaves below the last view. Serialized into the page.
 */
export function sessionOverflowInPage(): number {
  let most = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  )
  for (const container of document.querySelectorAll(
    '[data-testid^="view-container-"]',
  )) {
    for (let el = container.parentElement; el; el = el.parentElement) {
      const { overflowY } = getComputedStyle(el)
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight
      ) {
        const room =
          el
            .querySelector('[data-testid="view-stack-overscroll"]')
            ?.getBoundingClientRect().height ?? 0
        most = Math.max(
          most,
          Math.ceil(el.scrollHeight - room - el.clientHeight),
        )
        break
      }
    }
  }
  return most
}

/**
 * Turns off the fit that draws tracks shorter to keep them in the window, and
 * says whether it was on. Serialized into the page, which may be a release
 * without it.
 */
export function unfitTracksInPage(): boolean {
  const { JBrowseSession: session } = window as unknown as {
    JBrowseSession?: {
      getPreference?: (key: string) => unknown
      setPreferenceOverride?: (key: string, value: unknown) => void
    }
  }
  const on = session?.getPreference?.('fitTracksToWindow') === true
  if (on) {
    session.setPreferenceOverride?.('fitTracksToWindow', false)
  }
  return on
}
