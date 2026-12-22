/** The name `GWASAdapter` reports a score column its file lacks under in a fetch's `facts`. */
export const MISSING_SCORE_COLUMN_FACT = 'gwasMissingScoreColumn'

const COORDINATES = new Set(['chrom', 'chromStart', 'chromEnd'])

/** What to say of a `scoreColumn` the file, holding `columns`, does not declare. */
export function missingScoreColumn(scoreColumn: string, columns: string[]) {
  return `The file has no "${scoreColumn}" column to plot: set the adapter's scoreColumn to one of its columns (${columns.filter(c => !COORDINATES.has(c)).join(', ')})`
}

export function readMissingScoreColumn(
  facts: Record<string, unknown> | undefined,
) {
  const said = facts?.[MISSING_SCORE_COLUMN_FACT]
  return typeof said === 'string' ? said : undefined
}
