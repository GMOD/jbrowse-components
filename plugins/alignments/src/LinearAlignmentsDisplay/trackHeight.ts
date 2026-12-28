export const PILEUP_SHOWN_HEIGHT = 250
export const PILEUP_HIDDEN_HEIGHT = 100

/**
 * The `height` slot as written, else the height the track opens at: room for
 * a pileup while it shows, or `openingHeight` where its reads need less, and
 * while it is hidden a compact band stack.
 */
export function resolvedTrackHeight(
  height: number | undefined,
  showPileup: boolean,
  openingHeight = PILEUP_SHOWN_HEIGHT,
) {
  return height ?? (showPileup ? openingHeight : PILEUP_HIDDEN_HEIGHT)
}
