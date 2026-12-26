import { computed, makeObservable, when } from 'mobx'

import { readConfObject } from '../configuration/index.ts'
import { isObject } from '../util/objectUtils.ts'
import { Assembly } from './assembly.ts'
import { indexAssemblyNames } from './indexAssemblyNames.ts'

import type PluginManager from '../PluginManager.ts'
import type RpcManager from '../rpc/RpcManager.ts'
import type { StatusCallback } from '../util/progress.ts'
import type { BaseAssemblyConfigModel } from './assemblyConfigSchema.ts'

type AdapterConf = Record<string, unknown>

// the root model the assemblyManager serves, covering only the fields read here
export interface AssemblyManagerHost {
  rpcManager: RpcManager
  jbrowse: { assemblies: BaseAssemblyConfigModel[] }
  session?: {
    sessionAssemblies?: BaseAssemblyConfigModel[]
    temporaryAssemblies?: BaseAssemblyConfigModel[]
    // only `loading` is read: a connection mid-fetch is something that could
    // still add an assembly, and settleAssemblyResolution waits for that to
    // finish rather than for a timeout
    connectionInstances?: { loading: boolean }[]
  }
}

export interface AssemblyBaseOpts {
  signal?: AbortSignal
  sessionId: string
  statusCallback?: StatusCallback
}

// How long waitForAssembly gives a handler that did NOT return a promise.
// Nothing about such a handler is observable — it was told a name and said
// nothing back — so there is no event to wait on and the only choices are a
// clock or giving up immediately, which would break a fire-and-forget handler
// that resolves the name a moment later. A handler that returns a promise gets
// waited on properly and never reaches this.
const UNDECLARED_HANDLER_GRACE_MS = 10000

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return isObject(value) && typeof value.then === 'function'
}

interface AssemblyReport {
  /** at least one handler was called, i.e. somebody might be working on it */
  handled: boolean
  /** the promise a handler returned, settling when it has finished trying */
  claim?: Promise<void>
  /** the claim has not settled, so the handler is still trying */
  trying?: boolean
}

/**
 * Per-session record of the `Core-handleUnrecognizedAssembly` reports this
 * manager has made, and of what the handlers said back.
 *
 * Each name is reported once. Handlers resolve a name asynchronously and out of
 * band — the hubs plugin probes a url and adds a connection — and the assembly
 * turning up is itself the reactive signal, so there is nothing for a second
 * report to accomplish. `get` is called from render paths and computeds, so
 * without this every re-render re-reported, and a handler that answers by
 * fetching re-fetched: for exactly the names nothing can supply (a session
 * naming a genome this host has never heard of) that is an unbounded stream of
 * requests.
 *
 * A handler may return a promise, which is its statement that it is working on
 * the name and that resolution is over when the promise settles. That is what
 * lets `waitForAssembly` wait on an event rather than on a clock, so the promise
 * should cover everything the handler does before the session gains anything
 * observable — for a handler that adds a connection, at least the probe that
 * decides whether to add one. The value is remembered here, so a later waiter
 * can await the same attempt the first lookup started.
 *
 * Keyed on the session node so replacing the session (`setSession`) starts
 * over: the connections and session assemblies a handler created for the old
 * session went with it, so a name it already answered for has to be answerable
 * again. Undo or a closed connection takes them away within one session, so a
 * view being opened starts over too, by `forgetUnrecognized`.
 *
 * Not observable state: `get` records into this from inside a derivation, where
 * writing an observable would be a state change inside a computed.
 */
