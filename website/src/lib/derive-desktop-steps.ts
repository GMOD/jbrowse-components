// The third way to apply a config block: the GUI route, for a reader running
// JBrowse Desktop who owns neither a config.json nor the CLI. Derived from the
// same JSON the other tabs are, so the steps cannot name a field the config
// does not carry, and refused outright for an assembly the add-genome form has
// no input for (aliases, a non-sibling index) rather than shown with the
// unexpressible part silently dropped.
//
// Tracks need no refusal: "Add track from pasted JSON"
// (plugins/data-management/src/AddTrackWidget/components/PasteConfigWorkflow.tsx)
// takes any track config verbatim, in Desktop and in a web session alike. It is
// the fallback, because a pasted config is the one route a reader cannot adapt
// to their own file without reading the adapter's docs. A graph track has a form
// of its own in the GraphGenomeView plugin, and the tab walks that. Any other
// track walks the default add-track form (DefaultAddTrackWorkflow.tsx) exactly
// when the form has an input for every key the config carries.
import {
  fileNameOf,
  sequenceFormatOf,
} from '../../../packages/add-track-core/src/index.ts'
import { addRelativeUris } from '../../../packages/core/src/util/addRelativeUris.ts'
import { defaultConfigUrl } from './default-configs.ts'
import { aliasesUri } from './derive-add-assembly.ts'
import { deriveAddTrackArgs } from './derive-add-track.ts'
import { asRecord, nonEmpty } from './derive-cli-command.ts'
import {
  currentAdapterType,
  expandTrackShorthand,
  guessAdapterType,
  syntenyAdapterTypes,
} from './infer-track.ts'

import type { Code, List, Paragraph, PhrasingContent, RootContent } from 'mdast'

function text(value: string) {
  return { type: 'text', value } satisfies PhrasingContent
}

function strong(value: string) {
  return { type: 'strong', children: [text(value)] } satisfies PhrasingContent
}

function inline(value: string) {
  return { type: 'inlineCode', value } satisfies PhrasingContent
}

function paragraph(children: PhrasingContent[]) {
  return { type: 'paragraph', children } satisfies Paragraph
}

function raw(value: string): RootContent {
  return { type: 'html', value }
}

function bullets(items: PhrasingContent[][]) {
  return {
    type: 'list',
    ordered: false,
    spread: false,
    children: items.map(children => ({
      type: 'listItem' as const,
      spread: false,
      children: [paragraph(children)],
    })),
  } satisfies List
}

// The app's own strings, named once so scripts/check-menu-labels.ts can hold
// this file to the same bar as doc prose: a renamed menu item has to fail a
// build, not sit in a tab nobody re-reads.
export const DESKTOP_UI_LABELS = {
  openGenome: 'Open your own genome',
  openGenomeMenu: 'File → Open genome...',
  allGenomes: 'Browse hosted genomes',
  fromUrl: 'Open from a URL',
  localFiles: 'Use local files',
  openTrack: 'File → Open track...',
  pasteJson: 'Add track from pasted JSON',
  addFromFile: 'Add a track from file or URL',
  mainFile: 'Main file',
  indexFile: 'Index file',
  trackName: 'Track name',
  assembly: 'Assembly',
  add: 'Add',
  syntenyView: 'Add → Linear synteny view',
  quickStart: 'Quick start',
  launch: 'Launch',
  moreOptions: 'More options',
  genomeName: 'Genome name',
  displayName: 'Assembly display name',
  refNameAliases: 'refName aliases',
  cytobands: 'cytobands',
}

// A field under the form's "More options" expander, which is where everything
// but the sequence and the name lives (packages/core/src/ui/AdvancedOptions.tsx).
function moreOption(label: string, value: string) {
  return [
    strong(label),
    text(' (under '),
    strong(DESKTOP_UI_LABELS.moreOptions),
    text('): '),
    inline(value),
  ]
}

// The GraphGenomeView plugin's add-track form
// (src/GraphAddTrackWorkflow in jbrowse-plugin-graphgenomeviewer), held by
// scripts/check-menu-labels.ts against that checkout the way DESKTOP_UI_LABELS
// is held against this repo.
export const GRAPH_FORM_LABELS = {
  workflow: 'Add pangenome graph track',
  fileType: 'File type',
  sample: 'Sample name in the graph',
  trackName: 'Track name',
  assembly: 'Assembly',
}

const GRAPH_ADAPTERS: Record<
  string,
  {
    choice: string
    trackType: string
    locationSlot: string
    suffix: (adapter: Record<string, unknown>) => string
  }
