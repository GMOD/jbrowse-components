import {
  sequenceFormatOf,
  sidecarOf,
  withSuffix,
} from '@jbrowse/add-track-core/formats'

import { deepEqual } from './deepEqual.ts'
import { getFileName } from './getFileName.ts'
import { isLocalPathLocation, isUriLocation } from './types/data.ts'

import type { FileLocation } from './types/data.ts'

// Shared assembly "add sequence" form logic used by both the jbrowse-desktop
// Open genome(s) dialog and the in-app data-management Assembly manager. Pure
// (no React, no MST, no product wiring) so it can live in core and be reused by
// both surfaces. The one product-specific step — turning a plain FASTA into a
// usable adapter — is injected into buildAssemblyConf (desktop runs samtools
// faidx to produce an IndexedFastaAdapter; web keeps an UnindexedFastaAdapter).

export const adapterTypes = [
  'IndexedFastaAdapter',
  'BgzipFastaAdapter',
  'FastaAdapter',
  'TwoBitAdapter',
  'GenbankSequenceAdapter',
  'ChromSizesAdapter',
] as const

export type AdapterType = (typeof adapterTypes)[number]

export const adapterLabels: Record<AdapterType, string> = {
  IndexedFastaAdapter: 'FASTA with index (.fa + .fai)',
  BgzipFastaAdapter: 'Compressed FASTA (.fa.gz + .fai + .gzi)',
  FastaAdapter: 'FASTA (automatically indexed)',
  TwoBitAdapter: '2bit file (.2bit)',
  GenbankSequenceAdapter: 'GenBank (.gb, .gbk, .gbff)',
  ChromSizesAdapter: 'Chromosome sizes, no sequence (.chrom.sizes)',
}

// The formats that bring bases with them. ChromSizesAdapter is the one that
// does not: it names the assembly's sequences and their lengths and stops
// there, which is the whole point of it (six wheat genomes are tens of
// gigabytes as sequence and a few kilobytes as names and lengths) and also
// everything a caller has to warn about. `jbrowse add-assembly` has taken
// `--type chromSizes` since long before this pane offered it.
export function adapterHasSequence(adapterSelection: AdapterType) {
  return adapterSelection !== 'ChromSizesAdapter'
}

export interface FormState {
  adapterSelection: AdapterType
  assemblyName: string
  assemblyDisplayName: string
  fastaLocation: FileLocation
  faiLocation: FileLocation
  gziLocation: FileLocation
  twoBitLocation: FileLocation
  genbankLocation: FileLocation
  chromSizesLocation: FileLocation
  refNameAliasesLocation: FileLocation
  cytobandsLocation: FileLocation
}

// The form fields that hold a file rather than text.
export type LocationField = {
  [K in keyof FormState]: FormState[K] extends FileLocation ? K : never
}[keyof FormState]

export const sidecarRoles = ['fai', 'gzi'] as const

export type SidecarRole = (typeof sidecarRoles)[number]

// What each index sidecar is called, where it lives on the form, and the
// extension it takes next to its sequence file.
export const sidecars = {
  fai: {
    field: 'faiLocation',
    ext: '.fai',
    label: 'FASTA index (.fai) file',
  },
  gzi: {
    field: 'gziLocation',
    ext: '.gzi',
    label: 'FASTA gzip index (.gzi) file',
  },
} as const satisfies Record<
  SidecarRole,
  { field: LocationField; ext: string; label: string }
>

// The sidecars each format cannot load without. One table because the same
// condition was written out at four sites and they drifted: the staging button
// gated on a copy that let a .fa.gz through with neither index, straight into
// getAdapterConfig's "FASTA, FAI, and GZI locations are all required".
const requiredSidecars: Record<AdapterType, SidecarRole[]> = {
  IndexedFastaAdapter: ['fai'],
  BgzipFastaAdapter: ['fai', 'gzi'],
  FastaAdapter: [],
  TwoBitAdapter: [],
  GenbankSequenceAdapter: [],
  ChromSizesAdapter: [],
}