function createUnrecognizedAssemblyReports() {
  let current: unknown
  const reports = new Map<string, AssemblyReport>()

  return {
    /**
     * Report `name` via `fire`, once per session, and keep what came back.
     * `handlerCount` separates "every handler declined" from "nobody
     * listening": the folded result is the same either way, and only the first
     * is worth waiting out.
     */
    report(
      session: unknown,
      name: string,
      handlerCount: number,
      fire: () => unknown,
    ) {
      if (current !== session) {
        current = session
        reports.clear()
      }
      if (reports.has(name)) {
        return
      }
      const report: AssemblyReport = { handled: handlerCount > 0 }
      // recorded before firing: a handler that synchronously reads back through
      // `get` must not re-enter and report the same name again
      reports.set(name, report)
      const result = fire()
      if (isThenable(result)) {
        // a rejection is the handler's own to log; here it only means "done"
        report.trying = true
        const done = () => {
          report.trying = false
        }
        report.claim = Promise.resolve(result).then(done, done)
      }
    },

    /**
     * let every name be reported once more, but one a handler is still trying,
     * which a second view opened on it waits for too
     */
    clear() {
      for (const [name, report] of reports) {
        if (!report.trying) {
          reports.delete(name)
        }
      }
    },

    /** what `report` recorded for `name` under `session`, if anything */
    reportFor(
      session: unknown,
      name: string,
    ): { handled: boolean; claim?: Promise<void> } | undefined {
      return current === session ? reports.get(name) : undefined
    },
  }
}

/**
 * #stateModel AssemblyManager
 * Keeps an `Assembly` for each assembly in the config and the session, and
 * looks one up by name or alias. A loaded assembly's regions, aliases and
 * refName maps hold until a page reload, even after an Assembly Editor edit: a
 * reload reaction and load epoch for live edits were built and backed out.
 */
export default class AssemblyManager {
  private readonly host: AssemblyManagerHost

  private readonly pluginManager: PluginManager

  /**
   * rate limiter for `get`'s `Core-handleUnrecognizedAssembly` reports, so
   * each unknown name reaches the extension point once per session
   */
  private readonly unrecognizedReports = createUnrecognizedAssemblyReports()

  /**
   * The Assembly of each config node. Keyed by the node, so an assembly keeps
   * what it loaded while other assemblies come and go, and a new config under
   * an old name (another session's) starts from nothing.
   */
  private readonly built = new WeakMap<BaseAssemblyConfigModel, Assembly>()

  constructor(host: AssemblyManagerHost, pluginManager: PluginManager) {
    this.host = host
    this.pluginManager = pluginManager
    makeObservable(this, {
      assemblyList: computed,
      confByName: computed,
      assemblies: computed,
      assemblyNamesList: computed,
    })
  }

  private assemblyOf(conf: BaseAssemblyConfigModel) {
    let assembly = this.built.get(conf)
    if (!assembly) {
      assembly = new Assembly(conf, this.pluginManager, this.host)
      this.built.set(conf, assembly)
    }
    return assembly
  }

  // `get` without the report to Core-handleUnrecognizedAssembly
  private lookup(asmName: string) {
    const conf = this.confByName.get(asmName)
    return conf && this.assemblyOf(conf)
  }

  /**
   * #getter
   * combined jbrowse.assemblies, session.sessionAssemblies, and
   * session.temporaryAssemblies
   */
  get assemblyList(): BaseAssemblyConfigModel[] {
    const {
      jbrowse: { assemblies },
      session: { sessionAssemblies = [], temporaryAssemblies = [] } = {},
    } = this.host
    return [...assemblies, ...sessionAssemblies, ...temporaryAssemblies]
  }

  /**
   * #getter
   * Every name in the configs: each assembly's `name` and its `aliases`,
   * mapped to its config
   */
  get confByName(): Map<string, BaseAssemblyConfigModel> {
    return indexAssemblyNames(this.assemblyList, conf => ({
      name: readConfObject(conf, 'name'),
      aliases: readConfObject(conf, 'aliases'),
    }))
  }

  /**
   * #getter
   * Each config's assembly, built but not necessarily loaded
   */
  get assemblies(): Assembly[] {
    return this.assemblyList.map(conf => this.assemblyOf(conf))
  }

  /**
   * #getter
   * Each config's own name, without aliases
   */
  get assemblyNamesList(): string[] {
    return this.assemblyList.map(conf => readConfObject(conf, 'name'))
  }

  /**
   * #method
   */
  getCanonicalAssemblyName(asmName: string): string | undefined {
    const conf = this.confByName.get(asmName)
    return conf && readConfObject(conf, 'name')
  }