> = {
  GfaTabixAdapter: {
    choice: 'Indexed GFA (gfa-to-tabix .segs.bed.gz or .graph.bed.gz)',
    trackType: 'GraphTrack',
    locationSlot: 'segmentsLocation',
    suffix: adapter =>
      adapter.format === 2 ? '.graph.bed.gz' : '.segs.bed.gz',
  },
  MinigraphBubbleAdapter: {
    choice: 'Minigraph bubbles (tabix BED)',
    trackType: 'FeatureTrack',
    locationSlot: 'bubblesLocation',
    suffix: () => '',
  },
}

// The pangenome graph form builds one track type per adapter, so a track of
// any other type over it goes in as pasted JSON
function graphForm(trackType: unknown, adapterType: unknown) {
  const form = GRAPH_ADAPTERS[currentAdapterType(String(adapterType))]
  return form?.trackType === trackType ? form : undefined
}

export function isGraphAdapter(adapterType: string) {
  return currentAdapterType(adapterType) in GRAPH_ADAPTERS
}

const WALKS_CHOICE = 'Haplotype walks (.walks.gz)'

export function graphFormChoice(
  trackType: string,
  adapterType: string,
  readsWalks: boolean,
) {
  const choice = graphForm(trackType, adapterType)?.choice
  return choice && readsWalks ? WALKS_CHOICE : choice
}

function uris(value: unknown, key?: string): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(item =>
      key === 'bigWigs' && typeof item === 'string' ? [item] : uris(item),
    )
  }
  if (value === null || typeof value !== 'object') {
    return []
  }
  return Object.entries(value).flatMap(([k, child]) =>
    (k === 'uri' || k === 'walksUri') && typeof child === 'string'
      ? [child]
      : uris(child, k),
  )
}

// A file written as a bare string counts too, and addRelativeUris is what
// knows which strings those are.
export function configFileUris(config: unknown) {
  const lifted = structuredClone(config)
  if (typeof lifted === 'object' && lifted !== null) {
    addRelativeUris(
      lifted as Record<string, unknown>,
      new URL('https://config.invalid/'),
    )
  }
  return [...new Set(uris(lifted))]
}

