import { isAlive } from '@jbrowse/mobx-state-tree'
import QuickLRU from '@jbrowse/quick-lru'
import {
  action,
  computed,
  makeObservable,
  observableRef,
  onBecomeObserved,
} from 'mobx'

import { readConfObject } from '../configuration/index.ts'
import { withLogin } from '../rpc/withLogin.ts'
import {
  createStatusFanOut,
  createStatusWindow,
  statusFraction,
  statusMessageText,
  statusSource,
} from '../util/progress.ts'
import SimpleFeature from '../util/simpleFeature.ts'
import {
  getAssemblyRegions,
  getCytobands,
  getRefNameAliases,
} from './assemblyAdapters.ts'
import { getGeneticCodesFromFile, lookupGeneticCodeId } from './geneticCodes.ts'
import { loadRefNameMap } from './loadRefNameMap.ts'
import { defaultRefNameColors } from './refNameColors.ts'
import { refNameMapKey } from './refNameMapKey.ts'
import {
  buildRefNameMaps,
  canonicalRefNameIn,
  isAssembledMolecule,
  checkRefName,
  groupNamesByCanonicalRefName,
  refNameIndexOf,
  refNamePositionIn,
} from './refNameMaps.ts'

import type PluginManager from '../PluginManager.ts'
import type {
  ConfigurationLeafSlotName,
  ConfigurationSlotValue,
} from '../configuration/index.ts'
import type { BaseOptions } from '../data_adapters/BaseAdapter/index.ts'
import type RpcManager from '../rpc/RpcManager.ts'
import type { Feature, Region } from '../util/index.ts'
import type { RpcStatus } from '../util/progress.ts'
import type {
  BaseAssemblyConfigModel,
  BaseAssemblyConfigSchema,
} from './assemblyConfigSchema.ts'
import type { ContigLengthMismatch } from './contigLengthMismatch.ts'
import type { LoadedRefNames } from './loadRefNameMap.ts'
import type {
  RefNameAliases,
  RefNameMaps,
  SequenceRole,
} from './refNameMaps.ts'
import type { RefNameMismatch } from './refNameMismatch.ts'

// re-exported so `@jbrowse/core/assemblyManager/assembly` stays the public entry
// point for these, as plugins import them from here
export { getSequenceAdapterConfig } from './getSequenceAdapterConfig.ts'
export { buildRefNameMaps } from './refNameMaps.ts'
export { lookupGeneticCodeId } from './geneticCodes.ts'
export { refNameMismatchMessage } from './refNameMismatch.ts'
export {
  assemblyContigLengths,
  detectContigLengthMismatch,
  contigLengthMismatchMessage,
} from './contigLengthMismatch.ts'
export type { RefNameAliases, RefNameMaps } from './refNameMaps.ts'
export type { RefNameMismatch } from './refNameMismatch.ts'
export type { ContigLengthMismatch } from './contigLengthMismatch.ts'

type AdapterConf = Record<string, unknown>

export interface Cytoband {
  refName: string
  start: number
  end: number
  name?: string
  stain: string
}

function toCytoband(f: Feature): Cytoband {
  return {
    refName: f.get('refName'),
    start: f.get('start'),
    end: f.get('end'),
    name: f.get('name'),
    stain: String(f.get('gieStain')),
  }
}

export interface BasicRegion {
  start: number
  end: number
  refName: string
  assemblyName: string
}

export interface PromiseCache<T> {
  get(key: string): Promise<T> | undefined
  set(key: string, value: Promise<T>): unknown
  delete(key: string): unknown
}

/**
 * #stateModel Assembly
 * Loads an assembly's reference sequence names, refName aliases and
 * cytobands, and maps each data file's refNames onto the assembly's canonical
 * names. Built by the AssemblyManager, one for each assembly config node.
 */
export class Assembly {
  /**
   * #property
   * The config node this assembly reads its settings from
   */
  readonly configuration: BaseAssemblyConfigModel

  private readonly pluginManager: PluginManager

  private readonly host: { rpcManager: RpcManager }

  /**
   * #volatile
   */
  error: unknown = undefined

