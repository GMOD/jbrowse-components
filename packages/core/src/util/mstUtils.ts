import {
  findParent,
  getEnv as getEnvMST,
  isStateTreeNode,
} from '@jbrowse/mobx-state-tree'

import { hashCode } from './hashCode.ts'
import { cachedParent, findParentThatIs } from './parentWalk.ts'
import {
  addOrReplaceView,
  isDisplayModel,
  isSessionModel,
  isTrackModel,
  isViewModel,
} from './types/index.ts'

import type PluginManager from '../PluginManager.ts'
import type {
  AbstractDisplayModel,
  AbstractSessionModel,
  AbstractViewContainer,
  AbstractTrackModel,
  AbstractViewModel,
} from './types/index.ts'
import type {
  AssemblyHost,
  RenderingServices,
} from './types/renderingServices.ts'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export {
  findParentThat,
  findParentThatIs,
  getRpcSessionId,
} from './parentWalk.ts'

const containingDisplayCache = new WeakMap<
  IAnyStateTreeNode,
  AbstractDisplayModel
>()
const containingTrackCache = new WeakMap<
  IAnyStateTreeNode,
  AbstractTrackModel
>()
const containingViewCache = new WeakMap<IAnyStateTreeNode, AbstractViewModel>()
const sessionCache = new WeakMap<IAnyStateTreeNode, AbstractSessionModel>()

/**
 * #api core/util
 * Returns the JBrowse session model for any node in the state tree. Throws if
 * the node has no session ancestor.
 */
export function getSession(node: IAnyStateTreeNode): AbstractSessionModel {
  return cachedParent(
    sessionCache,
    node,
    () => findParentThatIs(node, isSessionModel),
    'no session model found!',
  )
}

/**
 * #api core/util
 * Returns the view model that contains the given node. Throws if the node has no
 * containing view.
 */
export function getContainingView(node: IAnyStateTreeNode): AbstractViewModel {
  return cachedParent(
    containingViewCache,
    node,
    () => findParentThatIs(node, isViewModel),
    'no containing view found',
  )
}

/**
 * #api core/util
 * Returns the track model that contains the given node. Throws if the node has
 * no containing track.
 */
export function getContainingTrack(
  node: IAnyStateTreeNode,
): AbstractTrackModel {
  return cachedParent(
    containingTrackCache,
    node,
    () => findParentThatIs(node, isTrackModel),
    'no containing track found',
  )
}

/**
 * #api core/util
 * Write the containing track's config to the session now, not after the
 * session's 400 ms wait, so an edit is one undo step the moment it lands: every writer
 * of a row arrangement, a lane choice or an axis setting calls it (ADR-157).
 * Does nothing for a node outside a track.
 */
export function persistTrackConfigNow(node: IAnyStateTreeNode) {
  findParent(node, isTrackModel)?.persistConfigurationNow?.()
}

/**
 * #api core/util
 * Returns the display model that contains the given node. Throws if the node has
 * no containing display.
 */
export function getContainingDisplay(
  node: IAnyStateTreeNode,
): AbstractDisplayModel {
  return cachedParent(
    containingDisplayCache,
    node,
    () => findParentThatIs(node, isDisplayModel),
    'no containing display found',
  )
}

/**
 * #api core/util
 * The host's assembly manager, for a module that resolves names and nothing
 * else.
 *
 * Unlike the accessors in `sessionServices.ts` this one gives the caller no
 * smaller type graph — an `AssemblyManager` is an MST model a `PluginManager`
 * built, so naming it costs what naming a session costs. It is here to say
 * which service is wanted, and because that cost is the finding: the assembly
 * manager is the one thing on `AbstractSessionModel` a third-party host cannot
 * simply implement.
 */
export function getAssemblyHost(node: IAnyStateTreeNode): AssemblyHost {
  return getSession(node)
}

/**
 * #api core/util
 * Everything a display needs of its host in order to draw a region: the
 * assemblies, the RPC entry point and the colors.
 */
