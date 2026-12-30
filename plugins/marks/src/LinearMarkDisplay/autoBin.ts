/** The `step` value a `bin` step writes to follow the view's zoom. */
export const AUTO_BIN = 'auto'

/**
 * How wide an automatic bin aims to be on screen. Four pixels is a bar the eye
 * reads as a bar rather than a hairline, and it keeps a screenful of a
 * 1000px-wide view at ~250 instances.
 */
export const AUTO_BIN_TARGET_PX = 4

const LADDER = [1, 2, 5]

/**
 * The bin width an `auto` step resolves to at this zoom: the target width in bp
 * ({@link AUTO_BIN_TARGET_PX} pixels' worth), snapped up to the next 1/2/5
 * rung — 1, 2, 5, 10, 20, 50, 100 bp and so on, the ladder an axis picks its
 * ticks from. Snapping stops most zoom steps from refetching: every bp/px
 * inside a rung resolves to one width, so a zoom step within a rung refetches nothing
 * and one across it refetches at the width the new zoom asks for.
 */
export function autoBinStep(bpPerPx: number) {
  const target = Math.max(1, bpPerPx * AUTO_BIN_TARGET_PX)
  const decade = 10 ** Math.floor(Math.log10(target))
  return (LADDER.find(m => m * decade >= target) ?? 10) * decade
}

/**
 * The width an `auto` bin takes where there is no zoom to resolve it at: the
 * settings fetch key, which states the plot a fetch would send without the one
 * part of it the zoom decides, so a rung the reader crosses moves the zoom
 * tier alone and the held plot draws on (`FETCH_KEYS.md`). Zero, the width
 * `binsOf` already reads as no bin, so a key mistaken for a request widens no
 * fetch rather than widening one wrongly.
 */
export const AUTO_BIN_KEY_STEP = 0

/**
 * A `bin` step's declared width in bp, with `auto` resolved at this zoom, or
 * stood at {@link AUTO_BIN_KEY_STEP} with no zoom given. A width the config
 * states is the same either way, so a plot changing it keys as a settings
 * change.
 */
export function binStepWidth(
  step: number | string,
  bpPerPx: number | undefined,
) {
  if (step !== AUTO_BIN) {
    return Number(step)
  }
  return bpPerPx === undefined ? AUTO_BIN_KEY_STEP : autoBinStep(bpPerPx)
}
