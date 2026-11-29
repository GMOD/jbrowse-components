import { fileNameOf, sequenceFormatOf } from '@jbrowse/add-track-core/formats'

export interface MakeAssemblyOptions {
  /**
   * URL to a sequence file: a FASTA (optionally bgzipped), `.2bit`, GenBank or
   * `.chrom.sizes`
   */
  fastaUri: string
  /** defaults to the file's base name, e.g. `hg38.fa.gz` -> `hg38` */
  name?: string
  faiUri?: string
  gziUri?: string
  aliases?: string[]
  refNameAliasesUri?: string
}

/** true when a string names a sequence file (vs. a hub name like `hg38`) */
export function isSequenceUri(uri: string) {
  return sequenceFormatOf(fileNameOf(uri)) !== undefined
}

/** strip path and sequence extension: `.../hg19.fa.gz` -> `hg19` */
export function assemblyNameFromUri(uri: string) {
  const file = fileNameOf(uri)
  return sequenceFormatOf(file)?.stem ?? file
}

/**
 * Build an assembly config for a sequence file (indexed FASTA, bgzipped FASTA,
 * `.2bit`, GenBank or `.chrom.sizes`, whatever the format table reads as a
 * sequence) — the boilerplate you'd otherwise write by hand. In the common
 * case it is the flat `{ name, uri }` shorthand: jbrowse-core's assembly config
 * picks the concrete adapter type (`IndexedFastaAdapter`, `TwoBitAdapter` and
 * the rest) from the extension, derives the `.fai`/`.gzi` siblings, and
 * fills in the `ReferenceSequenceTrack` at load time, so no adapter-type
 * knowledge lives here. A non-sibling index (`faiUri`/`gziUri`) widens `sequence`
 * to its adapter form, the only shape with a slot for the override.
 * `refNameAliasesUri` points at a tab-separated aliases file (as UCSC publishes)
 * so a track whose reference names differ from the sequence (e.g. a BAM using
 * `chr1` against a `1`-named reference) still lines up.
 */
export function makeAssembly(opts: MakeAssemblyOptions) {
  const {
    fastaUri,
    name = assemblyNameFromUri(fastaUri),
    faiUri,
    gziUri,
    aliases = [],
    refNameAliasesUri,
  } = opts
  return {
    name,
    aliases,
    // flat { name, uri } shorthand; a non-sibling index has no home there, so it
    // widens to the sequence.adapter form (the bare uri still infers the type)
    ...(faiUri || gziUri
      ? {
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: `${name}-ReferenceSequenceTrack`,
            adapter: {
              uri: fastaUri,
              ...(faiUri ? { faiLocation: { uri: faiUri } } : {}),
              ...(gziUri ? { gziLocation: { uri: gziUri } } : {}),
            },
          },
        }
      : { uri: fastaUri }),
    ...(refNameAliasesUri
      ? { refNameAliases: { uri: refNameAliasesUri } }
      : {}),
  }
}