  /**
   * #volatile
   */
  loadingP: Promise<void> | undefined = undefined
  // promise cache for refName maps, one per assembly because each map resolves
  // an adapter's contigs against THIS assembly's aliases: a cache shared by
  // all assemblies would return the wrong map when the same adapter
  // config is queried under two assemblies (e.g. comparative views).
  // Loads are never aborted, so memoizing the promise (keyed by adapter
  // config) is enough to dedupe concurrent calls.
  adapterLoads: PromiseCache<LoadedRefNames> = new QuickLRU({ maxSize: 1000 })

  /**
   * #volatile
   */
  regions: BasicRegion[] | undefined = undefined

  /**
   * #volatile
   */
  refNameAliases: RefNameAliases | undefined = undefined

  /**
   * #volatile
   * canonical refName -> the sequence's role and molecule type, from an
   * alias source that states them (an NCBI sequence report)
   */
  sequenceRoles: Map<string, SequenceRole> | undefined = undefined

  /**
   * #volatile
   * canonical refNames the sequence file itself declares circular (a
   * GenBank record's `LOCUS` topology), beside the `circularRefNames`
   * config slot
   */
  circularSequences: Set<string> | undefined = undefined

  /**
   * #volatile
   * Maps canonical refName -> sequence adapter refName (in FASTA).
   * These may differ when refNameAliases with override:true remap names.
   */
  canonicalToSeqAdapterRefNames: Record<string, string> | undefined = undefined

  /**
   * #volatile
   */
  cytobands: Feature[] | undefined = undefined

  /**
   * #volatile
   * refName -> NCBI genetic-code id loaded from `geneticCodesLocation`;
   * merged with (and overridden by) the inline `geneticCodes` config slot
   */
  loadedGeneticCodes: Record<string, number> | undefined = undefined

  /**
   * #volatile
   * Precomputed in loadPre to avoid expensive synchronous computation
   * when MobX triggers the autorun after setLoaded
   */
  lowerCaseRefNameAliases: RefNameAliases | undefined = undefined

  /**
   * #volatile
   * What the in-flight load is doing ("Downloading chromosome sizes"), for a
   * view that is showing a spinner while it waits. Same split as
   * BaseDisplayModel's status fields, so the same LoadingProgress UI
   * renders both.
   */
  statusMessage: string | undefined = undefined

  /**
   * #volatile
   * Fraction in [0,1] when the load reports determinate progress
   */
  statusProgress: number | undefined = undefined

  /**
   * #volatile
   * The URL the in-flight phase is fetching, when it named one. A load
   * that hangs shows this instead of the label: a user cannot act on
   * "Downloading chromosome aliases" shown forever, but can act on the
   * address of the server that stopped answering.
   */
  statusSource: string | undefined = undefined

  /**
   * #volatile
   * adapter cache key -> the empty-intersection verdict `loadRefNameMap`
   * reached for that adapter under this assembly. Sits beside
   * `adapterLoads` and is keyed the same way, so it inherits that cache's
   * once-per-(assembly, adapter config) property: the diagnostic is
   * recorded exactly as often as the map is built, which is once.
   *
   * Written by replacing the Map rather than mutating it — the Map is one
   * observable, not a deeply observable collection, so a
   * `.set()` would leave every reader stale.
   */
  refNameMismatches = new Map<string, RefNameMismatch>()

  /**
   * #volatile
   * adapter cache key -> the different-build verdict `loadRefNameMap`
   * reached from that adapter's contig lengths, kept like
   * `refNameMismatches`
   */
  contigLengthMismatches = new Map<string, ContigLengthMismatch>()