export function getRenderingServices(
  node: IAnyStateTreeNode,
): RenderingServices {
  return getSession(node)
}

/**
 * #api core/util
 * `refName` as the assembly `assemblyName` names it, whichever alias it is
 * written as. It comes back as written before the aliases load, for a refName
 * the assembly lacks, and for an assembly the session lacks.
 */
export function canonicalRefNameOn(
  assemblyName: string | undefined,
  refName: string,
  assemblyManager: {
    get: (
      name: string,
    ) => { getCanonicalRefName2: (refName: string) => string } | undefined
  },
): string {
  const assembly = assemblyName ? assemblyManager.get(assemblyName) : undefined
  return assembly?.getCanonicalRefName2(refName) ?? refName
}

/**
 * #api core/util
 * The assembly of the containing view that `node`'s track is on, or `node`
 * itself where it is the track, as the view spells it: the genome a refName
 * written for the track means where a view shows two. The view's first for a
 * node outside a track.
 */
export function viewAssemblyNameFor(
  node: IAnyStateTreeNode,
): string | undefined {
  const track = isTrackModel(node) ? node : findParent(node, isTrackModel)
  return track?.viewAssemblyName ?? getContainingView(node).assemblyNames?.[0]
}

/**
 * #api core/util
 * Resolve user-authored refName text against the assembly of the view
 * containing `node`, resolving aliases and casing together. Falls back to the
 * input when the assembly is absent or its aliases have not loaded.
 *
 * Uses the view's assembly the track is on (`viewAssemblyNameFor`), because
 * displayed regions, loaded regions and blocks all use the refNames the view
 * laid out.
 *
 * Call it wherever a refName a *person* wrote is about to be compared against
 * regions, features or blocks, which use the assembly's canonical name. A
 * refName a display copied off a region is already canonical. One from a
 * session spec, a config slot or a URL is whatever the author typed.
 *
 * Without it, matching depends on the assembly: `chr12` matches on an assembly
 * canonicalized `chr12` and matches nothing on one canonicalized `12`. The
 * same spec key works on one config and does nothing on the next, with no
 * error.
 *
 * Resolves through `getCanonicalRefName2`, which falls back to the input
 * instead of throwing when a spec is read before the alias file has loaded.
 * The getters that read user specs run from the first render.
 *
 * Takes a refName, not a spec that might hold one. The resolver calls
 * `refName.toLowerCase()`, so any other value throws once the aliases have
 * loaded, and a caller reading an untyped `frozen` slot must first check that
 * the value is a refName.
 */
export function canonicalizeViewRefName(
  node: IAnyStateTreeNode,
  refName: string,
): string {
  const { assemblyManager } = getSession(node)
  return canonicalRefNameOn(viewAssemblyNameFor(node), refName, assemblyManager)
}

/**
 * #api core/util
 * Returns the MST environment for a node, which holds the `pluginManager`.
 */
export function getEnv(obj: IAnyStateTreeNode) {
  return getEnvMST<{ pluginManager: PluginManager }>(obj)
}

/**
 * #api core/util
 * `addOrReplaceView` for view types whose state model may be lazily loaded;
 * the synchronous `addOrReplaceView` requires it loaded already.
 */
export async function launchOrReplaceView(args: {
  session: AbstractViewContainer
  typeName: string
  initialState?: Record<string, unknown>
  replacing?: AbstractViewModel
}) {
  // a test's fake session is not an MST node; addView's own guard is the
  // error path there
  if (isStateTreeNode(args.session)) {
    const { pluginManager } = getEnvMST<{ pluginManager?: PluginManager }>(
      args.session,
    )
    await pluginManager?.getViewType(args.typeName).loadStateModel()
    // the displays of the tracks a launch opens with are dynamic imports too
    await pluginManager?.preloadSessionTypes({
      views: [{ type: args.typeName, ...args.initialState }],
    })
  }
  return addOrReplaceView(args)
}

export { hashCode }

export function objectHash(obj: object) {
  return `${hashCode(JSON.stringify(obj))}`
}
