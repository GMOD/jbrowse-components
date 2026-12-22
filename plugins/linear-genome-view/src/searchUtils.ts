import { RefSequenceResult } from '@jbrowse/core/TextSearch/BaseResults'
import { groupByPlace, landsInAssembly } from '@jbrowse/core/TextSearch/places'
import {
  dedupe,
  getEnv,
  getNotificationSink,
  getSession,
  matchRefNames,
  MAX_GLOB_REGIONS,
  rankRefNames,
  SearchResultsNotFoundError,
  UnknownRefNameError,
} from '@jbrowse/core/util'
import { isAlive } from '@jbrowse/mobx-state-tree'

import { expandRegion, parseLocStrings } from './LinearGenomeView/util.ts'

import type { LinearGenomeViewModel } from './LinearGenomeView/index.ts'
import type BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import type TextSearchManager from '@jbrowse/core/TextSearch/TextSearchManager'
import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { SearchType } from '@jbrowse/core/data_adapters/BaseAdapter'
import type {
  AbstractSessionModel,
  AssemblyHost,
  NotificationSink,
  ParsedLocString,
  TrackCatalog,
} from '@jbrowse/core/util'

declare module '@jbrowse/core/PluginManager' {
  interface ExtensionPointRegistry {
    // #region searchResultSelected
    'LinearGenomeView-searchResultSelected': {
      // nothing to accumulate: the point exists to react to the selection
      args: undefined
      result: undefined | Promise<void>
      props: {
        session: AssemblyHost & NotificationSink & TrackCatalog
        /** the search result that was selected */
        result: BaseResult
        model: LinearGenomeViewModel
        assemblyName: string
      }
    }
    // #endregion
  }
}

// Budget for refName suggestions from a query. Deliberately far below the
// autocomplete's ~100-row display cap: exact and prefix refName hits are
// returned ahead of the text search hits, so a scaffold-heavy assembly would otherwise fill every row with
// scaffolds and push the gene hits out of the list entirely. Raising this to
// match the display cap looks like a consistency fix and is not one.
const MAX_REFNAME_HITS = 10

// shared dispatch used by SearchBox.onSelect and the LGV ImportForm submit:
// route a chosen result to a direct nav, a multi-result dialog, or a generic
// locstring/refname resolution
// Resolves whether the view moved: a hit that raised the picker, or a glob
// refused as too wide, did not.
export async function navigateToSelectedOption({
  option,
  model,
  assemblyName,
}: {
  option: BaseResult
  model: LinearGenomeViewModel
  assemblyName: string
}) {
  if (option.hasLocation()) {
    await navToOption({ option, model, assemblyName })
    return true
  } else if (option.results?.length) {
    return showSearchResults({
      results: option.results,
      query: option.getLabel(),
      model,
      assemblyName,
    })
  } else {
    return handleSelectedRegion({
      input: option.getLabel(),
      assemblyName,
      model,
    })
  }
}

// Whether the view already has the track this hit came from on screen.
export function isOpenInView(result: BaseResult, model: LinearGenomeViewModel) {
  const trackId = result.getTrackId()
  return trackId !== undefined && !!model.getTrack(trackId)
}

// Which hit of an agreeing group to travel through, best rung first: a track
// the view already has on screen, then one the session could open if asked,
// then whatever the ranking put first. The middle rung is not hypothetical —
// a JBrowse 1 names index stores JBrowse 1 track *names*, and volvox's has
// four EDEN.1 entries of which two name nothing any JBrowse 2 config claims.
// Travelling through one of those navigates correctly and then drops a
// "could not resolve identifier" snackbar on top of it.
function trackRank(
  result: BaseResult,
  model: LinearGenomeViewModel,
  session: TrackCatalog,
) {
  const trackId = result.getTrackId()
  if (trackId === undefined) {
    return 2
  } else if (model.getTrack(trackId)) {
    return 0
  } else {
    return session.getTrackById(trackId) ? 1 : 3
  }
}

