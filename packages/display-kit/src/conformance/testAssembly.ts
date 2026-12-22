import type { Region } from '@jbrowse/core/util'

export interface TestAssembly {
  initialized: boolean
  displayName: string
  allAliases: string[]
  regions: Region[] | undefined
  refNameToIndex: Map<string, number> | undefined
  namesByCanonicalRefName: Map<string, string[]> | undefined
  getCanonicalRefName: (refName: string) => string
  getCanonicalRefName2: (refName: string) => string
  getRegionForRefName: (refName: string) => Region | undefined
  isCircularRefName: (refName: string) => boolean
  getGeneticCodeId: () => number | undefined
  configuration: { sequence: undefined }
}

const VOLVOX_CTGA: Region = {
  refName: 'ctgA',
  start: 0,
  end: 50_000,
  assemblyName: 'volvox',
}

/**
 * The stub assembly every display harness builds. **Every member the real
 * assembly exposes to a display is here whether or not the caller's tests reach
 * it**, which is the point: ten hand-written copies stubbed overlapping subsets
 * — `getCanonicalRefName2` in two of them, `getGeneticCodeId` in four — and a
 * display that grew a read of one landed on `undefined is not a function` in the
 * suites that had missed it.
 *
 * `aliases` maps a name onto its canonical form, matched case-insensitively as
 * the real resolver does. There is one by default on purpose: a stub that only
 * ever answers identity cannot tell a display that normalizes user-typed refName
 * text through `getCanonicalRefName` from one that skips it. Lower-casing
 * matters too — a stub that tolerated a non-string argument would be green over
 * a spec that takes the display down.
 */
export function testAssembly({
  regions = [VOLVOX_CTGA],
  aliases = { chra: 'ctgA' },
  displayName = '',
  allAliases = [],
  circularRefNames = [],
}: {
  regions?: Region[]
  /** keys are compared lower-cased */
  aliases?: Record<string, string>
  /**
   * empty by default, since this stub answers for every name: a caller reads
   * it as unset, the way the real getter's fallback to the name reads
   */
  displayName?: string
  /** the real getter leads with the name, which this stub cannot know */
  allAliases?: string[]
  circularRefNames?: string[]
} = {}): TestAssembly {
  const canonical = (refName: string) =>
    aliases[refName.toLowerCase()] ?? refName
  const refNameToIndex = new Map(
    regions.map((region, i) => [region.refName, i]),
  )
  const namesByCanonicalRefName = new Map(
    regions.map(({ refName }) => [
      refName,
      [
        refName,
        ...Object.keys(aliases).filter(name => aliases[name] === refName),
      ],
    ]),
  )
  return {
    initialized: true,
    displayName,
    allAliases,
    regions,
    refNameToIndex,
    namesByCanonicalRefName,
    getCanonicalRefName: canonical,
    getCanonicalRefName2: canonical,
    getRegionForRefName: (refName: string) => {
      const idx = refNameToIndex.get(refName)
      return idx === undefined ? undefined : regions[idx]
    },
    isCircularRefName: (refName: string) =>
      circularRefNames.includes(canonical(refName)),
    getGeneticCodeId: () => undefined,
    configuration: { sequence: undefined },
  }
}

/**
 * The manager wrapper, answering for its assemblies by name, every one the same
 * stub. `waitForAssembly` resolves the same object the synchronous `get`
 * returns — two harnesses built a second literal there and the two drifted
 * apart on `getGeneticCodeId`.
 */
export function testAssemblyManager(
  assembly: TestAssembly,
  assemblyNames: readonly string[] = ['volvox'],
  aliases: Record<string, string> = {},
) {
  const getCanonicalAssemblyName = (name: string) =>
    assemblyNames.includes(name)
      ? name
      : Object.hasOwn(aliases, name)
        ? aliases[name]
        : undefined
  const get = (name: string) =>
    getCanonicalAssemblyName(name) === undefined ? undefined : assembly
  return {
    get,
    has: (name: string) => getCanonicalAssemblyName(name) !== undefined,
    getCanonicalAssemblyName,
    waitForAssembly: () => Promise.resolve(assembly),
    requireAssembly: () => Promise.resolve(assembly),
    isValidRefName: () => true,
    getRefNameMapForAdapter: (
      _adapterConfig: Record<string, unknown>,
      _assemblyName: string | undefined,
      _opts: object,
    ): Promise<Record<string, string>> => Promise.resolve({}),
  }
}