// The file each format is opened by. A table rather than an `=== 'TwoBit'` test
// per site, because chrom.sizes is the primary for one format and a 2bit's
// optional sidecar for another, and the two answers were about to be spelled
// out at three call sites.
const primaryFields = {
  IndexedFastaAdapter: 'fastaLocation',
  BgzipFastaAdapter: 'fastaLocation',
  FastaAdapter: 'fastaLocation',
  TwoBitAdapter: 'twoBitLocation',
  GenbankSequenceAdapter: 'genbankLocation',
  ChromSizesAdapter: 'chromSizesLocation',
} as const satisfies Record<AdapterType, LocationField>

// Curried field setter for the add-assembly form:
// makeSetField(setForm)('faiLocation') returns a value setter that merges just
// that field. Shared by AdvancedOptions and SequenceAdapterInputs so the
// immutable-update logic lives in one place.
export function makeSetField(
  setForm: (update: (prev: FormState) => FormState) => void,
) {
  return <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) => {
      setForm(f => ({ ...f, [key]: value }))
    }
}

const blank: FileLocation = { uri: '', locationType: 'UriLocation' }

export function initialFormState(): FormState {
  return {
    adapterSelection: adapterTypes[0],
    assemblyName: '',
    assemblyDisplayName: '',
    fastaLocation: blank,
    faiLocation: blank,
    gziLocation: blank,
    twoBitLocation: blank,
    genbankLocation: blank,
    chromSizesLocation: blank,
    refNameAliasesLocation: blank,
    cytobandsLocation: blank,
  }
}

function guessedName(location: FileLocation) {
  const filename = getFileName(location)
  return filename ? getAssemblyNameFromFilename(filename) : ''
}

// The URL field fires on every keystroke, so a name or sidecar still equal to
// what the previous location would have guessed is a guess, not a user edit,
// and follows the new location.
function nextAssemblyName(
  state: FormState,
  previous: FileLocation,
  location: FileLocation,
) {
  return state.assemblyName && state.assemblyName !== guessedName(previous)
    ? state.assemblyName
    : guessedName(location)
}

export function applyPrimaryFile(
  state: FormState,
  location: FileLocation,
): FormState {
  const filename = getFileName(location)
  const detected = filename ? detectAdapterType(filename) : undefined
  const assemblyName = nextAssemblyName(
    state,
    state[primaryFields[state.adapterSelection]],
    location,
  )
  if (detected && primaryFields[detected] !== 'fastaLocation') {
    return {
      ...state,
      [primaryFields[detected]]: location,
      adapterSelection: detected,
      assemblyName,
    }
  }
  const adapterSelection = detected ?? state.adapterSelection
  return {
    ...state,
    fastaLocation: location,
    adapterSelection,
    assemblyName,
    ...guessSidecarLocations(state, location, adapterSelection),
  }
}

// Prefill conventional .fai/.gzi sidecars sitting next to the chosen FASTA,
// leaving any field the user already set untouched. Spreading the source
// location carries over its baseUri.
function guessSidecarLocations(
  state: FormState,
  location: FileLocation,
  adapterSelection: AdapterType,
): Partial<FormState> {
  const guesses: Partial<FormState> = {}
  for (const role of requiredSidecars[adapterSelection]) {
    const { field, ext } = sidecars[role]
    const stillGuessed =
      isBlank(state[field]) ||
      deepEqual(state[field], sidecar(state.fastaLocation, ext))
    const guess = stillGuessed ? sidecar(location, ext) : undefined
    if (guess) {
      guesses[field] = guess
    }
  }
  return guesses
}

function sidecar(
  location: FileLocation,
  ext: string,
): FileLocation | undefined {
  // a URI picked through an account has no sibling (see siblingLocation)
  if (isUriLocation(location) && !location.internetAccountId) {
    return { ...location, uri: withSuffix(location.uri, ext) }
  }
  if (isLocalPathLocation(location)) {
    return { ...location, localPath: `${location.localPath}${ext}` }
  }
  return undefined
}

