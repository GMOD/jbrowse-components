import { UNNAMED } from '@jbrowse/synteny-core'

import type { SyntenyFeatureLanes } from '@jbrowse/synteny-core'

export interface SyntenyRecordSide {
  refName: string
  start: number
  end: number
  name?: string
}

/**
 * What an alignment record states about itself — its two loci, its strand and
 * any gene names — which a saved session holds in place of the adapter's
 * feature id: that id is a row index or a file offset, and a re-sorted or
 * re-indexed file hands it to another record.
 */
export interface SyntenyRecordKey extends SyntenyRecordSide {
  strand: number
  mate: SyntenyRecordSide
}

interface KeyedFeature {
  refName: string
  start: number
  end: number
  name: string
  strand: number
  mate: SyntenyRecordSide
}

function side(
  refName: string,
  start: number,
  end: number,
  name: string | undefined,
): SyntenyRecordSide {
  return name ? { refName, start, end, name } : { refName, start, end }
}

export function syntenyRecordKey(f: KeyedFeature): SyntenyRecordKey {
  return {
    ...side(f.refName, f.start, f.end, f.name),
    strand: f.strand,
    mate: side(f.mate.refName, f.mate.start, f.mate.end, f.mate.name),
  }
}

function sameSide(a: SyntenyRecordSide, b: SyntenyRecordSide) {
  return (
    a.refName === b.refName &&
    a.start === b.start &&
    a.end === b.end &&
    a.name === b.name
  )
}

export function sameRecordKey(a: SyntenyRecordKey, b: SyntenyRecordKey) {
  return a.strand === b.strand && sameSide(a, b) && sameSide(a.mate, b.mate)
}

function sidesMatch(
  data: SyntenyFeatureLanes,
  here: SyntenyRecordSide,
  there: SyntenyRecordSide,
  strand: number,
) {
  const refNameId = data.refNameDict.indexOf(here.refName)
  const nameId = data.nameDict.indexOf(here.name ?? UNNAMED)
  const mateRefNameId = data.mateRefNameDict.indexOf(there.refName)
  const mateNameId = data.mateNameDict.indexOf(there.name ?? UNNAMED)
  return (f: number) =>
    data.starts[f] === here.start &&
    data.ends[f] === here.end &&
    data.mateStarts[f] === there.start &&
    data.mateEnds[f] === there.end &&
    data.strands[f] === strand &&
    data.refNameIds[f] === refNameId &&
    data.mateRefNameIds[f] === mateRefNameId &&
    data.nameIds[f] === nameId &&
    data.mateNameIds[f] === mateNameId
}

/**
 * The features in `data` that any key names, read either way round: a level
 * whose rows are reversed fetches from the other assembly, and the record then
 * arrives with its two sides swapped. Each side's test is filed under the start
 * it expects, so a feature runs only the tests its own start could pass.
 */
export function featuresMatchingKeys(
  data: SyntenyFeatureLanes | undefined,
  keys: readonly SyntenyRecordKey[],
) {
  const out = new Set<number>()
  if (data && keys.length > 0) {
    const testsByStart = new Map<number, ((f: number) => boolean)[]>()
    const file = (
      here: SyntenyRecordSide,
      there: SyntenyRecordSide,
      strand: number,
    ) => {
      const test = sidesMatch(data, here, there, strand)
      const tests = testsByStart.get(here.start)
      if (tests) {
        tests.push(test)
      } else {
        testsByStart.set(here.start, [test])
      }
    }
    for (const k of keys) {
      file(k, k.mate, k.strand)
      file(k.mate, k, k.strand)
    }
    for (let f = 0; f < data.starts.length; f++) {
      if (testsByStart.get(data.starts[f]!)?.some(test => test(f))) {
        out.add(f)
      }
    }
  }
  return out
}