// `hosted` adds the note that a URL can be swapped for a local path, for the
// steps (a paste, a graph form) that do not say so themselves.
// A relative uri resolves against the config.json it sits in, and a paste or a
// form has none, so the reader's copy loads nothing until it names a real file.
function relativeUriNote(config: unknown, hosted = false): RootContent[] {
  const all = configFileUris(config)
  const relative = all.filter(uri => !/^(\w+:\/\/|\/)/.test(uri))
  // A hosted copy says nothing to a reader holding the files locally.
  if (hosted && !relative.length && all.some(uri => /^https?:\/\//.test(uri))) {
    const walks = asRecord(asRecord(config).adapter).walksUri
    return [
      ...(typeof walks === 'string'
        ? [
            paragraph([
              text('A walk track reads '),
              inline(`${walks}.walks.gz`),
              text(' and the '),
              inline('.idx'),
              text(' beside it, so keep those two together.'),
            ]),
          ]
        : []),
      paragraph([
        text(
          'This opens the files at their URLs. To open your own copies in JBrowse Desktop, replace each URL with the file’s path on this computer; JBrowse Web cannot read a path, so open a local file through the file picker in the Open track form instead.',
        ),
      ]),
    ]
  }
  return relative.length
    ? [
        paragraph([
          ...relative.flatMap((uri, i) => [
            ...(i > 0 ? [text(', ')] : []),
            inline(uri),
          ]),
          text(
            relative.length > 1
              ? ' are relative to a config.json. Replace each with its URL or its path on this computer.'
              : ' is relative to a config.json. Replace it with its URL or its path on this computer.',
          ),
        ]),
      ]
    : []
}

function field(label: string, value: string) {
  return [strong(label), text(': '), inline(value)]
}

// The form's fields, filled from the config, or undefined for a config the
// form has no field for (a display the config sets by hand).
function graphFormNodes(
  config: Record<string, unknown>,
): RootContent[] | undefined {
  const adapter = asRecord(config.adapter)
  const form = graphForm(config.type, adapter.type)
  const assembly = (config.assemblyNames as unknown[] | undefined)?.[0]
  if (!form || config.displays || typeof assembly !== 'string') {
    return undefined
  }
  const file =
    typeof adapter.uri === 'string'
      ? `${adapter.uri}${form.suffix(adapter)}`
      : asRecord(adapter[form.locationSlot]).uri
  if (typeof file !== 'string') {
    return undefined
  }
  const sample = asRecord(adapter.assemblyNameToPanSN)[assembly]
  return [
    raw('<div class="desktop-steps">'),
    paragraph([
      ...openTrackIntro(),
      text(', choose '),
      strong(GRAPH_FORM_LABELS.workflow),
      text(', and fill in:'),
    ]),
    bullets([
      field(GRAPH_FORM_LABELS.fileType, form.choice),
      field('Path', file),
      ...(typeof sample === 'string'
        ? [field(GRAPH_FORM_LABELS.sample, sample)]
        : []),
      field(GRAPH_FORM_LABELS.trackName, String(config.name ?? config.trackId)),
      field(GRAPH_FORM_LABELS.assembly, assembly),
    ]),
    ...relativeUriNote(config, true),
    raw('</div>'),
  ]
}

function openTrackIntro() {
  return [
    text(
      'In JBrowse Desktop, or in any running JBrowse Web session, open a view on this track’s assembly, then ',
    ),
    strong(DESKTOP_UI_LABELS.openTrack),
  ]
}

// The flags deriveAddTrackArgs can emit that the form has an input for. The
// form has none for a category, display defaults or a BED pair, and no way to
// name an adapter or track type other than the ones it infers from the file
// name, so a config needing any of those keeps the pasted JSON.
const FORM_FLAGS = new Set([
  '--trackId',
  '--name',
  '--assemblyNames',
  '--indexFile',
  '--load',
])

// Adapters whose add-track form shows a picker of its own: the synteny
// adapters ask for an assembly pair, and GWAS for its score column.
const PICKER_ADAPTERS = new Set([...syntenyAdapterTypes, 'GWASAdapter'])

function formNodes(config: Record<string, unknown>): RootContent[] | undefined {
  const args = deriveAddTrackArgs(config)
  if (!args) {
    return undefined
  }
  const [, file = '', ...rest] = args
  const flags = new Map<string, string>()
  for (let i = 0; i < rest.length; i += 2) {
    flags.set(rest[i]!, rest[i + 1]!)
  }
  const name = flags.get('--name')
  const assembly = flags.get('--assemblyNames')
  const adapterType = guessAdapterType(file)
  if (
    !name ||
    !assembly ||
    assembly.includes(',') ||
    !adapterType ||
    PICKER_ADAPTERS.has(adapterType) ||
    [...flags.keys()].some(flag => !FORM_FLAGS.has(flag))
  ) {
    return undefined
  }
  const index = flags.get('--indexFile')
  return [
    raw('<div class="desktop-steps">'),
    paragraph([
      ...openTrackIntro(),
      text(' and, in '),
      strong(DESKTOP_UI_LABELS.addFromFile),
      text(', enter:'),
    ]),
    bullets([
      field(DESKTOP_UI_LABELS.mainFile, file),
      ...(index ? [field(DESKTOP_UI_LABELS.indexFile, index)] : []),
    ]),
    paragraph([
      text(
        'JBrowse reads the adapter and track type off the file name. Then fill in:',
      ),
    ]),
    bullets([
      field(DESKTOP_UI_LABELS.trackName, name),
      field(DESKTOP_UI_LABELS.assembly, assembly),
    ]),
    paragraph([text('Click '), strong(DESKTOP_UI_LABELS.add), text('.')]),
    ...relativeUriNote(config),
    raw('</div>'),
  ]
}

// `keepsTrackId` is set for a track a session on the same page opens by its
// trackId: the form mints its own, so only the pasted config keeps the one that
// session names.
export function desktopTrackNodes(
  config: Record<string, unknown>,
  json: string,
  keepsTrackId = false,
): RootContent[] {
  const track = expandTrackShorthand(config)
  const form =
    graphFormNodes(track) ?? (keepsTrackId ? undefined : formNodes(config))
  if (form) {
    return form
  }
  return [
    raw('<div class="desktop-steps">'),
    paragraph([
      ...openTrackIntro(),
      text(', choose '),
      strong(DESKTOP_UI_LABELS.pasteJson),
      text(', and paste:'),
    ]),
    { type: 'code', lang: 'json', value: json } satisfies Code,
    ...relativeUriNote(config, true),
    ...(track.type === 'SyntenyTrack'
      ? [
          paragraph([
            text('That shows it in the linear view. For the synteny view, open '),
            strong(DESKTOP_UI_LABELS.syntenyView),
            text(', pick the track under '),
            strong(DESKTOP_UI_LABELS.quickStart),
            text(', and click '),
            strong(DESKTOP_UI_LABELS.launch),
            text('.'),
          ]),
        ]
      : []),
    raw('</div>'),
  ]
}

// The index files the add-genome form asks for once it recognizes a format,
// named the way the format table derives them. The form does not derive them
// itself: it warns "This format needs its index file(s)" and waits, so a reader
// pasting only the FASTA gets stuck where the config shorthand and the CLI
// would both have filled them in.
function sidecarSuffixes(file: string) {
  return sequenceFormatOf(fileNameOf(file))?.sidecars.map(s => s.suffix)
}

// `cytobands` as the form writes it (a CytobandAdapter over one file), as the
// uri shorthand or as a bare string; a custom adapter has no field and refuses the whole tab.
function cytobandsUri(cytobands: unknown) {
  if (typeof cytobands === 'string') {
    return nonEmpty(cytobands)
  }
  const slot = asRecord(cytobands)
  const adapter = asRecord(slot.adapter)
  return (
    nonEmpty(slot.uri) ??
    (adapter.type === undefined || adapter.type === 'CytobandAdapter'
      ? (nonEmpty(adapter.uri) ??
        nonEmpty(asRecord(adapter.cytobandLocation).uri))
      : undefined)
  )
}

export function desktopAssemblyNodes(
  config: unknown,
): RootContent[] | undefined {
  const {
    name,
    uri,
    displayName,
    sequence,
    refNameAliases,
    cytobands,
    ...restTop
  } = asRecord(config)
  const {
    type: sequenceType,
    trackId,
    adapter,
    ...seqExtra
  } = asRecord(sequence)
  const {
    type: adapterType,
    uri: adapterUri,
    ...adapterExtra
  } = asRecord(adapter)

  const assemblyName = nonEmpty(name)
  const file = nonEmpty(uri) ?? nonEmpty(adapterUri)
  // the same bar deriveAddAssembly holds the CLI tab to: the uri shorthand and
  // the boilerplate the form itself writes back. An explicit adapter type or a
  // non-sibling faiLocation is a config the form cannot be walked through.
  const boilerplateSequence =
    adapterType === undefined &&
    (sequenceType === undefined || sequenceType === 'ReferenceSequenceTrack') &&
    (trackId === undefined ||
      trackId === `${assemblyName}-ReferenceSequenceTrack`) &&
    Object.keys(seqExtra).length === 0 &&
    Object.keys(adapterExtra).length === 0
  const sidecars = file
    ? sidecarSuffixes(file)
    : undefined
  const aliases = aliasesUri(refNameAliases)
  const cytobandFile = cytobandsUri(cytobands)
  // resolved as an object rather than a boolean so the pieces stay narrowed:
  // the tab exists exactly when the form has an input for every key
  const resolved =
    assemblyName &&
    file &&
    sidecars &&
    boilerplateSequence &&
    Object.keys(restTop).length === 0 &&
    (refNameAliases === undefined || aliases) &&
    (cytobands === undefined || cytobandFile)
      ? { assemblyName, urls: [file, ...sidecars.map(ext => `${file}${ext}`)] }
      : undefined
  const display = nonEmpty(displayName)
  return resolved
    ? [
        raw('<div class="desktop-steps">'),
        ...(defaultConfigUrl(resolved.assemblyName)
          ? [
              paragraph([
                inline(resolved.assemblyName),
                text(
                  ' is one of the genomes JBrowse Desktop hosts, with gene tracks already set up: on the start screen click ',
                ),
                strong(DESKTOP_UI_LABELS.allGenomes),
                text(' and pick it. To load the files of this config instead:'),
              ]),
            ]
          : []),
        paragraph([
          text('In JBrowse Desktop, '),
          strong(DESKTOP_UI_LABELS.openGenome),
          text(' on the start screen (or '),
          strong(DESKTOP_UI_LABELS.openGenomeMenu),
          text(' in a session), then '),
          strong(DESKTOP_UI_LABELS.fromUrl),
          text(
            resolved.urls.length > 1
              ? ' and paste, one per line:'
              : ' and paste:',
          ),
        ]),
        {
          type: 'code',
          lang: 'text',
          value: resolved.urls.join('\n'),
        } satisfies Code,
        ...(resolved.urls.some(url => /^https?:\/\//.test(url))
          ? [
              paragraph([
                text('To use copies on this computer, click '),
                strong(DESKTOP_UI_LABELS.localFiles),
                text(
                  resolved.urls.length > 1
                    ? ' and choose these files together.'
                    : ' and choose the file.',
                ),
              ]),
            ]
          : []),
        paragraph([
          text('JBrowse reads the format off the file name. Then fill in:'),
        ]),
        bullets([
          [
            strong(DESKTOP_UI_LABELS.genomeName),
            text(': '),
            inline(resolved.assemblyName),
          ],
          ...(display
            ? [moreOption(DESKTOP_UI_LABELS.displayName, display)]
            : []),
          ...(aliases
            ? [moreOption(DESKTOP_UI_LABELS.refNameAliases, aliases)]
            : []),
          ...(cytobandFile
            ? [moreOption(DESKTOP_UI_LABELS.cytobands, cytobandFile)]
            : []),
        ]),
        ...relativeUriNote(config),
        raw('</div>'),
      ]
    : undefined
}
