// The front door for an agent that just found `jb` and knows nothing else:
// jbrowse-web's console banner and meta tag point at jb.help, because a
// browser agent has no MCP docs tool and no initialize instructions to learn
// the contract from. Its browser tool clips a result at 1,000 characters and
// blocks one that reads as a query string (`=`, `&`, `?`), so each topic is
// written to come back whole through jb.docs(topic), and jb.help is all of
// them.
const TOPICS = {
  start: {
    about: 'what jb is, its handles, the full guide',
    text: `jb drives this JBrowse app programmatically: window.jb in a browser, and the "jb" argument of JBrowse Desktop's run_javascript MCP tool. Orient first with jb.sessionSummary(). The model is mobx-state-tree: mutate only through actions, since raw assignment throws. jb.session, jb.rootModel and jb.pluginManager are the live session, root model and plugin manager; write jb.session rather than a variable holding it, since a spec load replaces the session. Put a session back with jb.rootModel.setSession(saved), saved an earlier jb.mst.getSnapshot(jb.session); it rebuilds every view, so re-read any view or track you hold. jb.mst and jb.mobx are the two libraries. Anything lower level is jb.require('@jbrowse/core/util') and friends, the module registry plugins link against, after one await jb.ensureRequire(). Full guide: https://jbrowse.org/jb2/docs/agents_live_model (offline in JBrowse Desktop's MCP docs tool).`,
  },
  introspect: {
    about: 'trackCatalog, describeSlots, mst.getMembers',
    text: `Introspect, never guess. jb.session.trackCatalog lists every track the session can show, connection and sequence tracks included, each as { trackId, name, type, assemblyNames, category, description }: filter it in code, and resolve an assembly alias with jb.session.assemblyManager.getCanonicalAssemblyName(name). jb.describeSlots(view.getTrack('someTrackId').activeDisplay.configuration) lists the settings keys a display accepts, one line per slot, and jb.describeSlots(conf, 'rows.sort') describes one slot: its description, default and members. An unknown settings key is not an error: it lands in applyDisplaySettings' "unapplied" list as { key, reason }, so read the report. jb.mst.getMembers(node) names a live node's type, getters and actions: destructure name, views and actions from it, since its properties are type objects. jb.mst.getSnapshot(node) is its state. jb.readConfObject(conf, 'slot') reads a config node's slot, and jb.getConf(model, 'slot') a model's config slot.`,
  },
  views: {
    about:
      'loadSessionSpec, addView, navigating, panels, fitToWindow, session actions',
    text: `Build views declaratively with jb.loadSessionSpec({ views: [{ type: 'LinearGenomeView', assembly, loc, tracks: [...] }] }), which replaces the session; jb.addView(oneViewSpec) adds one view. Act on a view with await view.navToLocString('BRCA1' | 'chr1:1-1000' | 'BRCA1 TP53 EGFR'), which also SHOWS the track whose index answered a name unless a 4th arg { showHitTrack: false } says not to. A listed name missing or hitting several places is skipped with a warning; a lone name hitting several resolves false, unmoved: dialog.searchPicker lists them. Arrange open views into panels with jb.session.layoutViews({ direction: 'horizontal', children: [{ views: [viewId] }, ...] }), a leaf naming view ids or jb.session.views indexes; await jb.fitToWindow() shrinks what is open to fit the window, the first step a settle's fit names. Edit what is open through the session's own actions, such as jb.session.setName(name) and jb.session.closeView(view.id), the view's close button.`,
  },
  'several-views': {
    about: 'finding a view, rows and bands, viewId, view.report',
    text: `Views nest and several can be open. jb.session.views holds the open views, each with an id that jb.sessionSummary() lists: find one by id. A synteny or breakpoint view's rows are view.views. A synteny view keeps its tracks on its bands, view.trackContainers[i] drawn between rows i and i+1, each with its own tracks; view.launchTrack(trackId, { level: i }) shows a track on band i. On a linear view, view.getTrack(trackId) is the shown track, or undefined when it is not shown. view.visibleRegions is what a linear view shows, in whole bases, and throws until the view has a width, so await jb.waitReady() first. jb.getFeatures over the visible region throws naming the candidates rather than picking one when more than one view could answer: pass viewId (a synteny view's viewId covers its rows). A plugin view such as ProteinView or MsaView publishes view.report: what its launch resolved and the failed steps it worked around, as plain data.`,
  },
  tracks: {
    about: 'launchTrack, hideTrack, addTrack',
    text: `Show a catalog track with await view.launchTrack(trackId, { settings }) on a linear view, settings optional; on a synteny view, { level: i, settings } puts it on band i. It shows a track or restyles one already shown, a type among the settings switches its display, and a track on none of the view's assemblies is refused. A key that did not land and a failed display switch reach the settle's notifications. view.hideTrack(trackId) hides one, from band i given { level: i }. await jb.addTrack({ location }) adds a URL, an absolute path in JBrowse Desktop, or a list of bigWigs stacked into one track, to the session's tracks and answers { trackId, trackType, assembly, adapterType }, showing nothing. A track of values you computed is jb.session.addSessionTrackConf({ type: 'QuantitativeTrack', trackId, assemblyNames, adapter: { type: 'FromConfigAdapter', features: [{ uniqueId, refName, start, end, score }] } }); show either with launchTrack.`,
  },
  features: {
    about: 'getFeatures, loc and regions',
    text: `Read data with await jb.getFeatures({ trackId, loc, assembly, viewId, regions, byteLimit }), all but trackId optional, which renames refNames ("chr1" vs "1") so the file answers and reads on the worker the track's display uses. loc is one place: a locstring ('chr1:1-1000', 1-based inclusive) or a region object ({ refName, start, end }, 0-based half-open, as view.visibleRegions answers and a feature's get('start') is); several places go in regions. With neither, it reads the region on screen. A key it does not take throws, and a region over the byte limit is refused rather than cut short. On an alignments track, await activeDisplay.fetchConsensus({ regions, minDepth, callFract, hetFract, includeInsertions, excludeSecondary }), all optional, answers { fasta, vcf, records, variantCount } as the Consensus sequence dialog computes it, under the dialog's default settings, over the visible region by default, up to 500 kb; hetFract turns on IUPAC codes.`,
  },
  settle: {
    about: 'waitReady and what its report means',
    text: `After changing anything, await jb.waitReady(ms) and read its notifications, notReady and pageErrors lists before trusting the screen. pageErrors are throws that raised no toast, each with ageMs, how long ago it last fired (a dropped entry, counting those the cap shed, has none); on JBrowse Web a settle you do not read still consumes its notifications and pageErrors, where Desktop's run_javascript answer repeats them. It answers settled: false rather than throwing when the timeout comes first, and its note names a view still initializing. Its fit names what a screenshot misses, with a do: fit, summarize (heightMode 'fit'), fullPage last. view.launchTrack, view.navToLocString and applyDisplaySettings do not settle, so read waitReady after them. A notReady entry with phase 'tooLarge' is a blank track behind a "too much data" banner: zoom in, or force it with track.applyDisplaySettings({ forceLoad: true }) over a gene-sized region; forcing a chromosome-wide load can crash the data worker.`,
  },
  settings: {
    about: 'applyDisplaySettings and how it patches',
    text: `Write display settings with track.applyDisplaySettings(settings), which patches: a setting left out stays and null resets one; an object binding a field (encoding.color, rows.color, pileup.bases.encoding.color, sort, a mark's encodings) is replaced whole, as is a list (filter, marks); rows takes the members written (topic 'rows'); facet does too, a new field clearing the sort, hidden and coverageOnly it does not state; and any other object (encoding, encoding.y, a band) takes the members written, a null member resetting that member. It answers { applied, unapplied, failed }. To rewrite a plot, edit structuredClone(activeDisplay.plot), check it with activeDisplay.plotProblems(draft), which throws what a config refuses, and write it with track.applyDisplaySettings(draft). activeDisplay.notices names what the display drew around: a mark the config cannot draw, or one whose field no loaded feature holds.`,
  },
  plot: {
    about: "a display's grammar settings",
    text: `A display's grammar settings are its plot, activeDisplay.plot, by slot name: facet ('strand' or { field, sort }), encoding.color ({ value: 'red' }, or a field, 'type' or { field: 'type', scale: { domain, range } }), legend ({ show }), rows, unit (what a drawn read is on alignments: 'read' | 'chain'), sort (an alignments row order: 'split', or { field: 'strand', pos, refName }), encoding.y (the value axis: { scale: { type, domainMin, domainMax, fenceQuantile, share }, axis: { title, grid }, rules }, and on a quantitative track the plotted field), filter ([{ field: 'score', gt: 10 }]), and on a mark display marks and transform. An alignments track takes the same facet, its field a read dimension ('pairOrientation', 'mapq', ...) or a tag ('tags.HP').`,
  },
  marks: {
    about: 'LinearMarkDisplay, ggplot2-style marks',
    text: `LinearMarkDisplay plots a track's features as ggplot2 does, on a feature, alignments, variant or quantitative track, in its plot settings: marks (a list drawn in order of { mark: 'bar' | 'point' | 'rule' | 'line' | 'rect' | 'text' | 'link', encoding: { y: 'score', x, x2, row, color, shape, text, size, strokeWidth }, transform, filter, minBpPerPx, maxBpPerPx }, y needed by bar, point, rule and line), beside transform, facet, rows, encoding ({ y: { scale: { type, domainMin, domainMax, share }, axis: { title } } }), origin, legend and filter. An encoding is a feature field, a jexl: expression or a constant written { value: 'red' }; size is a point's, strokeWidth a link's, rule's or line's. A transform is steps such as { type: 'coverage' }, or a bin then an aggregate, filling the y they write. await view.launchTrack(trackId, { settings: { type: 'LinearMarkDisplay', marks: [...] } }) draws a track with it, shown already or not (on a GWASTrack, type 'LinearManhattanDisplay').`,
  },
  rows: {
    about: "a row display's rows, member by member",
    text: `A row display's rows (variant, wiggle, MAF, the mark family) is one object written member by member, null resetting one. field: what one row is, on the variant display 'sample' or 'haplotype', a row per phased haplotype named '<sample> HP1', '<sample> HP2'. step: the row height in px or 'fit', on the variant display and the mark family. sort: the row names that lead, in order. labels: a text per row name. colors: a css color pinned per row name ({ HG002: 'red' }), over color. color: the rows colored by an attribute, 'population' or an object of field and scale. annotations: attributes drawn as color columns beside the labels, ['sex']. subtitle: an attribute written after each label. axis: what the sidebar draws: tree, branchLength, labels, width, and grid but on MAF. tree: newick, or an object of newick and provenance. kept: the row names shown, [] showing every row and a list naming none showing none. More: topic 'rows-more'.`,
  },
  'rows-more': {
    about: 'rows.filter, haplotypes, keyed writes, clustering, multi-way lanes',
    text: `rows.filter: predicates over row attributes, ANDed, as [{ field: 'population', oneOf: ['EUR', 'AFR'] }]; the attribute is a samplesTsv column, a subtrack field such as group (wiggle) or group (mark family). rows.hidden: the row names hidden. A MAF species hidden, filtered or not kept leaves the coverage and conservation numbers too. rows.groups, on the mark family: match and group entries deriving group. A sample's name stands for its haplotype rows, labelled 'Mother HP1'. sort, labels, colors, tree, kept and hidden are keyed: a write changing field clears those it does not state, except on wiggle and between 'sample' and 'haplotype'. Clustering runs once, no dialog, when a track entry sets clusterRegion to a locstring, or runClustering: true for the view (live, activeDisplay.setClusterRegion(loc) or setRunClustering(true)), writing rows.tree and rows.sort. A multi-way display's rows are its lanes, named by assembly; jb.describeSlots(conf, 'rows') lists the members a display takes.`,
  },
}

const topics = new Map<string, { about: string; text: string }>(
  Object.entries(TOPICS),
)

const TOPIC_LIST = `jb.docs('topic') answers one of these, under 1,000 characters, so a browser tool returns it whole; jb.help is all of them.
${[...topics].map(([name, { about }]) => `- ${name}: ${about}`).join('\n')}`

export const JB_HELP = [
  TOPICS.start.text,
  `jb.docs() lists the topics, and jb.docs('topic') answers one under 1,000 characters, so a browser tool returns it whole.`,
  ...[...topics]
    .filter(([name]) => name !== 'start')
    .map(([name, { text }]) => `${name}: ${text}`),
].join('\n\n')

export function jbDocs(topic?: string) {
  const found = topic === undefined ? undefined : topics.get(topic)
  if (topic !== undefined && !found) {
    throw new Error(
      `No jb.docs topic "${topic}": the topics are ${[...topics.keys()].join(', ')}`,
    )
  }
  return found ? found.text : TOPIC_LIST
}