  // The lookups below are arrow functions because callers here and in plugins
  // pass them around on their own (`getCanonicalRefName: asm.getCanonicalRefName2`)
  constructor(
    configuration: BaseAssemblyConfigModel,
    pluginManager: PluginManager,
    host: { rpcManager: RpcManager },
  ) {
    this.configuration = configuration
    this.pluginManager = pluginManager
    this.host = host
    makeObservable(this, {
      error: observableRef,
      loadingP: observableRef,
      regions: observableRef,
      refNameAliases: observableRef,
      sequenceRoles: observableRef,
      circularSequences: observableRef,
      canonicalToSeqAdapterRefNames: observableRef,
      cytobands: observableRef,
      loadedGeneticCodes: observableRef,
      lowerCaseRefNameAliases: observableRef,
      statusMessage: observableRef,
      statusProgress: observableRef,
      statusSource: observableRef,
      refNameMismatches: observableRef,
      contigLengthMismatches: observableRef,
      name: computed,
      aliases: computed,
      displayName: computed,
      refNameColors: computed,
      allAliases: computed,
      cytobandsByRefName: computed,
      initialized: computed,
      allRefNames: computed,
      namesByCanonicalRefName: computed({ keepAlive: true }),
      refNames: computed,
      wholeGenomeRegions: computed,
      refNameToIndex: computed,
      setStatus: action,
      setRefNameMismatch: action,
      setContigLengthMismatch: action,
      setLoaded: action,
      setError: action,
      setLoadingP: action,
      load: action,
    })
    // lazy load: start fetching the first time something observes the
    // loaded state reactively (a view rendering this assembly, an autorun,
    // a `when` predicate), keeping the getters below pure. Both fields
    // are watched because consumers observe them independently (regions vs
    // refNameAliases/allRefNames); load() is idempotent so the overlapping
    // triggers collapse to a single fetch. A failed load waits for a caller
    // of load(): one restarted here clears `error`, so an import form that
    // mounts on the error and reads `regions` unmounts and mounts forever.
    const loadUnlessFailed = action(() => {
      if (!this.error) {
        // nothing awaits this fire-and-forget kick, so swallow the
        // rejection: load() has already logged it and recorded it on
        // this.error, which is what reactive consumers render
        this.load().catch(() => {})
      }
    })
    for (const prop of ['regions', 'refNameAliases'] as const) {
      onBecomeObserved(this, prop, loadUnlessFailed)
    }
  }

  /**
   * #method
   */
  getConf<
    const SLOT extends ConfigurationLeafSlotName<BaseAssemblyConfigSchema>,
  >(arg: SLOT): ConfigurationSlotValue<BaseAssemblyConfigSchema, SLOT> {
    return readConfObject(this.configuration, arg)
  }

  /**
   * #getter
   */
  get name(): string {
    return this.getConf('name')
  }

  /**
   * #getter
   */
  get aliases(): string[] {
    return this.getConf('aliases')
  }

  /**
   * #getter
   */
  get displayName(): string {
    return this.getConf('displayName') || this.name
  }

  /**
   * #getter
   */
  get refNameColors() {
    const colors = this.getConf('refNameColors')
    return colors.length === 0 ? defaultRefNameColors : colors
  }

  /**
   * #getter
   */
  get allAliases() {
    return [this.name, ...this.aliases]
  }

  /**
   * #method
   */
  hasName = (name: string) => {
    return this.allAliases.includes(name)
  }

  /**
   * #getter
   * the loaded cytobands grouped by canonical refName, as plain records
   */
  get cytobandsByRefName() {
    return Map.groupBy((this.cytobands ?? []).map(toCytoband), c => c.refName)
  }

  /**
   * #action
   * Records what the in-flight load is doing. It fires after awaits, outside
   * the action that started the load, so it has to be an action itself.
   */
  setStatus(status?: RpcStatus) {
    this.statusMessage = statusMessageText(status)
    this.statusProgress = statusFraction(status)
    this.statusSource = statusSource(status)
  }

  /**
   * #action
   * Record that an adapter's reference names and this assembly's have
   * nothing in common. Diagnostic only: `loadRefNameMap` still returns its
   * map and the track still loads, because a wrong guess here must not take
   * a working track away from anyone.
   */
  setRefNameMismatch(adapterCacheKey: string, mismatch: RefNameMismatch) {
    this.refNameMismatches = new Map(this.refNameMismatches).set(
      adapterCacheKey,
      mismatch,
    )
  }

  /**
   * #action
   */
  setContigLengthMismatch(
    adapterCacheKey: string,
    mismatch: ContigLengthMismatch,
  ) {
    this.contigLengthMismatches = new Map(this.contigLengthMismatches).set(
      adapterCacheKey,
      mismatch,
    )
  }