export type SequenceFileField = 'twoBitLocation' | 'genbankLocation'

export function applySequenceFile(
  state: FormState,
  field: SequenceFileField,
  location: FileLocation,
): FormState {
  return {
    ...state,
    [field]: location,
    assemblyName: nextAssemblyName(state, state[field], location),
  }
}

export function applyTwoBitFile(state: FormState, location: FileLocation) {
  return applySequenceFile(state, 'twoBitLocation', location)
}

// Everything about the genome just staged, gone, so the next one starts clean.
// The chosen format survives on purpose: in the manual form it is what the user
// picked, and the guided path overwrites it from the next file set anyway.
export function clearFormFields(state: FormState): FormState {
  return { ...initialFormState(), adapterSelection: state.adapterSelection }
}

// Clear only the sequence-file fields (and their required index sidecars),
// keeping assembly-level metadata the user already entered — name, display name,
// refName aliases, cytobands. Used by the recognition card's "change" link so
// swapping a mis-picked sequence file doesn't discard everything else.
export function clearSequenceFiles(state: FormState): FormState {
  return {
    ...state,
    fastaLocation: blank,
    faiLocation: blank,
    gziLocation: blank,
    twoBitLocation: blank,
    genbankLocation: blank,
    chromSizesLocation: blank,
  }
}

export function getBaseAssemblyConfig(state: FormState) {
  return {
    name: state.assemblyName,
    ...(state.assemblyDisplayName
      ? { displayName: state.assemblyDisplayName }
      : {}),
    ...(!isBlank(state.refNameAliasesLocation)
      ? {
          refNameAliases: {
            adapter: {
              type: 'RefNameAliasAdapter',
              location: state.refNameAliasesLocation,
            },
          },
        }
      : {}),
    ...(!isBlank(state.cytobandsLocation)
      ? {
          cytobands: {
            adapter: {
              type: 'CytobandAdapter',
              cytobandLocation: state.cytobandsLocation,
            },
          },
        }
      : {}),
  }
}

export type AssemblyAdapter =
  | {
      type: 'IndexedFastaAdapter'
      fastaLocation: FileLocation
      faiLocation: FileLocation
    }
  | {
      type: 'BgzipFastaAdapter'
      fastaLocation: FileLocation
      faiLocation: FileLocation
      gziLocation: FileLocation
    }
  | {
      type: 'UnindexedFastaAdapter'
      fastaLocation: FileLocation
    }
  | {
      type: 'TwoBitAdapter'
      twoBitLocation: FileLocation
      // optional, and omitted rather than written blank: a 2bit carries its own
      // sequence names, and a blank UriLocation here is resolved like any other
      // relative location, which on desktop lands on the session file's own
      // directory and fails the assembly with `EISDIR`
      chromSizesLocation?: FileLocation
    }
  | {
      type: 'GenbankSequenceAdapter'
      genbankLocation: FileLocation
    }
  | {
      type: 'ChromSizesAdapter'
      chromSizesLocation: FileLocation
    }

export type AssemblyConf = ReturnType<typeof getBaseAssemblyConfig> & {
  sequence: {
    type: 'ReferenceSequenceTrack'
    trackId: string
    adapter: AssemblyAdapter
  }
}

export function isBlank(location: FileLocation) {
  return 'uri' in location && location.uri === ''
}

// The form can be opened only once the chosen format's primary file is there.
// Secondary files (.fai/.gzi) are validated later in getAdapterConfig.
export function primaryLocation(form: FormState) {
  return form[primaryFields[form.adapterSelection]]
}

export function formHasSequence(form: FormState) {
  return !isBlank(primaryLocation(form))
}

// The name the assembly is saved under. Trimmed because surrounding whitespace
// is never intentional and would otherwise create near-duplicate assemblies
// ("hg38" vs "hg38 ") that a caller's duplicate check can't catch.
export function getAssemblyName(form: FormState) {
  return form.assemblyName.trim()
}

