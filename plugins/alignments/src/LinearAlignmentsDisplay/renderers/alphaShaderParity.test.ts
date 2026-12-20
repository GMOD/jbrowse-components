import {
  frequencyAlpha,
  frequencyFadeGate,
} from '../../shaders/slang/alignmentsUniforms.js.generated.ts'
import { intronAlpha } from '../../shaders/slang/gap.js.generated.ts'

// Retirement gates for the alpha math rendererTypes.ts used to spell out itself
// (adr-051).
//
// `frequencyAlpha` sat under a "Same formula as frequencyAlpha() in
// alignmentsUniforms.slang" comment; the generated twin now backs
// `frequencyFade`, which every fading pass (mismatch, clip, insertion, gap
// deletion, softclip bases) routes through. `frequencyFadeGate` is the decision
// *around* that lerp, which stayed hand-written on both sides a while longer —
// and is where the interesting bugs were, since dropping one of its three facts
// still produces a plausible number.

// The retired implementation, verbatim.
function retiredFrequencyAlpha(base: number, frequency: number) {
  return base + frequency * (1 - base)
}

test('matches the hand-written twin it replaced', () => {
  for (let b = 0; b <= 20; b++) {
    for (let f = 0; f <= 20; f++) {
      const base = b / 20
      const freq = f / 20
      expect(frequencyAlpha(base, freq)).toBe(retiredFrequencyAlpha(base, freq))
    }
  }
})

test('the endpoints the fade gate depends on', () => {
  // freq 1 (every read carries this base) is fully opaque whatever the
  // sub-pixel coverage — this is what keeps a fixed difference from fading out
  // when zoomed past 1px/bp.
  expect(frequencyAlpha(0.01, 1)).toBe(1)
  expect(frequencyAlpha(0, 1)).toBe(1)
  // freq 0 collapses to the geometric coverage alone. A pass that feeds 0
  // meaning "opaque" gets nothing drawn instead — the softclip-base bug this
  // formula's shared home exists to prevent.
  expect(frequencyAlpha(0.25, 0)).toBe(0.25)
  expect(frequencyAlpha(0, 0)).toBe(0)
  // Full coverage is opaque regardless of frequency, so the caller's `base < 1`
  // gate and this function agree on the boundary.
  expect(frequencyAlpha(1, 0)).toBe(1)
  expect(frequencyAlpha(1, 0.5)).toBe(1)
})

test('is monotonic in both arguments', () => {
  // Neither more coverage nor higher site frequency may ever make a mark
  // fainter; a sign slip in the lerp would invert one of them.
  for (let i = 0; i < 20; i++) {
    expect(frequencyAlpha(i / 20, 0.5)).toBeLessThanOrEqual(
      frequencyAlpha((i + 1) / 20, 0.5),
    )
    expect(frequencyAlpha(0.5, i / 20)).toBeLessThanOrEqual(
      frequencyAlpha(0.5, (i + 1) / 20),
    )
  }
})

// The gate the ramp had before the read-count floor, verbatim: with the
// setting on, `pileup.fadeLowFrequency` must still draw exactly this.
function retiredFrequencyFade(base: number, freq: number) {
  return base < 1 ? frequencyAlpha(base, freq) : 1
}

test('with fadeLowFrequency the gate is the ramp it was', () => {
  for (let b = 0; b <= 20; b++) {
    for (let f = 0; f <= 20; f++) {
      const base = b / 20
      const freq = f / 20
      expect(frequencyFadeGate(base, freq, true)).toBe(
        retiredFrequencyFade(base, freq),
      )
    }
  }
})

test('by default the gate is a step on the thresholded frequency', () => {
  // The worker zeroes a mark under the read-count floor, so any byte left is
  // significant: opaque whatever its share, since the rows painting it already
  // carry its count. A het (0.5) draws as a hom (1) does.
  expect(frequencyFadeGate(0.1, 0.5, false)).toBe(1)
  expect(frequencyFadeGate(0.1, 1, false)).toBe(1)
  expect(frequencyFadeGate(0.1, 1 / 255, false)).toBe(1)
  // Zeroed, it keeps the sub-pixel floor: faint, not gone.
  expect(frequencyFadeGate(0.1, 0, false)).toBe(0.1)
  expect(frequencyFadeGate(0, 0, false)).toBe(0)
  // A feature already covering a full pixel is opaque either way.
  expect(frequencyFadeGate(1, 0, false)).toBe(1)
  expect(frequencyFadeGate(1, 0, true)).toBe(1)
})

// Ink at one column at 40x: the rows painting a mark times its alpha. The lerp
// counted the reads twice, so a het drew a quarter of a hom's ink; the step
// draws it half, as its reads are.
test('ink goes as the count, not count squared over depth', () => {
  const base = 0.01
  const ink = (count: number, depth: number, ramp: boolean) =>
    count * frequencyFadeGate(base, count / depth, ramp)
  expect(ink(20, 40, false) / ink(40, 40, false)).toBe(0.5)
  expect(ink(20, 40, true) / ink(40, 40, true)).toBeCloseTo(0.2525, 3)
})

test('introns draw at half strength, fading further only at the compact end', () => {
  expect(intronAlpha(4)).toBe(0.5)
  expect(intronAlpha(7)).toBe(0.5)
  expect(intronAlpha(20)).toBe(0.5)
  // Floored at the bottom: a 1px read's introns are faint, never invisible.
  expect(intronAlpha(1)).toBeCloseTo(0.25, 9)
  expect(intronAlpha(0)).toBeCloseTo(0.25, 9)
  // Monotonic through the ramp, so shrinking rows never brighten.
  for (let i = 0; i < 20; i++) {
    expect(intronAlpha(i / 4)).toBeLessThanOrEqual(intronAlpha((i + 1) / 4))
  }
})