// The pick is a stable minimum, so a linear scan rather than a sort: keeping
// the first strictly-lowest rung leaves a group with nothing to choose between
// in the order the ranking handed it. A comparator would ask `trackRank`, and
// through it `session.getTrackById`, O(n log n) times.
function bestRanked(
  results: BaseResult[],
  model: LinearGenomeViewModel,
  session: TrackCatalog,
) {
  let best = results[0]!
  let bestRank = trackRank(best, model, session)
  for (let i = 1; i < results.length; i++) {
    const rank = trackRank(results[i]!, model, session)
    if (rank < bestRank) {
      best = results[i]!
      bestRank = rank
    }
  }
  return best
}

// One hit per place, in the order the ranking first reached each. Hits that
// name one feature at one place are several indexes having found it, not a
// choice to put to the user: a handful of gene tracks turned every gene search
// into a picker whose only varying column was Track (issues #4302 and #5068),
// and two whose gene models end a few bases apart still did.
export function distinctDestinations({
  results,
  model,
  session,
  assembly,
}: {
  results: BaseResult[]
  model: LinearGenomeViewModel
  session: TrackCatalog
  assembly?: Assembly
}) {
  return groupByPlace(results, assembly).map(group =>
    bestRanked(group, model, session),
  )
}

// Every multi-hit result set reaches the picker through here, so the two
// search surfaces cannot disagree about when one is worth raising: only when
// the hits name more than one place. Returns whether the view moved.
export async function showSearchResults({
  results,
  query,
  model,
  assemblyName,
  grow,
  showHitTrack,
}: {
  results: BaseResult[]
  query: string
  model: LinearGenomeViewModel
  assemblyName: string
  grow?: number
  showHitTrack?: boolean
}) {
  const session = getSession(model)
  const places = distinctDestinations({
    results,
    model,
    session,
    assembly: session.assemblyManager.get(assemblyName),
  })
  const land = (option: BaseResult) =>
    navToOption({ option, model, assemblyName, grow, showHitTrack })
  if (places.length === 1) {
    await land(places[0]!)
    return true
  } else {
    model.setSearchResults(places, query, assemblyName, land)
    return false
  }
}

// A search hit lands with context around it rather than flush to the feature's
// own edges, which is what this default is; a caller that asked for a specific
// padding gets that instead.
const SEARCH_HIT_GROW = 0.2

// The track to show beside a hit: the one its index came from, when this
// session has it. A shared index names tracks of whichever config it was built
// for — the UCSC hg38 names index says `hg38-ncbiRefSeqGff`, which the HPRC
// pangenome config reuses without carrying — and launching a track the session
// lacks turned every gene search there into a "Could not resolve identifier"
// error over a view that had navigated fine.
export function hitTrackToShow(result: BaseResult, session: TrackCatalog) {
  const trackId = result.getTrackId()
  return trackId !== undefined && session.getTrackById(trackId)
    ? trackId
    : undefined
}

// A hit lands with the track its index came from shown, which is what a name
// typed into the search box wants. A session spec that named its own tracks
// passes false: it asked for those tracks, and a hosted config's full RefSeq
// appearing beside the curated one it listed read as a bug.
export async function navToOption({
  option,
  model,
  assemblyName,
  grow,
  showHitTrack = true,
}: {
  model: LinearGenomeViewModel
  option: BaseResult
  assemblyName: string
  grow?: number
  showHitTrack?: boolean
}) {
  // getLocation() can be an empty string when a result reports hasLocation()
  // but carries no coordinates; treat that as "no location" and fall back to
  // the label rather than forwarding '' into an empty, view-blanking parse
  const location = option.getLocation() || option.getLabel()
  const session = getSession(model)
  const { assemblyManager } = session
  await model.navToLocations(
    parseLocStrings(location, assemblyName, (ref, asm) =>
      assemblyManager.isValidRefName(ref, asm),
    ),
    assemblyName,
    grow ?? SEARCH_HIT_GROW,
  )
  const trackId = showHitTrack ? hitTrackToShow(option, session) : undefined
  if (trackId && isAlive(model)) {
    await model.launchTrack(trackId)
  }

  // same detach hazard as showTrack above: navToLocations awaits, and handlers
  // read off the view (the canvas one calls getSession(model) and model.tracks),
  // which throws once it has left the tree. Deliberately not the Strict runner —
  // this fires after the navigation has already succeeded, so a plugin's
  // post-nav side effect failing must not turn a completed search into an error
  if (isAlive(model)) {
    const { pluginManager } = getEnv(session)
    await pluginManager.evaluateAsyncExtensionPoint(
      /** #extensionPoint LinearGenomeView-searchResultSelected | async | Invoked when a search result is selected */
      'LinearGenomeView-searchResultSelected',
      undefined,
      { session, result: option, model, assemblyName },
    )
  }
}

