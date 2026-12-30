import { clampByte, get, set } from './bit.ts'

export type Color = number

export const OFFSET_R = 24
export const OFFSET_G = 16
export const OFFSET_B = 8
export const OFFSET_A = 0

/**
 * Creates a new color from the given RGBA components.
 * Every component should be in the [0, 255] range.
 */
export function newColor(r: number, g: number, b: number, a: number) {
  return (
    (clampByte(r) << OFFSET_R) +
    (clampByte(g) << OFFSET_G) +
    (clampByte(b) << OFFSET_B) +
    (clampByte(a) << OFFSET_A)
  )
}

// These read the canonical 0xRRGGBBAA layout (R in the HIGH byte). Their
// mirror image is `abgrRed`/`abgrGreen`/`abgrBlue`/`abgrAlpha` in
// ../colorBits.ts, which reads the ABGR u32 the GPU path packs (R in the LOW
// byte) — calling the wrong pair silently swaps R and B. Both take a plain
// number and cannot be told apart by the type system: a branded Color was
// considered and rejected, because ABGR values are read back out of
// Uint32Arrays, where indexing yields `number` and every read would need the
// cast that defeats the brand.
export function getRed(c: Color) {
  return get(c, OFFSET_R)
}
export function getGreen(c: Color) {
  return get(c, OFFSET_G)
}
export function getBlue(c: Color) {
  return get(c, OFFSET_B)
}
export function getAlpha(c: Color) {
  return get(c, OFFSET_A)
}
export function setAlpha(c: Color, value: number) {
  return set(c, OFFSET_A, value)
}
