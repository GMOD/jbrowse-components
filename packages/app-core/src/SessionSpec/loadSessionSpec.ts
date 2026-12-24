import {
  isSessionWithAddAssembly,
  isSessionWithAddSessionTrack,
} from '@jbrowse/core/util'
import {
  legacyInitMessage,
  unknownKeysMessage,
} from '@jbrowse/core/util/withLaunchInput'
import { isAlive, isStateTreeNode } from '@jbrowse/mobx-state-tree'
import { when } from 'mobx'

import { arrangeAuthoredLayout } from '../WorkspaceLayout/arrangeAuthoredLayout.ts'

import type { LayoutNode, ViewSpec } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { AbstractSessionModel } from '@jbrowse/core/util'

// A spec `sessionConnections` needs a session that can both register a
// connection config and instantiate it. Declared here rather than reused from
// core's SessionWithConnectionEditing because a spec carries plain JSON
// snapshots rather than built config models, and because `silent` — the option
// that stops a connection opening its own view over the spec's — is a web
// session's, not the base interface's.
interface SessionWithSpecConnections {
  // `addConnectionConf` puts the config wherever *this user's* edits go, which
  // in jbrowse-web's admin mode is the config.json served to everyone. A spec
  // key named `sessionConnections` means the session, whoever is looking, so
  // prefer the session-scoped adder where the application has one. Everywhere
  // else (Desktop, the embedded products) there is only one place a connection
  // can live and `addConnectionConf` is it.
  addSessionConnectionConf?: (
    conf: Record<string, unknown>,
  ) => AnyConfigurationModel
  addConnectionConf: (conf: Record<string, unknown>) => AnyConfigurationModel
  makeConnection: (
    conf: AnyConfigurationModel,
    initialSnapshot?: { silent?: boolean },
  ) => void
  connectionInstances: { loading: boolean }[]
}
function isSessionWithSpecConnections(
  session: AbstractSessionModel,
): session is AbstractSessionModel & SessionWithSpecConnections {
  return (
    'addConnectionConf' in session &&
    'makeConnection' in session &&
    'connectionInstances' in session
  )
}

/**
 * Register `&sessionTracks=` / a spec's `sessionTracks` into a session.
 *
 * Exported because jbrowse-web's default session adds a link's
 * `&sessionTracks=` too and must not reimplement it.
 *
 * A track that fails to register does not cost the caller the rest of them —
 * same reasoning as the per-connection and per-view try/catch around it, one
 * layer down.
 */
export function addSessionTracks(
  session: AbstractSessionModel | undefined,
  tracks: Record<string, unknown>[],
) {
  if (!tracks.length) {
    return
  }
  if (!isSessionWithAddSessionTrack(session)) {
    session?.notifyError(
      'This link has "sessionTracks", but this application cannot add tracks to a session',
    )
    return
  }
  for (const track of tracks) {
    const label = typeof track.trackId === 'string' ? track.trackId : '?'
    try {
      session.addSessionTrackConf(track)
    } catch (e) {
      console.error(e)
      session.notifyError(
        `Track "${label}" has an invalid configuration: ${e}`,
        e,
      )
    }
  }
}

// A connection supplies assemblies and tracks that the spec's views go on to
// reference by name, and it supplies them from a fetch. Launching a view before
// that fetch lands gives it an assembly that doesn't exist yet ("Assembly X not
// found") and a `tracks` list whose ids don't resolve yet.
//
// Causal, not timed: every connection reports `loading` from its own
// afterAttach until its connect() promise settles, success or failure, so this
// proceeds the moment the last one is done and never waits on one that failed.
// A session destroyed mid-wait (a StrictMode remount, a session swap) resolves
// it too — reading a detached node throws, and here that would land in the
// caller's catch and report a spurious error against the *new* session.
async function whenConnectionsSettle(
  session: AbstractSessionModel & SessionWithSpecConnections,
) {
  // isStateTreeNode first: the liveness question only applies to a real MST
  // session, and this is called with plain object sessions under test
  const gone = () => isStateTreeNode(session) && !isAlive(session)
  await when(
    () => gone() || session.connectionInstances.every(conn => !conn.loading),
  )
  return !gone()
}

function unknownViewTypesMessage(types: string[]) {
  return `Unknown view type(s) in session spec: ${types.join(', ')}. The plugin providing the view may be missing, or the type may be misspelled.`
}

