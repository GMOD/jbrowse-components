import type { Page } from 'puppeteer'

// Both tooltip kinds: JBrowse's BaseTooltip, which portals with an inline
// z-index of 100000 (MUI menus use 1300, so a context menu stays), and MUI's own
// `title` tooltips.
const TOOLTIPS = 'div[style*="z-index: 100000"], .MuiTooltip-popper'

/** Whether a tooltip with something in it is on screen. */
export function tooltipShown(page: Page) {
  return page.evaluate(
    selector =>
      [...document.querySelectorAll(selector)].some(
        // no rects for a display:none or unmounted portal, which is how a
        // tooltip that has faded out is told from one that is showing
        el => el.getClientRects().length > 0 && el.textContent.trim() !== '',
      ),
    TOOLTIPS,
  )
}

/**
 * Hide a tooltip the last action left up: any action ending on a toolbar button
 * leaves the cursor over it, and its tooltip fades in before the shot.
 */
export function hideLingeringTooltip(page: Page) {
  return page.evaluate(selector => {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      el.style.display = 'none'
    }
  }, TOOLTIPS)
}