// How every search surface reports a failed navigation. A miss is the ordinary
// outcome of typing a name that isn't there, so it shows its own sentence
// rather than `${e}`, which would prefix it with the class name. Shared so the
// import form and the header box can't drift apart on it again.
export function notifySearchFailure(session: NotificationSink, e: unknown) {
  console.error(e)
  session.notify(
    e instanceof SearchResultsNotFoundError ? e.message : `${e}`,
    'warning',
  )
}

// if input parses as one or more locstrings, navigate directly; otherwise
// search and: pop a dialog for multiple results, navigate for one, or report
// the miss
//
// Returns whether the view actually moved. Three branches deliberately do not
// navigate — a glob or list too wide to open, a multi-hit search whose hits
// disagree about where to go and so raise the picker, and a view detached or
// sent elsewhere while the search RPC ran — and each of them resolves, so a caller awaiting this cannot
// otherwise tell "showing it" from "asked you which one".
// The latest navigation each view was asked for. A name search can take
// seconds, and one that lands after the view was sent somewhere else must not
// move it back.
const latestRequest = new WeakMap<object, number>()

export async function handleSelectedRegion({
  input,
  model,
  assemblyName,
  grow,
  showHitTrack,
}: {
  input: string
  model: LinearGenomeViewModel
  assemblyName: string
  grow?: number
  showHitTrack?: boolean
}) {
  const { assemblyManager, textSearchManager } = getSession(model)
  model.closeSearchPicker()
  const request = (latestRequest.get(model) ?? 0) + 1
  latestRequest.set(model, request)
  // the view was closed or detached, or asked to go elsewhere, while this one
  // waited
  const superseded = () =>
    !isAlive(model) || latestRequest.get(model) !== request
  // resolves only once regions/aliases are loaded, which isValidRefName needs
  // (it throws otherwise). A load failure is not this function's to report:
  // swallow it and let the input fall through to the text-search path below
  // rather than surfacing as a nav error
  const assembly = await assemblyManager
    .waitForAssembly(assemblyName)
    .catch(() => undefined)
  await Promise.all(
    assembliesNamedIn(input).map(name => assemblyManager.requireAssembly(name)),
  )
  if (superseded()) {
    return false
  }
  const isRef = (ref: string) =>
    !!assembly && assemblyManager.isValidRefName(ref, assemblyName)
  const parsed = parseOrError(() =>
    parseLocStrings(input, assemblyName, (ref, asm) =>
      assemblyManager.isValidRefName(ref, asm),
    ),
  )

  if (parsed.locations) {
    await model.navToLocations(parsed.locations, assemblyName, grow)
    return true
  } else if (input.includes('*') && !!assembly) {
    // Enter does what the dropdown's "Show all N regions matching …" row does,
    // for the same text. It is NOT a blind resolution: that row, and the matches
    // under it, have been on screen the whole time the pattern was being typed,
    // which is the reason a glob belongs in the picker at all. What would be
    // indefensible is the two disagreeing — Enter reporting no results over a
    // list the box is showing is the same failure the exact-first search pass
    // was written to end, and a glob is precisely the query the text index can
    // never answer, since nothing PREFIX-matches the literal `chr*`.
    //
    // Ordered after the refName check, so a contig whose name really contains
    // `*` — GRCh38's HLA decoys — navigates to itself rather than being read as
    // a pattern. Same literal-first rule as selectNamedRegions.
    const names = matchRefNames(assembly, input, MAX_GLOB_REGIONS)
    if (names.length > MAX_GLOB_REGIONS) {
      // Refused rather than truncated, and said out loud. Opening the first
      // thousand of a wider match is the one outcome that would look like it
      // worked.
      getNotificationSink(model).notify(
        `"${input}" matches more than ${MAX_GLOB_REGIONS} regions — narrow the pattern`,
        'warning',
      )
      return false
    } else if (names.length) {
      await model.navToLocations(
        parseLocStrings(names.join(' '), assemblyName, (ref, asm) =>
          assemblyManager.isValidRefName(ref, asm),
        ),
        assemblyName,
      )
      return true
    } else {
      // matched nothing: a pattern is not a feature name, so there is no index
      // to fall through to, and the miss is the whole answer
      throw new SearchResultsNotFoundError(`No results found for "${input}"`)
    }
  } else {
    // A list of names, read token by token before the whole string is searched
    // as one phrase. See `listTokens` for which inputs count as a list.
    const tokens = listTokens(input, assemblyName, (ref, asm) =>
      assemblyManager.isValidRefName(ref, asm),
    )
    if (tokens && tokens.length > MAX_LIST_TOKENS) {
      // refused rather than truncated, as a glob too wide to open is
      getNotificationSink(model).notify(
        `"${input}" lists ${tokens.length} names; at most ${MAX_LIST_TOKENS} open at once`,
        'warning',
      )
      return false
    }
    // The phrase is searched alongside the names rather than after them, so a
    // multi-word description ("breast cancer") costs no extra round trip; a
    // list whose every name resolved simply ignores it.
    //
    // The phrase search asks once, unrestricted, and reads exactness off the
    // hits. Prefer the exact ones so a precise name navigates straight to its
    // feature instead of opening a picker of everything it prefixes ("EDEN"
    // must not pop a dialog for EDEN.1/.2/.3) — but an exact miss is not a
    // no-result, since the autocomplete dropdown searched unrestricted and
    // anything it just listed has to be reachable here too (typing "apple" and
    // pressing enter once reported `No results found for "apple"` for a query
    // the dropdown had two hits for).
    //
    // This used to be two searches, an exact one and then a broad one on the
    // miss, which is two reads of the same index for the same query — the
    // adapters answer 'exact' by filtering exactly this list. An adapter that
    // tags nothing simply never wins the exact pass, which is the behaviour it
    // had when it returned nothing for searchType: 'exact'.
    const [listed, found] = await Promise.all([
      tokens
        ? resolveTokens({ tokens, model, assemblyName, assembly })
        : undefined,
      searchNames({
        queryString: input,
        assemblyName,
        textSearchManager,
        assembly,
      }),
    ])
    // the view may have been closed/detached, or sent elsewhere, while the
    // text-search RPCs ran
    if (superseded()) {
      return false
    }
    if (listed?.every(t => t.kind === 'place' || t.kind === 'loc')) {
      await landTokens({ listed, model, assemblyName, grow, showHitTrack })
      return true
    }

    const exactResults = exactHits(found.results, input)
    const results = exactResults.length ? exactResults : found.results
    if (results.length > 1) {
      return await showSearchResults({
        results,
        query: input,
        model,
        assemblyName,
        grow,
        showHitTrack,
      })
    } else if (results.length === 1) {
      // `grow` reached the locstring branch above but not this one, so a
      // caller's padding — a session spec's `grow`, sv-core's navToLoc — was
      // honoured or silently replaced by 0.2 depending on whether the input
      // happened to parse as a locstring rather than resolve to a feature
      await navToOption({
        option: results[0]!,
        model,
        assemblyName,
        grow,
        showHitTrack,
      })
      return true
    } else if (listed?.some(t => t.kind === 'place' || t.kind === 'loc')) {
      // the phrase found nothing, so the list is what was meant: show what it
      // named and say what it did not
      await landTokens({ listed, model, assemblyName, grow, showHitTrack })
      getNotificationSink(model).notify(listMisses(listed), 'warning')
      return true
    } else {
      // no search hits and no locstring either. An input naming no sequence
      // and no coordinate — a gene name, or a phrase like "breast cancer" — is
      // reported as a name miss; coordinate-shaped input keeps its ref error
      const isPlainName =
        !input.includes(':') &&
        input
          .trim()
          .split(/\s+/)
          .every(token => !isRef(token) && !/^\d[\d,]*$/.test(token))
      throw parsed.error instanceof UnknownRefNameError && isPlainName
        ? nameNotFound(input, assemblyName, found)
        : parsed.error
    }
  }
}