function noLauncherMessage(types: string[]) {
  return `View type(s) ${types.join(', ')} cannot be launched from a session spec: no LaunchView extension point is registered for them.`
}

/**
 * Why one view type cannot launch from a spec here, or nothing. Two causes,
 * two messages: the type is unknown at all (a typo, or a plugin that was not
 * loaded), or it exists but nothing taught it how to launch from a spec, which
 * only the view's plugin can fix.
 */
export function viewTypeProblem(pluginManager: PluginManager, type: string) {
  if (pluginManager.extensionPoints.has(`LaunchView-${type}`)) {
    return undefined
  }
  // the record's `has`, not getElementType, which throws on an unregistered
  // name rather than returning undefined
  return pluginManager.getElementTypeRecord('view').has(type)
    ? noLauncherMessage([type])
    : unknownViewTypesMessage([type])
}

// v4 nested a view's settings under `init`. A spec never becomes a snapshot, so
// `withLaunchInput`'s unwrap never runs on one and this surface does it itself,
// in the same order: the flat spelling wins.
function flattenSpecView(spec: ViewSpec): ViewSpec {
  const { init, ...view } = spec
  if (init) {
    console.warn(legacyInitMessage(view.type))
  }
  return init ? { ...init, ...view } : view
}

/**
 * A spec view entry as its launcher takes it, and what its type does not take.
 *
 * The same classification a view snapshot gets, run here because a spec never
 * becomes one: `LaunchView-<type>` takes these keys as arguments, so
 * `withLaunchInput`'s partition never sees them and nothing names a typo.
 * `{type: 'LinearGenomeView', asembly: 'volvox'}` reported only the launcher's
 * downstream "No assembly provided", on the one surface written by hand with no
 * compiler and no editor behind it.
 *
 * A view type that registers no launch keys classifies nothing: its launcher's
 * vocabulary is undeclared, so every argument would read as a typo. A lazily
 * registered type declares its properties on a state model that is not loaded
 * yet, so it is loaded first — the launch would have loaded it anyway.
 */
export async function launchableSpecView(
  pluginManager: PluginManager,
  spec: ViewSpec,
): Promise<{ view: ViewSpec; problem?: string }> {
  const flat = flattenSpecView(spec)
  if (!pluginManager.getElementTypeRecord('view').has(flat.type)) {
    return { view: flat }
  }
  const viewType = pluginManager.getViewType(flat.type)
  await viewType.loadStateModel()
  const accepted = viewType.acceptedKeys
  if (!accepted) {
    return { view: flat }
  }
  const { view, problem } = readAssemblyNames(flat, accepted)
  const { type, ...keyed } = view
  const unknown = Object.keys(keyed).filter(key => !accepted.includes(key))
  const problems = [
    ...(unknown.length ? [unknownKeysMessage(type, unknown)] : []),
    ...(problem ? [problem] : []),
  ]
  return { view, problem: problems.join('; ') || undefined }
}

// An agent reads `assemblyNames` off the live view and writes it back into a
// spec, where the key the entry takes is `assembly`. One name is that assembly;
// several are a question one view cannot answer.
function readAssemblyNames(
  view: ViewSpec,
  accepted: string[],
): { view: ViewSpec; problem?: string } {
  const { assemblyNames, ...rest } = view
  // Array.isArray, not a length check: a hand-written `assemblyNames: 'volvox'`
  // has a length too, and reached .join below — a throw, which this one outer
  // catch turns into every remaining view and the layout being lost
  if (
    !Array.isArray(assemblyNames) ||
    !assemblyNames.length ||
    !accepted.includes('assembly') ||
    accepted.includes('assemblyNames')
  ) {
    return { view }
  }
  return assemblyNames.length === 1
    ? { view: { ...rest, assembly: rest.assembly ?? assemblyNames[0] } }
    : {
        view: rest,
        problem: `${view.type} takes one "assembly", and assemblyNames names ${assemblyNames.length} (${assemblyNames.join(', ')}) — pass assembly, one view per assembly`,
      }
}

