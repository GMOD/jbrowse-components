export type IndexableFormat = 'gff3' | 'gtf' | 'vcf' | 'genbank'

// single source of truth for what `jbrowse text-index` can index: which adapter
// types, where each keeps its file location, and which line parser to use.
// Everything else (the adapter dispatch, the CLI's supported() gate, the
// filename guesser, the add-track form's index offer) derives from this table.
export const indexableAdapters: Record<
  string,
  { locationKey: string; format: IndexableFormat }
> = {
  Gff3Adapter: { locationKey: 'gffLocation', format: 'gff3' },
  Gff3TabixAdapter: { locationKey: 'gffGzLocation', format: 'gff3' },
  GtfAdapter: { locationKey: 'gtfLocation', format: 'gtf' },
  GtfTabixAdapter: { locationKey: 'gtfGzLocation', format: 'gtf' },
  VcfAdapter: { locationKey: 'vcfLocation', format: 'vcf' },
  VcfTabixAdapter: { locationKey: 'vcfGzLocation', format: 'vcf' },
  GenbankAdapter: { locationKey: 'genbankLocation', format: 'genbank' },
}

export function isSupportedIndexingAdapter(type = '') {
  return type in indexableAdapters
}

/**
 * Whether adding a track of this type indexes it unless the form says
 * otherwise. Annotation files are searched by gene name; a variant file's ids
 * run to millions of rows, an index that is asked for rather than assumed.
 */
export function indexesOnAdd(type = '') {
  const format = indexableAdapters[type]?.format
  return format !== undefined && format !== 'vcf'
}
