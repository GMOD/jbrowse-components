// Import-free so a type-only reader (markEncodingTypes) keeps its closure small;
// svAlt.ts derives these and re-exports them.

/**
 * One end of a junction: the base beside the join on the side this end keeps,
 * 0-based.
 */
export interface JunctionEnd {
  refName: string
  pos: number
  /** which way the sequence this end keeps runs from it: 1 right, -1 left, 0 unknown */
  keeps: number
}

/**
 * #api
 * A record a display shows that names a junction: its id and span, which a
 * click resolves the full record by, and its two ends as `junctionEnds` reads
 * them, refNames as the file spells them. One shape from the worker that reads
 * it to whatever draws the junction across views.
 */
export interface JunctionRecord {
  id: string
  refName: string
  start: number
  end: number
  name?: string
  /** the VCF ID of the record at the other end (`MATEID`) */
  mateId?: string
  own: JunctionEnd
  mate: JunctionEnd
}

/**
 * #api
 * The capability a display offers views that draw its junctions across
 * panels, such as the breakpoint split view: the junction-bearing records it
 * shows now, after its own filters, hidden sections and keys. A display
 * implementing it declares `satisfies JunctionSource` on its getter's host;
 * a reader declares it `Partial` on the displays it reads.
 */
export interface JunctionSource {
  readonly junctionRecords: readonly JunctionRecord[]
}