// Past this many names a list is refused rather than opened: a view of fifty
// regions is already past reading, and each name is its own index search.
const MAX_LIST_TOKENS = 50

// A miss carries its reason as the sentence the warning shows for it, worded
// as a single name's miss is (`nameNotFound`), so an index that failed is not
// reported as a name that is not there.
type Miss = { token: string; kind: 'miss'; reason: string }

type ListToken =
  | { token: string; kind: 'loc'; loc: ParsedLocString }
  | { token: string; kind: 'name' }
  | Miss

type ListedToken =
  | { token: string; kind: 'loc'; loc: ParsedLocString }
  | { token: string; kind: 'place'; hit: BaseResult; locs: ParsedLocString[] }
  | { token: string; kind: 'ambiguous'; places: BaseResult[] }
  | Miss

// Whether the input reads as a list of names and locstrings, such as
// "BRCA1 TP53 chr17:7,668,402-7,687,550" or "BRCA1, TP53". Every token must
// either parse alone as a locstring (a refName wins over a gene of the same
// name, the literal-first rule parseLocStrings follows) or look like a name: a
// letter, and no `:`, `{` or `..`. Names may also be separated by `,` or `;`,
// split only off a word that is not itself a locstring, so a coordinate keeps
// its digit commas. A bare number or a stray `-`, as in "chr1:100 - 200", is
// not a list, and the input goes to the phrase search as it always did.
// `{asm}NAME` is let in only to be reported: a prefix names an assembly's
// sequence, and a gene search runs against the view's assembly.
const nameLike = (s: string) =>
  /\p{L}/u.test(s) && !s.includes(':') && !s.includes('{') && !s.includes('..')