  /**
   * #action
   * Applies all load-time state in a single transaction so dependent
   * autoruns fire once, with the precomputed lowercase/name lookups already
   * in place by the time refNameAliases becomes observable.
   */
  setLoaded({
    regions,
    refNameAliases,
    lowerCaseRefNameAliases,
    canonicalToSeqAdapterRefNames,
    sequenceRoles,
    circularSequences,
    cytobands,
    geneticCodes,
  }: RefNameMaps & {
    regions: Region[]
    circularSequences: Set<string>
    cytobands: Feature[]
    geneticCodes: Record<string, number>
  }) {
    this.regions = regions
    this.circularSequences = circularSequences
    this.refNameAliases = refNameAliases
    this.lowerCaseRefNameAliases = lowerCaseRefNameAliases
    this.canonicalToSeqAdapterRefNames = canonicalToSeqAdapterRefNames
    this.sequenceRoles = sequenceRoles
    this.cytobands = cytobands
    this.loadedGeneticCodes = geneticCodes
  }

  /**
   * #action
   */
  setError(e: unknown) {
    this.error = e
  }

  /**
   * #action
   */
  setLoadingP(p?: Promise<void>) {
    this.loadingP = p
  }

  /**
   * #action
   */
  async loadPre() {
    const conf = this.configuration
    const assemblyName = this.name

    // The four loads run at once and would otherwise fight over the one
    // status field, and the first to finish would blank the label (the ''
    // every phase helper clears with) while the rest were still going. A
    // fan-out slot each turns them into one aggregate bar. Throttled
    // because a whole-file download reports per chunk and each write
    // repaints the spinner.
    //
    // Guarded, like every other owner of a progress stream, and this one
    // needs it for a reason the display fetches don't have: `Promise.all`
    // rejects on the FIRST of the four to fail, while the other three go on
    // downloading and go on reporting. Without the guard their progress
    // repaints the field the `finally` below has already cleared, so a
    // failed assembly load sits under a live "Downloading cytobands 40%".
    const statusWindow = createStatusWindow(status => {
      this.setStatus(status)
    })
    let loading = true
    const stream = statusWindow.open({
      isCurrent: () => loading,
    })
    const fanOut = createStatusFanOut(stream.statusCallback)
    const optsFor = (): BaseOptions => ({ statusCallback: fanOut() })

    try {
      // The four sources are independent files (sequence index, chromAlias,
      // cytoband, genetic-code sidecar), so they are fetched together rather
      // than in series: an assembly resolved on demand over a CDN paid four
      // sequential round trips for what is one. buildRefNameMaps still needs
      // both regions and aliases, it just doesn't need them to arrive in
      // order. Any one of them failing fails the load, except a cytoband file
      // that cannot be read (see getCytobands).
      const loadFiles = () =>
        Promise.all([
          getAssemblyRegions({
            config: conf.sequence.adapter,
            pluginManager: this.pluginManager,
            opts: optsFor(),
          }),
          getRefNameAliases({
            config: conf.refNameAliases.adapter,
            pluginManager: this.pluginManager,
            opts: optsFor(),
          }),
          getCytobands({
            config: conf.cytobands.adapter,
            pluginManager: this.pluginManager,
            opts: optsFor(),
          }),
          getGeneticCodesFromFile({
            location: this.getConf('geneticCodesLocation'),
            pluginManager: this.pluginManager,
            opts: optsFor(),
          }),
        ])
      const [regions, refNameAliasCollection, cytobands, geneticCodes] =
        await withLogin(this.pluginManager, loadFiles)

      for (const r of regions) {
        checkRefName(r.refName)
      }
      const maps = buildRefNameMaps(regions, refNameAliasCollection)

      this.setLoaded({
        ...maps,
        regions: regions.map(({ circular, ...r }) => ({
          ...r,
          refName: maps.refNameAliases[r.refName] ?? r.refName,
          assemblyName,
        })),
        circularSequences: new Set(
          regions
            .filter(r => r.circular)
            .map(r => maps.refNameAliases[r.refName] ?? r.refName),
        ),
        cytobands: cytobands.map(
          f =>
            new SimpleFeature({
              ...f.toJSON(),
              refName:
                canonicalRefNameIn(
                  maps.refNameAliases,
                  maps.lowerCaseRefNameAliases,
                  f.get('refName'),
                ) || f.get('refName'),
            }),
        ),
        geneticCodes,
      })
    } finally {
      // the stream's own clear, not a bare write: it has to land (a status
      // inside a closed window would only queue) AND drop what is queued
      // behind it, or the trailing timer puts the last "Downloading …" back
      // on screen after the load has ended. Closing the guard first is what
      // stops a still-running sibling load from writing over it — see the
      // `loading` flag above, and note `clear` deliberately does not consult
      // it.
      loading = false
      stream.clear()
    }
  }