  /**
   * #method
   */
  getDisplayName(asmName: string) {
    return this.lookup(asmName)?.displayName || asmName
  }

  /**
   * #method
   * The assembly `asmName` names, or undefined. For a name the manager has
   * no assembly for, calls `Core-handleUnrecognizedAssembly` so a plugin
   * can supply it. That side effect is unwanted for a caller only asking
   * *whether* the session has the assembly, which should use {@link has}.
   * Each name is reported at most once per session, since a handler resolves
   * it out of band and the assembly turning up is itself the reactive signal.
   */
  get(asmName: string) {
    const assembly = this.lookup(asmName)
    if (!assembly && asmName) {
      // Extension point for loading unrecognized assemblies. Allows
      // plugins to provide custom logic for assembly resolution.
      //
      // A handler normally works out of band — adding a connection, say —
      // and the assembly turning up is what this manager reacts to, so
      // nothing here reads a result. But a handler that returns a promise
      // is telling waitForAssembly when it has finished trying, which is
      // the difference between waiting on an event and waiting on a
      // clock; unrecognizedReports keeps it, and keeps each name
      // from being reported more than once per session.
      const { session } = this.host
      const point = 'Core-handleUnrecognizedAssembly'
      this.unrecognizedReports.report(
        session,
        asmName,
        this.pluginManager.extensionPointCallbackCount(point),
        () =>
          this.pluginManager.evaluateExtensionPoint(
            /** #extensionPoint Core-handleUnrecognizedAssembly | sync | Supply an assembly config when a referenced assembly is unknown. May return a promise settling when the handler has finished trying, so waitForAssembly can stop waiting without a timeout */
            'Core-handleUnrecognizedAssembly',
            undefined,
            {
              assemblyName: asmName,
              session,
            },
          ),
      )
    }
    return assembly
  }

  /**
   * #method
   * Let `get` report each unknown name once more. The session calls this as it
   * opens a view, whose genome it may have had supplied before and lost to an
   * undo or a closed connection.
   */
  forgetUnrecognized() {
    this.unrecognizedReports.clear()
  }

  /**
   * #method
   * Whether the session has this assembly. Use this, not `get`, to ask
   * only whether the assembly is present: `!has(name)` is exactly the
   * condition under which `get` reports `name` to
   * `Core-handleUnrecognizedAssembly`, so probing with `get` tells every
   * installed plugin to go resolve a name that a caller supplying the
   * assembly itself (a hub connection, MAF row navigation) is about to
   * create.
   */
  has(asmName: string): boolean {
    return this.confByName.has(asmName)
  }

  /**
   * #method
   * The first of `asmNames` that hasn't finished loading — the one a view
   * blocked on them is waiting for, and whose `statusMessage` /
   * `statusProgress` its spinner should show. Returns the assembly itself
   * (a stable reference, so a consuming getter doesn't invalidate on every
   * read) or undefined once they are all loaded.
   *
   * Does not call `get`: a view's loading getter
   * runs during render, and `get` reports an unknown name to
   * `Core-handleUnrecognizedAssembly`, whose handler may add a connection
   * to the session mid-render.
   */
  loadingAssembly(asmNames: string[]) {
    // an unknown name is skipped: find() would hand back its undefined,
    // which reads as "all loaded" ahead of one still loading
    return asmNames
      .map(name => this.lookup(name))
      .find(asm => asm !== undefined && !asm.initialized)
  }

  get rpcManager(): RpcManager {
    return this.host.rpcManager
  }

