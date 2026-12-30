import { SCALE_TYPE_LOG, scaleTypeCode } from '@jbrowse/render-core/scoreScale'
import { normalizeScoreUnclamped } from '@jbrowse/render-core/shaders/scoreScale'

import type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'
import type { ScaleTypeCode } from '@jbrowse/render-core/scoreScale'

export {
  SCALE_TYPE_LINEAR,
  SCALE_TYPE_LOG,
  SCALE_TYPE_SYMLOG,
  makeScoreNormalizer,
} from '@jbrowse/render-core/scoreScale'

/**
 * #api
 * The symlog constant actually used for a domain. `0` (the config default)
 * means "pick one from the domain": a thousandth of its largest magnitude, so
 * the log-ish part of the curve covers the top three decades of whatever the
 * track holds and the linear knee sits below the data rather than through it.
 *
 * The alternative — d3's default of 1 — is `log(x + 1)`, which is fine for read
 * depth and useless for anything living below 1, because the entire domain then
 * falls in the linear part of the curve. A p-value track configured that way is
 * just a linear track wearing a log label, which is the reason this is resolved
 * rather than hard-coded.
 */
export function resolveSymlogConstant(
  min: number,
  max: number,
  configured: number,
): number {
  if (configured > 0) {
    return configured
  }
  const magnitude = Math.max(Math.abs(min), Math.abs(max))
  return magnitude > 0 ? magnitude / 1000 : 1
}

/**
 * A display's log or symlog y scale, resolved as it draws, as a clustering
 * matrix carries it to the worker.
 */
export interface MatrixScale {
  scaleType: ScaleTypeCode
  domain: readonly [number, number]
  symlogConstant: number
}

/**
 * The display's y scale as `toAxisSpace` places a clustering matrix through
 * it, undefined on a linear axis or before the domain resolves.
 */
export function matrixScale({
  scaleType,
  domain,
  symlogConstant,
}: {
  scaleType: ScaleType
  domain: readonly [number, number] | undefined
  symlogConstant: number
}): MatrixScale | undefined {
  return domain && scaleType !== 'linear'
    ? {
        scaleType: scaleTypeCode(scaleType),
        domain,
        symlogConstant: resolveSymlogConstant(
          domain[0],
          domain[1],
          symlogConstant,
        ),
      }
    : undefined
}

/**
 * Whether a clustering run can take `matrixScale` as it stands: on a log or
 * symlog axis once the domain resolves, which lags the data, and at once where
 * nothing loaded holds a score for a domain to come from.
 *
 * Whether the data has landed is the caller's to say, and it must say it with
 * a terminal state (`dataSettled`): this was `viewportWithinLoadedData`, which
 * a refused or failed region never reaches, so such a region held a declared
 * run shut for ever with no notice.
 */
export function matrixScaleSettled(
  {
    scaleType,
    domain,
  }: {
    scaleType: ScaleType
    domain: readonly [number, number] | undefined
  },
  holdsScores: () => boolean,
) {
  return scaleType === 'linear' || domain !== undefined || !holdsScores()
}

/**
 * Moves each score of a clustering matrix row to where it sits up the axis, so
 * a log or symlog track clusters on the heights it draws and a deep sample's
 * peaks do not outweigh every other row's. Linear needs no pass: an affine map
 * moves no average-linkage merge. A log axis draws every score under its floor
 * at the floor, zero bins included.
 */
export function toAxisSpace(row: Float32Array, scale: MatrixScale) {
  const [min, max] = scale.domain
  const low = scale.scaleType === SCALE_TYPE_LOG ? 0 : -Infinity
  for (let x = 0; x < row.length; x++) {
    const v = row[x]!
    if (!Number.isNaN(v)) {
      row[x] = Math.max(
        low,
        normalizeScoreUnclamped(
          v,
          min,
          max,
          scale.scaleType,
          scale.symlogConstant,
        ),
      )
    }
  }
}