  /**
   * #action
   * Resolves once regions + refNameAliases are set, and rejects with the
   * load failure. Idempotent: concurrent callers share one attempt, and a
   * failed attempt is discarded so the next call retries.
   *
   * The rejection is the authoritative signal for a caller that awaits it.
   * `this.error` mirrors it for reactive consumers only (the UI renders it),
   * and must not be consulted after an await: a concurrent retry clears it,
   * so an awaiter reading it can see a cleared error and mistake a failed
   * load for a successful one.
   */
  load() {
    if (!this.loadingP) {
      // clear any prior failure so a successful retry isn't masked by the
      // stale error left over from the previous attempt
      this.setError(undefined)
      this.loadingP = this.loadPre().catch((e: unknown) => {
        // a load that fails after its config is gone has nobody to tell but
        // whoever awaited it
        if (isAlive(this.configuration)) {
          console.error(e)
          this.setLoadingP(undefined)
          this.setError(e)
        }
        throw e
      })
    }
    return this.loadingP
  }

  /**
   * #getter
   */
  get initialized() {
    return !!this.refNameAliases
  }

  /**
   * #getter
   * note: lowerCaseRefNameAliases not included here: this allows the list
   * of refnames to be just the "normal casing", but things like
   * getCanonicalRefName can resolve a lower-case name if needed
   */
  get allRefNames() {
    return !this.refNameAliases ? undefined : Object.keys(this.refNameAliases)
  }

  /**
   * #getter
   * canonical refName -> every name this assembly has for that sequence,
   * canonical first. The inverse of `refNameAliases`, memoized here because
   * the readers that want it want the whole table (the About dialog's alias
   * listing) rather than one row, and kept alive for a fetch reading it
   * outside any reaction. Undefined until the aliases load.
   */
  get namesByCanonicalRefName() {
    return !this.refNameAliases
      ? undefined
      : groupNamesByCanonicalRefName(this.refNameAliases)
  }

  /**
   * #getter
   */
  get rpcManager(): RpcManager {
    return this.host.rpcManager
  }

  /**
   * #getter
   */
  get refNames() {
    return this.regions?.map(region => region.refName)
  }

  /**
   * #getter
   * what a view of the whole genome shows, in assembly order: the assembled
   * molecules (chromosomes, linkage groups, plasmids, organelle genomes,
   * segments) where the alias source states each sequence's role and they
   * hold most of the bases, leaving out unplaced, unlocalized, alt and
   * patch scaffolds; else every region, as for a scaffold-level assembly
   * whose only assembled molecules are its mitochondrion or plasmids.
   * Empty before the regions load.
   */
  get wholeGenomeRegions() {
    const regions = this.regions ?? []
    const roles = this.sequenceRoles
    const molecules = roles
      ? regions.filter(r => isAssembledMolecule(roles.get(r.refName)))
      : []
    const bases = (rs: readonly BasicRegion[]) =>
      rs.reduce((sum, r) => sum + r.end - r.start, 0)
    return bases(molecules) * 2 > bases(regions) ? molecules : regions
  }

  /**
   * #getter
   * memoized refName -> first region index, so getRefNameColor is O(1)
   * instead of an O(n) indexOf per call (matters for assemblies with many
   * contigs rendered in overview scalebars/rulers)
   */
  get refNameToIndex() {
    const { refNames } = this
    return refNames ? refNameIndexOf(refNames) : undefined
  }