  /**
   * #method
   * Wait out whatever might still be about to supply `assemblyName`, and
   * resolve once nothing is.
   *
   * Resolution is a chain of events, not a duration: a handler probes and
   * adds a connection, the connection fetches a config, the config's
   * assemblies are added to the session. Each link is observable, so this
   * method waits on each instead of guessing a delay.
   *
   * - the handler's promise, if it returned one, covers the part before
   *   the session gains anything to watch (the hubs plugin's HEAD probe)
   * - any connection still fetching could be providing the assembly, so its
   *   `loading` flag going false is the next event. Every loading
   *   connection counts, not just one naming this assembly: a connection
   *   config need not declare what it will turn out to provide, and waiting
   *   for one connection too many costs a moment while missing one returns
   *   the wrong answer.
   *
   * A handler that returned nothing gets {@link UNDECLARED_HANDLER_GRACE_MS}
   * instead, because it left nothing to wait on.
   */
  async settleAssemblyResolution(assemblyName: string) {
    const { session } = this.host
    // has(), not get(): a predicate `when`
    // re-evaluates should stay pure, and the report get() would make has
    // already been made by waitForAssembly
    const present = () => this.has(assemblyName)
    if (present()) {
      return
    }
    const report = this.unrecognizedReports.reportFor(session, assemblyName)
    if (report?.claim) {
      await report.claim
    } else if (report?.handled) {
      await when(present, { timeout: UNDECLARED_HANDLER_GRACE_MS }).catch(
        () => {},
      )
    }
    // Nothing left that could still produce it. Both clauses are things
    // that end on their own, so this needs no bound of its own.
    const settled = () =>
      // a connection mid-fetch could be carrying it. Every loading
      // connection counts, not just one naming this assembly: a connection
      // config need not declare what it will turn out to provide, and
      // waiting for one connection too many costs a moment while missing
      // one returns the wrong answer.
      !session?.connectionInstances?.some(conn => conn.loading)
    if (!present()) {
      await when(() => present() || settled())
    }
  }

  /**
   * #method
   * use this method instead of assemblyManager.get(assemblyName) to get an
   * assembly with regions loaded
   */
  async waitForAssembly(assemblyName: string) {
    if (!assemblyName) {
      throw new Error('no assembly name supplied to waitForAssembly')
    }
    // get() rather than a bare map read: an unknown name has to reach
    // Core-handleUnrecognizedAssembly before there is anything to wait for
    let assembly = this.get(assemblyName)
    if (!assembly) {
      await this.settleAssemblyResolution(assemblyName)
      assembly = this.get(assemblyName)
    }

    if (!assembly) {
      return undefined
    }
    // load() resolves only after setLoaded (regions + refNameAliases) has
    // run and rejects on failure, so awaiting the promise is enough: no
    // extra reactive wait, and no error check, needed
    await assembly.load()
    return assembly
  }

  /**
   * #method
   * {@link waitForAssembly}, but a name that cannot be resolved is an error
   * rather than an `undefined` for the caller to interpret.
   *
   * Use it where a missing assembly produces a wrong result with no error.
   * A refName map is one case: an empty map means an adapter gets queried
   * with un-renamed refNames, finds nothing, and the track draws blank.
   * Throwing here shows the assembly name to the user, who can add the
   * assembly or fix the track.
   *
   * `waitForAssembly` returns only once every handler and connection that
   * could supply the name has finished, so an unresolved name here is
   * final and throwing does not race a late load.
   */
  async requireAssembly(assemblyName: string) {
    const assembly = await this.waitForAssembly(assemblyName)
    if (!assembly) {
      throw new Error(
        `assembly "${assemblyName}" could not be resolved: it is not one of this session's assemblies and nothing supplied it`,
      )
    }
    return assembly
  }

  /**
   * #method
   * The refName map for an adapter under `assemblyName`. Throws if the
   * assembly cannot be resolved — see {@link requireAssembly}. No
   * `assemblyName` at all is not a failure, just nothing to rename.
   */
  async getRefNameMapForAdapter(
    adapterConf: AdapterConf,
    assemblyName: string | undefined,
    opts: AssemblyBaseOpts,
  ) {
    if (assemblyName) {
      const asm = await this.requireAssembly(assemblyName)
      return asm.getRefNameMapForAdapter(adapterConf, opts)
    }
    return {}
  }

  /**
   * #method
   */
  isValidRefName(refName: string, assemblyName: string) {
    const assembly = this.get(assemblyName)
    if (assembly) {
      return assembly.isValidRefName(refName)
    }
    throw new Error(
      `Failed to look up refName:${refName} on assemblyName:${assemblyName} (assembly does not exist)`,
    )
  }
}