// The index files the chosen format requires that the form doesn't have yet.
// getAdapterConfig throws on the same condition; asking first is what lets a
// caller disable its submit button instead of letting the user click it and
// read a stack trace back, and lets the pane offer an input for each one.
export function getMissingSidecars(form: FormState) {
  return requiredSidecars[form.adapterSelection]
    .map(role => sidecars[role])
    .filter(({ field }) => isBlank(form[field]))
}

// Whether the form can be submitted/staged: a primary sequence file, everything
// that file's format requires, and a (non-whitespace) name. Shared so every
// add-assembly surface gates its submit button the same way.
export function isFormReady(form: FormState) {
  return (
    formHasSequence(form) &&
    !!getAssemblyName(form) &&
    !getMissingSidecars(form).length
  )
}

// Whether the user has put anything in the form. A caller that submits a
// separate list (desktop stages several genomes) uses this to refuse rather
// than silently drop a genome the user was halfway through entering.
export function isFormDirty(form: FormState) {
  return formHasSequence(form) || !!getAssemblyName(form)
}

// The non-primary files the built config will actually reference, and the ones
// it won't. chrom.sizes reaches a TwoBitAdapter and nothing else, so listing it
// under a FASTA promises a file getAdapterConfig drops on the floor.
export function partitionExtraLocations(form: FormState) {
  const { adapterSelection } = form
  const required = requiredSidecars[adapterSelection]
  // it is the primary file for ChromSizesAdapter and listed by the row above
  // the extras, so it belongs in neither list there
  const chromSizesReaches =
    adapterSelection === 'TwoBitAdapter' ||
    adapterSelection === 'ChromSizesAdapter'
  const sidecarLocation = (role: SidecarRole) => form[sidecars[role].field]
  const used = [
    ...required.map(sidecarLocation),
    ...(adapterSelection === 'TwoBitAdapter' ? [form.chromSizesLocation] : []),
    form.refNameAliasesLocation,
    form.cytobandsLocation,
  ].filter(loc => !isBlank(loc))
  const unused = [
    ...sidecarRoles
      .filter(role => !required.includes(role))
      .map(sidecarLocation),
    ...(chromSizesReaches ? [] : [form.chromSizesLocation]),
  ].filter(loc => !isBlank(loc))
  return { used, unused }
}

// The add-genome pane reads sequence files off the format table, so it places
// exactly the files that `jbrowse add-assembly` and the track guessers accept.
// Every table pattern anchors to the end of the name, which is why getFileName
// drops a URI's query string — a presigned link's few hundred characters of
// signature would otherwise be what these match against.
export function getAssemblyNameFromFilename(filename: string) {
  return sequenceFormatOf(filename)?.stem ?? filename
}

// A plain FASTA is left to the selection the form already has: whether it is
// indexed, or indexed for the user, is the product's call
export function detectAdapterType(filename: string) {
  const adapterType = sequenceFormatOf(filename)?.adapterType
  return adapterTypes.find(
    t => t !== 'IndexedFastaAdapter' && t === adapterType,
  )
}

const roleOfSequenceAdapter: Record<string, FileRole> = {
  IndexedFastaAdapter: 'fasta',
  BgzipFastaAdapter: 'fastaGz',
  TwoBitAdapter: 'twoBit',
  GenbankSequenceAdapter: 'genbank',
  ChromSizesAdapter: 'chromSizes',
}

export type FileRole =
  | 'fasta'
  | 'fastaGz'
  | 'fai'
  | 'gzi'
  | 'twoBit'
  | 'genbank'
  | 'chromSizes'
  | 'cytobands'
  | 'refNameAliases'

const roleOfSidecar: Record<string, FileRole> = {
  faiLocation: 'fai',
  gziLocation: 'gzi',
}