  /**
   * #method
   * Returns the canonical refName for a given alias or refName.
   * Note: The canonical name may differ from what's in the FASTA file when
   * refNameAliases with override:true are configured. To get the name that
   * matches the FASTA file, use getSeqAdapterRefName().
   */
  getCanonicalRefName = (refName: string) => {
    const { refNameAliases, lowerCaseRefNameAliases } = this
    if (!refNameAliases || !lowerCaseRefNameAliases) {
      throw new Error(
        'aliases not loaded, we expect them to be loaded before getCanonicalRefName can be called',
      )
    }
    return canonicalRefNameIn(refNameAliases, lowerCaseRefNameAliases, refName)
  }

  /**
   * #method
   */
  getRefNameColor = (refName: string) => {
    const idx = this.refNameToIndex?.get(refName)
    return idx === undefined
      ? undefined
      : this.refNameColors[idx % this.refNameColors.length]
  }

  /**
   * #method
   * The whole-contig region for a CANONICAL refName — its extents, and so
   * the bounds anything placing a span on it has to clamp into. Undefined
   * before `regions` loads, and for a refName this assembly doesn't have.
   *
   * Reads the `refNameToIndex` memo, which is why this exists rather than
   * each caller writing `assembly.regions?.find(r => r.refName === name)`:
   * five of them did, and that scan is O(contigs) per call on an assembly
   * whose whole point is that it may have thousands.
   */
  getRegionForRefName = (refName: string) => {
    const idx = this.refNameToIndex?.get(refName)
    return idx === undefined ? undefined : this.regions?.[idx]
  }

  /**
   * #method
   * NCBI genetic-code (translation table) id for a refName, from the
   * assembly's `geneticCodes` config map (e.g. a mitochondrial contig = 2).
   * Falls back to the standard code (1) for unlisted refNames.
   */
  getGeneticCodeId = (refName: string) => {
    // inline geneticCodes config wins over the loaded sidecar file
    return lookupGeneticCodeId(refName, this.getCanonicalRefName2, [
      this.getConf('geneticCodes'),
      this.loadedGeneticCodes ?? {},
    ])
  }

  /**
   * #method
   * Given a canonical refName, returns the refName used by the sequence
   * adapter (what's in the FASTA file). Falls back to the input if no
   * mapping exists.
   */
  getSeqAdapterRefName = (canonicalRefName: string) => {
    return (
      this.canonicalToSeqAdapterRefNames?.[canonicalRefName] ?? canonicalRefName
    )
  }

  /**
   * #method
   * The total canonical-refName resolver, for any name arriving from
   * outside — off a feature, out of an RPC result, out of a session spec.
   * A name the assembly does not know comes back unchanged, and so does one
   * asked for before the aliases load, where `getCanonicalRefName` returns
   * `undefined` for the first and throws for the second.
   *
   * The throw is the reason to call this rather than hand-roll
   * `getCanonicalRefName(x) ?? x`: that idiom looks total and is not, and
   * these resolutions sit in getters and render paths that run from the
   * first frame, before the alias file has landed. The comparison
   * downstream may miss on the input for one frame and then re-runs, where
   * a throw out of a getter takes the view down. A caller that needs to
   * know which answer it got checks `initialized`.
   *
   * See getCanonicalRefName() for what canonical means when
   * `refNameAliases` has an `override`.
   */
  getCanonicalRefName2 = (refName: string): string => {
    return this.initialized
      ? this.getCanonicalRefName(refName) || refName
      : refName
  }

  /**
   * #method
   * Whether the refName, canonical or an alias, is a sequence in this
   * assembly. An alias file can name sequences the assembly has no sequence
   * for (hg38's lists 185), and those are not valid.
   */
  isValidRefName = (refName: string) => {
    if (!this.refNameAliases) {
      throw new Error(
        'isValidRefName cannot be called yet, the assembly has not finished loading',
      )
    }
    const canonical = this.getCanonicalRefName(refName)
    return !!canonical && this.getRegionForRefName(canonical) !== undefined
  }