const ASSEMBLY_PREFIX = /^\{[^}]+\}/

function listTokens(
  input: string,
  assemblyName: string,
  isValidRefName: (ref: string, asm: string) => boolean,
) {
  const parse = (token: string) =>
    parseOrError(() => parseLocStrings(token, assemblyName, isValidRefName))
      .locations?.[0]
  const tokens: ListToken[] = []
  for (const word of input.split(/\s+/).filter(Boolean)) {
    const loc = parse(word)
    if (loc) {
      tokens.push({ token: word, kind: 'loc', loc })
      continue
    } else if (word.includes(':')) {
      return undefined
    }
    for (const token of word.split(/[,;]/).filter(Boolean)) {
      const loc = parse(token)
      if (loc) {
        tokens.push({ token, kind: 'loc', loc })
      } else if (nameLike(token)) {
        tokens.push({ token, kind: 'name' })
      } else if (
        ASSEMBLY_PREFIX.test(token) &&
        nameLike(token.replace(ASSEMBLY_PREFIX, ''))
      ) {
        tokens.push({
          token,
          kind: 'miss',
          reason: `"${token}": a prefixed assembly takes a sequence name or locstring, not a gene name`,
        })
      } else {
        return undefined
      }
    }
  }
  return tokens.length >= 2 ? tokens : undefined
}

// The hits a query names exactly. An index calls a hit exact when any of its
// attributes is the query, so a gene listing it as an alias ties with the gene
// called that (NRAS lists KRAS); where a hit's own label is the query, the
// aliases drop out.
export function exactHits(results: BaseResult[], query: string) {
  const exact = results.filter(r => r.isExact())
  const name = query.trim().toLowerCase()
  const named = exact.filter(r => r.getLabel().toLowerCase() === name)
  return named.length ? named : exact
}