// Classify a single filename into the assembly slot it belongs to, by
// extension. Returns undefined for files we can't place. Order matters: index
// sidecars (.fai/.gzi) are checked before the fasta patterns they share a stem
// with, and the sequence formats before the looser cytoband/alias name matches.
export function classifyFilename(filename: string): FileRole | undefined {
  const sidecar = sidecarOf(filename)
  const adapterType = sequenceFormatOf(filename)?.adapterType
  return (
    (sidecar ? roleOfSidecar[sidecar.field] : undefined) ??
    (adapterType === undefined
      ? undefined
      : roleOfSequenceAdapter[adapterType]) ??
    (/cytoband/i.test(filename)
      ? 'cytobands'
      : /alias/i.test(filename)
        ? 'refNameAliases'
        : undefined)
  )
}

// Sort a dropped/pasted set of files into the assembly form fields, picking the
// adapter and assembly name from whichever file is the primary sequence.
//
// The primary is chosen once, up front, and then answers for the adapter, the
// sequence field and the name together. Letting each branch overwrite as it went
// ran two independent last-wins rules that could disagree: a .2bit ahead of a .fa
// took the adapter while the .fa took the name, so the form opened one genome's
// sequence under the other genome's name, and the "more than one genome" notice
// named the file it was not reading.
export function classifyAssemblyFiles(
  locations: FileLocation[],
): Partial<FormState> {
  const result: Partial<FormState> = {}
  const classified = classifyLocations(locations)
  for (const { location, role } of classified) {
    const field = role && extraFields[role]
    if (field) {
      result[field] = location
    }
  }
  const primary = partitionSequences(classified).genomes.at(-1)
  // A chrom.sizes leads only when nothing that carries bases is in the set: it
  // is the 2bit's optional sequence-name sidecar in every other drop, and
  // promoting it would silently downgrade `hg38.2bit + hg38.chrom.sizes` to an
  // assembly with no sequence.
  if (!primary && !isBlank(result.chromSizesLocation ?? blank)) {
    return {
      ...result,
      adapterSelection: 'ChromSizesAdapter',
      assemblyName: getAssemblyNameFromFilename(
        getFileName(result.chromSizesLocation!),
      ),
    }
  }
  if (primary) {
    const adapterSelection = sequenceAdapter(primary.role, classified)
    result.assemblyName = getAssemblyNameFromFilename(
      getFileName(primary.location),
    )
    result.adapterSelection = adapterSelection
    result[primaryFields[adapterSelection]] = primary.location
  }
  return result
}

function sequenceAdapter(
  role: FileRole | undefined,
  classified: ClassifiedLocation[],
) {
  return role === 'twoBit'
    ? 'TwoBitAdapter'
    : role === 'genbank'
      ? 'GenbankSequenceAdapter'
      : role === 'fastaGz'
        ? 'BgzipFastaAdapter'
        : // a plain FASTA with no .fai in the set indexes itself on submit
          classified.some(f => f.role === 'fai')
          ? 'IndexedFastaAdapter'
          : 'FastaAdapter'
}

// The roles that describe the sequence itself. Exactly one of these is the
// genome being added, so a set holding two holds two genomes and the caller
// warns about it, unless partitionSequences reads one as annotation.
const sequenceRoles: ReadonlySet<FileRole> = new Set([
  'fasta',
  'fastaGz',
  'twoBit',
  'genbank',
])

export function isSequenceRole(role: FileRole | undefined) {
  return role !== undefined && sequenceRoles.has(role)
}

// A GenBank beside a FASTA or 2bit is that genome's annotation, as Prokka writes
// .fna + .gbk + .gff, not a second genome. It stays the genome when nothing else
// in the set can open as dropped: NCBI's FTP pair is a plain-gzip .fna.gz with
// no .fai or .gzi beside its .gbff.gz, and only the GenBank opens, so it is
// the primary whatever the drop order.
export function partitionSequences(classified: ClassifiedLocation[]) {
  const sequences = classified.filter(f => isSequenceRole(f.role))
  const genbanks = sequences.filter(f => f.role === 'genbank')
  const others = sequences.filter(f => f.role !== 'genbank')
  const opens = others.some(f =>
    requiredSidecars[sequenceAdapter(f.role, classified)].every(sidecar =>
      classified.some(c => c.role === sidecar),
    ),
  )
  return opens
    ? { genomes: others, annotations: genbanks }
    : { genomes: [...others, ...genbanks], annotations: [] }
}