  /**
   * #method
   * Whether the assembly's `circularRefNames` lists this refName, matched
   * through its aliases, or its sequence file declares it circular.
   */
  isCircularRefName = (refName: string) => {
    const canonical = this.getCanonicalRefName2(refName)
    const names = this.getConf('circularRefNames')
    return (
      !!this.circularSequences?.has(canonical) ||
      names.some(name => this.getCanonicalRefName2(name) === canonical)
    )
  }

  /**
   * #method
   * Where a refName — canonical or any alias — sits in this assembly's own
   * order, the order chromosome painting uses to assign palette colors:
   * `refNamePositionIn`, which the tables engine also uses.
   * Undefined before the regions load and for a name the assembly lacks.
   */
  getRefNamePosition = (refName: string) => {
    return refNamePositionIn(
      this.refNameToIndex,
      this.getCanonicalRefName2,
      refName,
    )
  }

  /**
   * #method
   * The other names this assembly has for the same sequence as `refName` —
   * its aliases, whether the name handed in is an alias or the canonical
   * name. `chr1`, `1` and `NC_000001.11` each answer with the other two.
   *
   * Empty for a name this assembly does not have, and also before the
   * aliases load: this resolves through `getCanonicalRefName2` so it can be
   * called from a render, and `initialized` is what distinguishes the two.
   */
  getAliasesForRefName = (refName: string) => {
    const names = this.namesByCanonicalRefName?.get(
      this.getCanonicalRefName2(refName),
    )
    return names ? names.filter(name => name !== refName) : []
  }

  /**
   * #method
   * get Map of `canonical-name -> adapter-specific-name`, memoized per
   * adapter config so concurrent callers share one load
   *
   * The load reports progress (the adapter's index download, or for an
   * in-memory adapter the whole file) through the `statusCallback` of
   * whichever caller started it. The other callers get no progress
   * updates. The callers sharing an entry are almost always the N
   * displayed regions of one display, so their callbacks all write into
   * that display's aggregated status bar, where the first caller already
   * reports for the rest. A listener set per key, with registration and
   * deregistration on settle, would add progress only for a second display
   * on the same file and for a first caller torn down mid-load. The latter
   * is a no-op because the display guards its callbacks with `isAlive`.
   *
   * If per-caller progress is ever needed, the assembly should hold the
   * in-flight status as observable state that consumers read.
   */
  getRefNameMapForAdapter = async (
    adapterConf: AdapterConf,
    options: BaseOptions,
  ): Promise<RefNameAliases> => {
    const { refNameMap } = await this.getRefNamesForAdapter(
      adapterConf,
      options,
    )
    return refNameMap
  }

  /**
   * #method
   * The map above, and beside it every name the adapter's files have for each
   * contig they disagree on.
   */
  getRefNamesForAdapter = (
    adapterConf: AdapterConf,
    options: BaseOptions,
  ): Promise<LoadedRefNames> => {
    const { sessionId } = options
    if (!sessionId) {
      throw new Error('sessionId is required')
    }
    const key = refNameMapKey(adapterConf, options)
    let entry = this.adapterLoads.get(key)
    if (!entry) {
      // evict on failure so a later call can retry
      entry = loadRefNameMap(this, adapterConf, {
        ...options,
        sessionId,
      }).catch((e: unknown) => {
        this.adapterLoads.delete(key)
        throw e
      })
      this.adapterLoads.set(key, entry)
    }
    return entry
  }

  /**
   * #method
   * The empty-intersection verdict for an adapter under this assembly, if
   * the map load reached one. Keyed by `adapterConfigCacheKey`, which is
   * what a track already computes as its `rpcSessionId` — so a track looks
   * up the diagnostic for its adapter with no plumbing between here and it. Undefined
   * until the map has loaded, which is the same instant the track's first
   * fetch resolves.
   */
  getRefNameMismatch = (adapterCacheKey: string) => {
    return this.refNameMismatches.get(adapterCacheKey)
  }

  /**
   * #method
   * The different-build verdict for an adapter under this assembly, kept
   * like `getRefNameMismatch`'s.
   */
  getContigLengthMismatch = (adapterCacheKey: string) => {
    return this.contigLengthMismatches.get(adapterCacheKey)
  }
}