// Each name searched on its own, in parallel, keeping exact hits only: a list
// is typed by someone who knows the names, and a prefix hit standing in for a
// typo would land somewhere nobody asked for.
async function resolveTokens({
  tokens,
  model,
  assemblyName,
  assembly,
}: {
  tokens: ListToken[]
  model: LinearGenomeViewModel
  assemblyName: string
  assembly?: Assembly
}): Promise<ListedToken[]> {
  const session = getSession(model)
  const { assemblyManager, textSearchManager } = session
  return Promise.all(
    tokens.map(async (t): Promise<ListedToken> => {
      if (t.kind !== 'name') {
        return t
      }
      const found = await searchNames({
        queryString: t.token,
        searchType: 'exact',
        assemblyName,
        textSearchManager,
        assembly,
      })
      const places = distinctDestinations({
        results: exactHits(
          found.results.filter(r => r.getLocation()),
          t.token,
        ),
        model,
        session,
        assembly,
      })
      const miss = (): ListedToken => ({
        token: t.token,
        kind: 'miss',
        reason: nameNotFound(t.token, assemblyName, found).message,
      })
      if (places.length === 1) {
        const hit = places[0]!
        const locs = parseOrError(() =>
          parseLocStrings(hit.getLocation()!, assemblyName, (ref, asm) =>
            assemblyManager.isValidRefName(ref, asm),
          ),
        ).locations
        return locs?.length
          ? { token: t.token, kind: 'place', hit, locs }
          : miss()
      } else if (places.length > 1) {
        return { token: t.token, kind: 'ambiguous', places }
      } else {
        return miss()
      }
    }),
  )
}

// Shows what a list resolved to, in the order it was typed. A name hit takes
// the search padding a single hit gets; a locstring takes the caller's `grow`
// alone, as it would typed by itself. Identical regions open once; overlapping
// ones stay apart, since each was asked for.
async function landTokens({
  listed,
  model,
  assemblyName,
  grow,
  showHitTrack = true,
}: {
  listed: ListedToken[]
  model: LinearGenomeViewModel
  assemblyName: string
  grow?: number
  showHitTrack?: boolean
}) {
  const session = getSession(model)
  const { assemblyManager } = session
  const pad = (loc: ParsedLocString, by: number | undefined) =>
    by && loc.start !== undefined && loc.end !== undefined
      ? { ...loc, ...expandRegion(loc.start, loc.end, by) }
      : loc
  const regions = listed.flatMap(t =>
    t.kind === 'loc'
      ? [pad(t.loc, grow)]
      : t.kind === 'place'
        ? t.locs.map(loc => pad(loc, grow ?? SEARCH_HIT_GROW))
        : [],
  )
  const seen = new Set<string>()
  const distinct = regions.filter(r => {
    const asm = r.assemblyName || assemblyName
    const refName =
      assemblyManager.get(asm)?.getCanonicalRefName2(r.refName) ?? r.refName
    const key = JSON.stringify([asm, refName, r.start, r.end, !!r.reversed])
    return seen.has(key) ? false : !!seen.add(key)
  })
  await model.navToLocations(distinct, assemblyName)
  if (isAlive(model)) {
    clearSearchHighlights(model)
  }
  const trackIds = new Set(
    showHitTrack
      ? listed.flatMap(t => {
          const id = t.kind === 'place' && hitTrackToShow(t.hit, session)
          return id ? [id] : []
        })
      : [],
  )
  for (const trackId of trackIds) {
    if (isAlive(model)) {
      await model.launchTrack(trackId)
    }
  }
}

// The last search's highlight box would otherwise stay on screen over a list
// that does not name it. A list highlights nothing of its own: the
// searchResultSelected point is not fired per hit, since its one listener
// keeps a single highlight. Duck-typed, as the features plugin's displays are
// beyond this plugin's reach.
function clearSearchHighlights(model: LinearGenomeViewModel) {
  for (const track of model.tracks) {
    for (const display of track.displays as unknown[]) {
      if (
        typeof display === 'object' &&
        display !== null &&
        'clearSearchHighlight' in display &&
        typeof display.clearSearchHighlight === 'function'
      ) {
        ;(
          display as { clearSearchHighlight: () => void }
        ).clearSearchHighlight()
      }
    }
  }
}

// The warning a partly-resolved list shows over the regions it did open.
function listMisses(listed: ListedToken[]) {
  const shown = listed.filter(t => t.kind === 'place' || t.kind === 'loc')
  const problems = listed.flatMap(t =>
    t.kind === 'miss'
      ? [t.reason]
      : t.kind === 'ambiguous'
        ? [
            `"${t.token}" names ${t.places.length} places (${t.places
              .slice(0, 3)
              .map(p => p.getLocation())
              .join(', ')}${t.places.length > 3 ? ', ...' : ''})`,
          ]
        : [],
  )
  return `Showing ${shown.length} of ${listed.length}: ${problems.join('; ')}`
}