// Where each non-sequence role lands on the form. The sequence roles map to
// nothing on purpose: which field they fill depends on which one is the primary,
// so classifyAssemblyFiles decides that in one place rather than per file.
const extraFields: Record<FileRole, LocationField | undefined> = {
  fai: 'faiLocation',
  gzi: 'gziLocation',
  chromSizes: 'chromSizesLocation',
  cytobands: 'cytobandsLocation',
  refNameAliases: 'refNameAliasesLocation',
  fasta: undefined,
  fastaGz: undefined,
  twoBit: undefined,
  genbank: undefined,
}

export interface ClassifiedLocation {
  location: FileLocation
  role: FileRole | undefined
}

// Every location paired with the slot it belongs in, `undefined` for the ones
// that could not be placed. Callers needing more than one answer about the same
// set — what was placed, what wasn't, which files are sequences — get all of
// them out of this one pass.
export function classifyLocations(
  locations: FileLocation[],
): ClassifiedLocation[] {
  return locations.map(location => ({
    location,
    role: classifyFilename(getFileName(location)),
  }))
}

/**
 * Rebuild the file-location fields (plus adapter/name) of `state` from a freshly
 * classified set of dropped/pasted files.
 *
 * The file set is authoritative: a field it says nothing about resets, so
 * deleting a URL from the box clears the slot it filled. `edited` is the way out
 * — the fields the user set by hand, which the classifier never gets to answer
 * for. Without it, typing a .fai into the "this format needs its index" input
 * and then adding one more URL wiped the .fai and the pane re-asked for it.
 *
 * refName aliases and cytobands merge instead of resetting even when untouched:
 * they are the two slots "More options" also fills, and no file set that omits
 * them is making a claim about them.
 */
export function applyClassifiedFiles(
  state: FormState,
  locations: FileLocation[],
  edited: ReadonlySet<keyof FormState>,
): FormState {
  const classified = classifyAssemblyFiles(locations)
  const pick = <K extends keyof FormState>(key: K, reset: FormState[K]) =>
    edited.has(key) ? state[key] : (classified[key] ?? reset)
  return {
    ...state,
    fastaLocation: pick('fastaLocation', blank),
    faiLocation: pick('faiLocation', blank),
    gziLocation: pick('gziLocation', blank),
    twoBitLocation: pick('twoBitLocation', blank),
    genbankLocation: pick('genbankLocation', blank),
    chromSizesLocation: pick('chromSizesLocation', blank),
    refNameAliasesLocation: pick(
      'refNameAliasesLocation',
      state.refNameAliasesLocation,
    ),
    cytobandsLocation: pick('cytobandsLocation', state.cytobandsLocation),
    adapterSelection: pick('adapterSelection', state.adapterSelection),
    assemblyName: pick('assemblyName', ''),
  }
}

// Build a full assembly config from the form. A plain FASTA has no index, so
// the caller supplies a resolveFastaAdapter callback (desktop runs an
// out-of-process samtools faidx to make an IndexedFastaAdapter; web keeps an
// UnindexedFastaAdapter) used only for the needsFastaIndex case. The name is
// trimmed and reused for a unique-per-open sequence trackId.
export async function buildAssemblyConf(
  form: FormState,
  resolveFastaAdapter: (
    fastaLocation: FileLocation,
  ) => Promise<AssemblyAdapter> | AssemblyAdapter,
): Promise<AssemblyConf> {
  const name = getAssemblyName(form)
  const result = getAdapterConfig(form)
  const adapter =
    result.kind === 'needsFastaIndex'
      ? await resolveFastaAdapter(result.fastaLocation)
      : result.adapter
  return {
    ...getBaseAssemblyConfig({ ...form, assemblyName: name }),
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: `${name}-${Date.now()}`,
      adapter,
    },
  }
}

/**
 * The trackId `genbankTracks` gives the feature track of an assembly read from a
 * GenBank file, undefined for any other assembly. It follows the sequence
 * track's, which is unique to each opening of a file.
 */
