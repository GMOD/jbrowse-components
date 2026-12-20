import { frequencyFadeGate } from '../../shaders/slang/alignmentsUniforms.js.generated.ts'
import { intronAlpha } from '../../shaders/slang/gap.js.generated.ts'

// The alpha math both backends share, generated from alignmentsUniforms.slang
// and gap.slang (adr-051). `frequencyFadeGate` is the step every fading pass
// (mismatch, clip, insertion, gap deletion) routes through.

test('the gate is a step on the frequency the worker kept', () => {
  // The worker zeroes a mark under the read-count floor, so any byte left is
  // significant: opaque whatever its share, since the rows painting it already
  // carry its count. A het (0.5) draws as a hom (1) does.
  expect(frequencyFadeGate(0.1, 0.5)).toBe(1)
  expect(frequencyFadeGate(0.1, 1)).toBe(1)
  expect(frequencyFadeGate(0.1, 1 / 255)).toBe(1)
  // Zeroed, it keeps the sub-pixel floor: faint, not gone. A pass that feeds 0
  // meaning "opaque" gets the floor instead — the softclip-base bug this gate's
  // shared home exists to prevent.
  expect(frequencyFadeGate(0.1, 0)).toBe(0.1)
  expect(frequencyFadeGate(0.25, 0)).toBe(0.25)
  expect(frequencyFadeGate(0, 0)).toBe(0)
  // A feature already covering a full pixel is opaque either way.
  expect(frequencyFadeGate(1, 0)).toBe(1)
  expect(frequencyFadeGate(2, 0)).toBe(1)
})

test('is monotonic in both arguments', () => {
  // Neither more coverage nor higher site frequency may ever make a mark
  // fainter.
  for (let i = 0; i < 20; i++) {
    expect(frequencyFadeGate(i / 20, 0)).toBeLessThanOrEqual(
      frequencyFadeGate((i + 1) / 20, 0),
    )
    expect(frequencyFadeGate(0.5, i / 20)).toBeLessThanOrEqual(
      frequencyFadeGate(0.5, (i + 1) / 20),
    )
  }
})

// Ink at one column at 40x: the rows painting a mark times its alpha. The
// retired lerp, `base + freq*(1 - base)`, counted the reads twice, so a het
// drew a quarter of a hom's ink; the step draws it half, as its reads are.
test('ink goes as the count, not count squared over depth', () => {
  const ink = (count: number, depth: number) =>
    count * frequencyFadeGate(0.01, count / depth)
  expect(ink(20, 40) / ink(40, 40)).toBe(0.5)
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
