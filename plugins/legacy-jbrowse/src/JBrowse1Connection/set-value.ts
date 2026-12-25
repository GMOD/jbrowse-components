// minimal nested setter, replaces the `set-value` dependency. Splits the dot
// path and creates intermediate objects as needed, mirroring ./get-value.ts
//
// Refuses __proto__/constructor/prototype at any segment, as the `set-value`
// 4.1.0 package this replaced did (its `isUnsafeKey`) and as
// `packages/launch-args/src/slotPath.ts` does: the path comes from a JBrowse 1
// `tracks.conf`/`trackList.json` a connection fetches, so `[__proto__]` or
// `__proto__.x = y` in one would otherwise walk onto `Object.prototype` and
// pollute it for the whole app.
const UNSAFE_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])

export default function setValue(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
) {
  const segs = path.split('.')
  for (const seg of segs) {
    if (UNSAFE_SEGMENTS.has(seg)) {
      throw new Error(`Cannot set unsafe key: "${seg}"`)
    }
  }
  const last = segs.pop()!
  let obj = target
  for (const seg of segs) {
    if (typeof obj[seg] !== 'object' || obj[seg] === null) {
      obj[seg] = {}
    }
    obj = obj[seg] as Record<string, unknown>
  }
  obj[last] = value
}
