import { isJexl, stringToJexlExpression } from '@jbrowse/core/util/jexlStrings'

import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'

// a negative p is a missing-value code such as -9, never the clamp's top hit
const negLog10 = (p: number) =>
  p < 0 ? NaN : -Math.log10(Math.max(p, Number.MIN_VALUE))

const MIN_NORMAL_DOUBLE = 2.2250738585072014e-308

// Number() loses a p below ~1e-308 to a subnormal or 0, while the column's
// text keeps its exponent
function negLog10OfText(text: string) {
  const [mantissa = '', exponent = ''] = text.split(/e/i)
  const m = Number(mantissa)
  return m > 0 ? -(Math.log10(m) + Number(exponent)) : negLog10(m)
}

// Native rather than jexl presets: jexl measured ~0.34M evals/s against
// ~390M/s native. A Map, because an object literal would resolve 'toString'.
export const SCORE_TRANSFORMS = new Map<
  string,
  { label: string; apply?: (score: number, text?: unknown) => number }
>([
  ['none', { label: 'None — column is already -log10(p)' }],
  [
    'negLog10',
    {
      label: '-log10 — column is a raw p-value',
      // a true p of 0 is clamped to stay finite
      apply: (p, text) =>
        p < MIN_NORMAL_DOUBLE && typeof text === 'string'
          ? negLog10OfText(text)
          : negLog10(p),
    },
  ],
  [
    'negLog10FromLn',
    {
      label: '-log10 from ln — column is a natural-log p-value',
      apply: lnp => -lnp / Math.LN10,
    },
  ],
])

// Undefined for an identity mode, which leaves the feature stream unwrapped.
export function getScoreTransform(mode: string, jexl?: JexlInstance) {
  if (jexl && isJexl(mode)) {
    const expr = stringToJexlExpression(mode, jexl)
    return (score: number) => Number(expr.eval({ score }))
  }
  const preset = SCORE_TRANSFORMS.get(mode)
  // '' is a cleared slot
  if (!preset && mode !== '') {
    console.warn(
      `GWAS scoreTransform ${JSON.stringify(mode)} is not recognized — ` +
        `scores are being plotted unchanged. Expected one of ${[
          ...SCORE_TRANSFORMS.keys(),
        ].join(', ')}, or a "jexl:" expression of \`score\`.`,
    )
  }
  return preset?.apply
}
