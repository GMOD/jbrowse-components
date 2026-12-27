// Ported from compare-versions 6.1.1 (https://github.com/omichelsen/compare-versions),
// MIT License, Copyright (c) 2015-2021 Ole Michelsen.

const semver =
  /^[v^~<>=]*?(\d+)(?:\.([x*]|\d+)(?:\.([x*]|\d+)(?:\.([x*]|\d+))?(?:-([\da-z-]+(?:\.[\da-z-]+)*))?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?)?)?$/i

type Segment = string | undefined

// [major, minor, patch, fourth, prerelease]
function parse(version: string): Segment[] {
  const match = semver.exec(version)
  if (!match) {
    throw new Error(`Invalid argument not valid semver ('${version}' received)`)
  }
  return match.slice(1)
}

function isWildcard(s: string) {
  return s === '*' || s === 'x' || s === 'X'
}

function tryParse(v: string) {
  const n = Number.parseInt(v, 10)
  return Number.isNaN(n) ? v : n
}

function compareStrings(a: string, b: string) {
  if (isWildcard(a) || isWildcard(b)) {
    return 0
  }
  const ap = tryParse(a)
  const bp = tryParse(b)
  const [x, y] = typeof ap === typeof bp ? [ap, bp] : [String(ap), String(bp)]
  return x > y ? 1 : x < y ? -1 : 0
}

function compareSegments(a: Segment[], b: Segment[]) {
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const r = compareStrings(a[i] || '0', b[i] || '0')
    if (r !== 0) {
      return r
    }
  }
  return 0
}

/** Sort order of two semver strings; throws on one that is not semver. */
export function compareVersions(v1: string, v2: string) {
  const n1 = parse(v1)
  const n2 = parse(v2)
  const p1 = n1.pop()
  const p2 = n2.pop()
  const r = compareSegments(n1, n2)
  return r !== 0
    ? r
    : p1 && p2
      ? compareSegments(p1.split('.'), p2.split('.'))
      : p1
        ? -1
        : p2
          ? 1
          : 0
}

const operators: Record<string, number[]> = {
  '>': [1],
  '>=': [0, 1],
  '=': [0],
  '<=': [-1, 0],
  '<': [-1],
}

/** Whether a version is inside an npm-style range; throws on a malformed one. */
export function satisfies(version: string, rangeArg: string): boolean {
  const range = rangeArg.replaceAll(/([><=]+)\s+/g, '$1')
  if (range.includes('||')) {
    return range.split('||').some(r => satisfies(version, r))
  }
  if (range.includes(' - ')) {
    const [a, b] = range.split(' - ', 2)
    return satisfies(version, `>=${a} <=${b}`)
  }
  if (range.includes(' ')) {
    return range
      .trim()
      .replaceAll(/\s{2,}/g, ' ')
      .split(' ')
      .every(r => satisfies(version, r))
  }

  const op = /^([<>=~^]+)/.exec(range)?.[1] ?? '='
  if (op !== '^' && op !== '~') {
    const allowed = operators[op]
    if (!allowed) {
      throw new Error(`Invalid operator ${op}`)
    }
    return allowed.includes(compareVersions(version, range))
  }

  const [v1, v2, v3, , vp] = parse(version)
  const [r1, r2, r3, , rp] = parse(range)
  const v = [v1, v2, v3]
  const r = [r1, r2 ?? 'x', r3 ?? 'x']
  if (rp) {
    if (
      !vp ||
      compareSegments(v, r) !== 0 ||
      compareSegments(vp.split('.'), rp.split('.')) === -1
    ) {
      return false
    }
  }
  const nonZero = r.findIndex(s => s !== '0') + 1
  // the segments before `i` must be equal, the ones from it on at least equal
  const i = op === '~' ? 2 : nonZero > 1 ? nonZero : 1
  return (
    compareSegments(v.slice(0, i), r.slice(0, i)) === 0 &&
    compareSegments(v.slice(i), r.slice(i)) !== -1
  )
}
