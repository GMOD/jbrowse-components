/**
 * Each value of an attribute that can hold several: a list, as a GFF3 comma
 * list or a GTF's repeated key arrives, or the one comma-joined string UCSC's
 * GENCODE bigBeds put in their `tag` column.
 */
export function tagValues(value: unknown): string[] {
  return value === undefined || value === null
    ? []
    : [value].flat().flatMap(v => String(v).split(','))
}
