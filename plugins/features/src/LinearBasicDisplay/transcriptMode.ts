// Every mode here draws transcripts the file names. A fourth that drew the
// UNION of them — one row per gene holding every isoform's exons, what UCSC
// calls dense and Ensembl collapsed — was built and declined: the row reads as
// a gene model while corresponding to no molecule, since each of its
// boundaries can come from a different isoform. A mode that reduces a gene
// picks one of its transcripts; it does not synthesize one.
//
// 'representative' draws the first isoform by `transcripts.sort` (MANE or
// RefSeq Select), else the longest coding.
export const TRANSCRIPT_MODES = ['auto', 'all', 'representative'] as const

export type TranscriptMode = (typeof TRANSCRIPT_MODES)[number]

/** A mode the worker collapses under: `auto` is the display's to resolve. */
export type ResolvedTranscriptMode = Exclude<TranscriptMode, 'auto'>

export const TRANSCRIPT_MODE_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'all', label: 'All transcripts' },
  { value: 'representative', label: 'Representative transcript' },
] as const satisfies readonly { value: TranscriptMode; label: string }[]

/** `auto` draws every transcript up to 100 bp/px and one per gene past it. */
export function resolvedTranscriptMode(mode: TranscriptMode, bpPerPx: number) {
  return mode === 'auto' ? (bpPerPx > 100 ? 'representative' : 'all') : mode
}

// v4.3.0's 'longestCoding' and the old renderer's 'longest' both drew one
// transcript per gene.
export function legacyTranscriptMode(value: unknown): unknown {
  return value === 'longest' || value === 'longestCoding'
    ? 'representative'
    : value
}