/**
 * Launch one spec view into the session through its `LaunchView-<type>`
 * extension point, the same door `loadSessionSpec` uses for each of its views
 * — so `jb.addView` and a spec agree on what a view entry means, a
 * ProteinView's `connectedView` included.
 *
 * Strict so a launch handler that throws (missing/invalid assembly, unresolved
 * track, ...) is returned as a failure instead of being swallowed by the plain
 * extension-point runner, which would leave a silent empty session. A handler
 * that legitimately no-ops returns normally and is unaffected.
 *
 * `created` is EVERY view the launch added, in creation order: a connected
 * ProteinView creates its genome view and then itself. `view` is the entry's
 * own, the one of the spec's type, which is where `displayName` goes — it used
 * to land on the genome view a ProteinView opened first, and the structure came
 * up unnamed. `type` is the dispatch key, not a setting: forwarding it
 * would land in the view's launch blob and trip the "ignored unknown key(s):
 * type" warning meant to catch typos.
 */
export async function launchSpecView(
  session: AbstractSessionModel | undefined,
  pluginManager: PluginManager,
  spec: ViewSpec,
) {
  const { type, displayName, ...view } = spec
  const before = new Set(session?.views.map(v => v.id))
  let failure: { message: string; cause: unknown } | undefined
  try {
    await pluginManager.evaluateAsyncExtensionPointStrict(
      `LaunchView-${type}`,
      {
        ...view,
        session,
      },
    )
  } catch (e) {
    console.error(e)
    failure = { message: `Failed to launch ${type} view: ${e}`, cause: e }
  }
  const created = session?.views.filter(v => !before.has(v.id)) ?? []
  const named = created.find(v => v.type === type) ?? created[0]
  if (named && displayName) {
    named.setDisplayName(displayName)
  }
  return { created, view: named, ...(failure ? { failure } : {}) }
}

// use extension point named e.g. LaunchView-LinearGenomeView to initialize an
// LGV session
export interface SessionSpec {
  views: ViewSpec[]
  sessionAssemblies?: Record<string, unknown>[]
  sessionConnections?: Record<string, unknown>[]
  sessionTracks?: Record<string, unknown>[]
  layout?: LayoutNode
  sessionName?: string
}

const SPEC_KEYS = [
  'views',
  'sessionAssemblies',
  'sessionConnections',
  'sessionTracks',
  'layout',
  'sessionName',
]