function parseOrError(parse: () => ParsedLocString[]) {
  try {
    return { locations: parse() }
  } catch (error) {
    return { error }
  }
}

function assembliesNamedIn(input: string) {
  return [...input.matchAll(/(?:^|\s)\{([^}]+)\}/g)].map(([, name]) => name!)
}

interface SearchArgs {
  queryString: string
  assemblyName: string
  searchType?: SearchType
  textSearchManager?: TextSearchManager
  assembly?: Assembly
  // the autocomplete aborts it when a keystroke supersedes this one, dropping
  // the ranking and formatting of an answer that is already stale
  signal?: AbortSignal
}

async function searchNames({
  queryString,
  searchType,
  assemblyName,
  textSearchManager,
  assembly,
  signal,
}: SearchArgs) {
  const report = await textSearchManager?.searchIndexes(
    {
      queryString,
      searchType,
      signal,
    },
    assemblyName,
  )

  // ensure aliases are loaded: allRefNames is a pure getter, so reading it does
  // not itself kick off the lazy load. A load failure just leaves allRefNames
  // undefined, so this still returns whatever the text search turned up
  await assembly?.load().catch(() => {})
  const { strong, weak } = assembly
    ? searchRefNames(assembly, queryString, searchType)
    : { strong: [], weak: [] }

  return {
    results: dedupe(
      [
        ...strong,
        ...(report?.results ?? []).filter(r => landsInAssembly(r, assembly)),
        ...weak,
      ],
      elt => elt.getId(),
    ),
    indexCount: report?.indexCount ?? 0,
    failures: report?.failures ?? [],
  }
}

interface SessionSearchArgs {
  session: Pick<AbstractSessionModel, 'assemblyManager' | 'textSearchManager'>
  queryString: string
  assemblyName: string
  searchType?: SearchType
  signal?: AbortSignal
}

/**
 * The search box's hits for a query: refNames and text-index results, merged.
 * Pass the session and the function finds the index manager and the assembly
 * itself; passing `textSearchManager` and `assembly` is the older form.
 */
export async function fetchResults(args: SessionSearchArgs | SearchArgs) {
  if ('session' in args) {
    const { session, ...rest } = args
    const assembly = await session.assemblyManager
      .waitForAssembly(args.assemblyName)
      .catch(() => undefined)
    return (
      await searchNames({
        ...rest,
        textSearchManager: session.textSearchManager,
        assembly,
      })
    ).results
  } else {
    return (await searchNames(args)).results
  }
}

// A miss says when an index could not answer: with none answering it is a
// failure, and with some answering it is still a miss, naming what failed
export function nameNotFound(
  input: string,
  assemblyName: string,
  { indexCount, failures }: { indexCount: number; failures: unknown[] },
) {
  const [failure] = failures
  const miss = `No results found for "${input}"`
  return failure === undefined
    ? new SearchResultsNotFoundError(
        indexCount ? miss : `${miss}: ${assemblyName} has no text search index`,
      )
    : failures.length === indexCount
      ? new Error(`Searching for "${input}" failed: ${failure}`, {
          cause: failure,
        })
      : new SearchResultsNotFoundError(
          `${miss} (a search index failed: ${failure})`,
          { cause: failure },
        )
}

// The refNames a query names, through the same ranking the dropdown's fallback
// list uses. A refName the query is only a substring of is the weakest kind of
// hit, so it goes behind the text-search results rather than ahead of them
function searchRefNames(
  assembly: Assembly,
  queryString: string,
  searchType?: SearchType,
) {
  const hits = rankRefNames(assembly, queryString, MAX_REFNAME_HITS)
    .filter(({ tier }) => searchType !== 'exact' || tier === 'exact')
    .map(({ refName, tier }) => ({
      tier,
      result: new RefSequenceResult({
        label: refName,
        refName,
        exact: tier === 'exact',
      }),
    }))
  return {
    strong: hits.filter(h => h.tier !== 'substring').map(h => h.result),
    weak: hits.filter(h => h.tier === 'substring').map(h => h.result),
  }
}