export function genbankTrackId({
  trackId,
  adapter,
}: {
  trackId: string
  adapter: { type?: string }
}) {
  return adapter.type === 'GenbankSequenceAdapter'
    ? `${trackId}-features`
    : undefined
}

/**
 * The feature track of each assembly read from a GenBank file, which holds the
 * genes beside the sequence.
 */
export function genbankTracks(confs: AssemblyConf[]) {
  return confs.flatMap(({ name, sequence }) => {
    const { adapter } = sequence
    const trackId = genbankTrackId(sequence)
    return trackId && adapter.type === 'GenbankSequenceAdapter'
      ? [
          {
            type: 'FeatureTrack',
            trackId,
            name: getFileName(adapter.genbankLocation),
            assemblyNames: [name],
            adapter: {
              type: 'GenbankAdapter',
              genbankLocation: adapter.genbankLocation,
            },
          },
        ]
      : []
  })
}

export function urlTextToLocations(text: string): FileLocation[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(uri => ({ uri, locationType: 'UriLocation' as const }))
}

// Either a ready-to-use sequence adapter, or a signal that the chosen plain
// FASTA must be resolved (indexed) before it can become a usable adapter. Kept
// as a discriminated union rather than a sentinel property so the caller can't
// accidentally write an un-indexed FASTA into a saved config.
export type AdapterConfigResult =
  | { kind: 'ready'; adapter: AssemblyAdapter }
  | { kind: 'needsFastaIndex'; fastaLocation: FileLocation }

export function getAdapterConfig({
  adapterSelection,
  fastaLocation,
  faiLocation,
  gziLocation,
  twoBitLocation,
  genbankLocation,
  chromSizesLocation,
}: {
  adapterSelection: AdapterType
  fastaLocation: FileLocation
  faiLocation: FileLocation
  gziLocation: FileLocation
  twoBitLocation: FileLocation
  genbankLocation: FileLocation
  chromSizesLocation: FileLocation
}): AdapterConfigResult {
  if (adapterSelection === 'FastaAdapter') {
    if (isBlank(fastaLocation)) {
      throw new Error('FASTA location is required')
    }
    return { kind: 'needsFastaIndex', fastaLocation }
  }
  if (adapterSelection === 'IndexedFastaAdapter') {
    if (isBlank(fastaLocation) || isBlank(faiLocation)) {
      throw new Error('Both FASTA and FAI locations are required')
    }
    return {
      kind: 'ready',
      adapter: { type: 'IndexedFastaAdapter', fastaLocation, faiLocation },
    }
  }
  if (adapterSelection === 'BgzipFastaAdapter') {
    if (
      isBlank(fastaLocation) ||
      isBlank(faiLocation) ||
      isBlank(gziLocation)
    ) {
      throw new Error('FASTA, FAI, and GZI locations are all required')
    }
    return {
      kind: 'ready',
      adapter: {
        type: 'BgzipFastaAdapter',
        fastaLocation,
        faiLocation,
        gziLocation,
      },
    }
  }
  if (adapterSelection === 'GenbankSequenceAdapter') {
    if (isBlank(genbankLocation)) {
      throw new Error('GenBank location is required')
    }
    return {
      kind: 'ready',
      adapter: { type: 'GenbankSequenceAdapter', genbankLocation },
    }
  }
  if (adapterSelection === 'ChromSizesAdapter') {
    if (isBlank(chromSizesLocation)) {
      throw new Error('Chromosome sizes location is required')
    }
    return {
      kind: 'ready',
      adapter: { type: 'ChromSizesAdapter', chromSizesLocation },
    }
  }
  if (isBlank(twoBitLocation)) {
    throw new Error('2bit location is required')
  }
  return {
    kind: 'ready',
    adapter: isBlank(chromSizesLocation)
      ? { type: 'TwoBitAdapter', twoBitLocation }
      : { type: 'TwoBitAdapter', twoBitLocation, chromSizesLocation },
  }
}