export async function loadSessionSpec(
  spec: SessionSpec,
  pluginManager: PluginManager,
) {
  const {
    views,
    sessionAssemblies = [],
    sessionConnections = [],
    sessionTracks = [],
    layout,
    sessionName,
  } = spec
  const rootModel = pluginManager.rootModel!

  try {
    rootModel.setSession?.({
      name: sessionName ?? `New session ${new Date().toLocaleString()}`,
    })

    const { session } = rootModel
    // `tracks` for sessionTracks, `assemblies` for sessionAssemblies, `name`
    // for sessionName: a top-level key this spec does not define used to be
    // dropped by the destructure above with nothing said, on the one door every
    // agent-facing text names first. Reported like the misplaced keys below,
    // rather than thrown, so the rest of the spec still loads.
    const unknownKeys = Object.keys(spec).filter(
      key => !SPEC_KEYS.includes(key),
    )
    if (unknownKeys.length) {
      session?.notifyError(
        `${unknownKeysMessage('Session spec', unknownKeys)} — it takes ${SPEC_KEYS.join(', ')}`,
      )
    }
    // Assemblies first: sessionTracks and the views below reference them by
    // name, so a self-contained spec (novel assemblies + their tracks, no
    // hosted config) resolves only if the assemblies exist before either runs.
    if (isSessionWithAddAssembly(session)) {
      // Per-assembly, like connections and tracks below: an invalid config
      // fails the array's MST type check and would otherwise cost the spec
      // everything after it
      for (const assembly of sessionAssemblies) {
        try {
          session.addSessionAssembly(assembly)
        } catch (e) {
          console.error(e)
          const label = typeof assembly.name === 'string' ? assembly.name : '?'
          session.notifyError(
            `Assembly "${label}" has an invalid configuration: ${e}`,
            e,
          )
        }
      }
    }
    // Connections after the assemblies (a connection config may name one the
    // spec defines) and before the tracks and views, which are what reference
    // the assemblies and tracks a connection brings in.
    if (sessionConnections.length) {
      if (session && isSessionWithSpecConnections(session)) {
        // A connection type nothing registered is a typo or a missing plugin,
        // the same authoring slip the view check below reports. Caught here
        // because the config would otherwise fail the connection array's MST
        // union check and throw past every per-key guard to the catch at the
        // bottom, costing the spec its tracks, its views and its layout over
        // one bad entry — and reporting it as a raw union-type dump.
        const connectionTypes = pluginManager.getElementTypeRecord('connection')
        for (const conf of sessionConnections) {
          const { type } = conf
          const label =
            typeof conf.connectionId === 'string' ? conf.connectionId : '?'
          if (typeof type !== 'string' || !connectionTypes.has(type)) {
            session.notifyError(
              `Session spec connection "${label}" has ${
                typeof type === 'string'
                  ? `unknown type "${type}". The plugin providing the connection may be missing, or the type may be misspelled.`
                  : 'no "type".'
              }`,
            )
            continue
          }
          // Per-connection, for the same reason each view gets its own: one
          // unusable connection shouldn't cost the spec everything after it.
          try {
            // silent whenever the spec launches views of its own: a connection
            // that opens one on connect (a single-file UCSC hub goes to its
            // `defaultPos`) would otherwise open a second view competing with
            // the one the spec asked for. With no views the spec is only asking
            // to attach the connection, so let it do its own thing.
            session.makeConnection(
              session.addSessionConnectionConf
                ? session.addSessionConnectionConf(conf)
                : session.addConnectionConf(conf),
              { silent: views.length > 0 },
            )
          } catch (e) {
            console.error(e)
            session.notifyError(
              `Connection "${label}" has an invalid configuration: ${e}`,
              e,
            )
          }
        }
      } else {
        session?.notifyError(
          'Session spec has "sessionConnections", but this application cannot add connections to a session',
        )
      }
    }
    addSessionTracks(session, sessionTracks)

    // A view type with no registered LaunchView-<type> extension point makes
    // evaluateAsyncExtensionPoint a silent no-op, leaving an empty session with
    // no diagnostic. Reported once per type, not per view.
    const viewTypes = pluginManager.getElementTypeRecord('view')
    const notLaunchable = [
      ...new Set(
        views.flatMap(view =>
          viewTypeProblem(pluginManager, view.type) ? [view.type] : [],
        ),
      ),
    ]
    const unknown = notLaunchable.filter(type => !viewTypes.has(type))
    const noLauncher = notLaunchable.filter(type => viewTypes.has(type))
    if (unknown.length) {
      session?.notifyError(unknownViewTypesMessage(unknown))
    }
    if (noLauncher.length) {
      session?.notifyError(noLauncherMessage(noLauncher))
    }

    // Let any connection this spec registered finish before the views that
    // reference what it supplies are launched (see whenConnectionsSettle). Gated
    // on there being views: with none, nothing is waiting on the connection, and
    // holding the load open until a hub finishes fetching would be pure delay —
    // the connection is the deliverable. A session that went away while we
    // waited has nothing left to launch into.
    if (
      sessionConnections.length &&
      views.length &&
      session &&
      isSessionWithSpecConnections(session) &&
      !(await whenConnectionsSettle(session))
    ) {
      return
    }

    // Launch sequentially and record the ids each spec view created, so the
    // layout below can map its indices to real views. Reading session.views
    // positionally afterwards only works while every handler happens to addView
    // synchronously and in order; capturing the delta per launch instead is
    // correct even if a handler awaits or adds an auxiliary view, and lets a
    // later spec view (e.g. a connected MsaView) reference an earlier one that
    // now already exists.
    //
    // An unknown key is an ERROR rather than the snapshot path's warning: this
    // surface's misplaced keys already report as errors, and the launcher's own
    // failure lands as an error a line later — a warning under it reads as the
    // lesser of the two, when it is the cause. Per view, so one bad view
    // doesn't cost the rest.
    const createdViewIds: string[][] = []
    for (const spec of views) {
      const { view, problem } = await launchableSpecView(pluginManager, spec)
      if (problem) {
        session?.notifyError(problem)
      }
      const { created, failure } = await launchSpecView(
        session,
        pluginManager,
        view,
      )
      if (failure) {
        session?.notifyError(failure.message, failure.cause)
      }
      createdViewIds.push(created.map(v => v.id))
    }

    if (layout && session) {
      arrangeAuthoredLayout(session, layout, createdViewIds)
    }
  } catch (e) {
    console.error(e)
    rootModel.session?.notifyError(`${e}`, e)
  }
}
