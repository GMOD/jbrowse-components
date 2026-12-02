/**
 * What every `@jbrowse/tables` region read shares: the region a host names,
 * the default byte limit, the refusal naming a read over it, and how its
 * parts' tables join and number their keys.
 */

export interface TablesRegion {
  refName: string
  start: number
  end: number
  /**
   * The contig's name in the reference, where the file spells it another
   * way (`1` in the BAM, `chr1` in the FASTA), as the browser's renamed
   * regions carry it.
   */
  originalRefName?: string
}

/**
 * The compressed bytes a read fetches before it is refused, since a host
 * holds the whole table in memory.
 */
export const DEFAULT_BYTE_LIMIT = 200_000_000

export function lociOf(regions: readonly Locus[]) {
  return regions.map(r => `${r.refName}:${r.start}-${r.end}`).join(', ')
}

interface Locus {
  refName: string
  start: number
  end: number
}

/**
 * Why a read was refused, past which of its limits, with what it measured:
 * `amount` against `limit`, in bytes, bp or rows as `code` says. A host reads
 * this rather than the message, whose wording may change.
 */
export type TablesRefusal =
  | ({ code: 'byteLimit' } & Measured)
  | ({ code: 'spanLimit' } & Measured)
  | { code: 'rowLimit'; table: string; amount: number; limit: number }
  | { code: 'heapLimit'; regions: Locus[]; limit: number }
  | { code: 'pileupRows'; regions: Locus[]; limit: number }

interface Measured {
  regions: Locus[]
  amount: number
  limit: number
  what: string
}

function refusalMessage(refusal: TablesRefusal) {
  if (refusal.code === 'rowLimit') {
    return `the file gives ${refusal.amount} rows of ${refusal.table}, over the ${refusal.limit}-row limit for a read with no region; pass a region`
  }
  const loci = lociOf(refusal.regions)
  const several = refusal.regions.length > 1
  if (refusal.code === 'heapLimit') {
    return `the records of ${loci} pass the ${refusal.limit}-byte heap limit; read a smaller region`
  }
  if (refusal.code === 'pileupRows') {
    return `${loci} stacks reads more than ${refusal.limit} rows deep, the pileup’s row limit; read a smaller region`
  }
  const span = refusal.code === 'spanLimit'
  const verb = span ? (several ? 'span' : 'spans') : several ? 'need' : 'needs'
  const unit = span ? 'bp' : 'bytes'
  return `${loci} ${verb} ${refusal.amount} ${unit} of ${refusal.what}${several ? ' in total' : ''}, over the ${refusal.limit}-${span ? 'bp' : 'byte'} limit; read a smaller region or raise ${refusal.code}`
}

/** A read refused past one of its limits, `refusal` saying which and why. */
export class TablesLimitError extends Error {
  refusal: TablesRefusal
  constructor(refusal: TablesRefusal) {
    super(refusalMessage(refusal))
    this.refusal = refusal
  }
}

/** The loci as the refusals name them, 0-based. */
function loci(regions: readonly Locus[]) {
  return regions.map(({ refName, start, end }) => ({ refName, start, end }))
}

/** The refusal of a read whose `regions` need `bytes` of `what`. */
export function overByteLimitError(
  regions: readonly Locus[],
  bytes: number,
  byteLimit: number,
  what: string,
) {
  return new TablesLimitError({
    code: 'byteLimit',
    regions: loci(regions),
    amount: bytes,
    limit: byteLimit,
    what,
  })
}

/** The refusal of a read whose `table` would hold `rows` rows. */
export function overRowLimitError(
  table: string,
  rows: number,
  rowLimit: number,
) {
  return new TablesLimitError({
    code: 'rowLimit',
    table,
    amount: rows,
    limit: rowLimit,
  })
}

/** The refusal of a read whose records fill more heap than `heapLimit`. */
export function overHeapLimitError(
  regions: readonly Locus[],
  heapLimit: number,
) {
  return new TablesLimitError({
    code: 'heapLimit',
    regions: loci(regions),
    limit: heapLimit,
  })
}

/** The refusal of a read whose alignments span more than `spanLimit` bp. */
export function overSpanLimitError(
  regions: readonly Locus[],
  span: number,
  spanLimit: number,
) {
  return new TablesLimitError({
    code: 'spanLimit',
    regions: loci(regions),
    amount: span,
    limit: spanLimit,
    what: 'alignments',
  })
}

/** The refusal of a pileup whose reads stack past its `rows` rows. */
export function pileupRowsError(regions: readonly Locus[], rows: number) {
  return new TablesLimitError({
    code: 'pileupRows',
    regions: loci(regions),
    limit: rows,
  })
}

type Columns = Record<string, ArrayLike<unknown>>

type Joined<
  T extends Record<string, Columns>,
  C extends Record<string, unknown>,
> = {
  [K in keyof T]: {
    [P in keyof T[K]]: T[K][P] extends ArrayLike<infer V> ? V[] : never
  } & { [P in keyof C]: C[P][] }
}

function rowCount(table: Columns) {
  return Object.values(table)[0]?.length ?? 0
}

/**
 * The parts' tables as one set, each row taking its part's `columns` (its
 * `section`, its `region`), and each column `indexes` names (`read`, naming
 * a row of `reads`) offset to index the joined table it names; a negative
 * index, naming no row, stays as it is. A part's `keep` leaves out the rows
 * of a table it rejects, with every row, in any table, whose index names a
 * row left out. Appends a value at a time: spreading a column into `push`
 * overflows the call stack past ~125k rows.
 */
export function joinTables<
  T extends Record<string, Columns>,
  C extends Record<string, unknown>,
>(
  parts: readonly {
    columns: C
    tables: T
    keep?: Readonly<Record<string, (row: number) => boolean>>
  }[],
  indexes: Readonly<Record<string, string>> = {},
) {
  const joined: Record<string, Record<string, unknown[]>> = {}
  const offsets = new Map<string, number>()
  for (const { columns, tables, keep } of parts) {
    const keeps = new Map(
      Object.entries(tables).map(([name, table]) => {
        const keepRow = keep?.[name]
        return [
          name,
          Array.from(
            { length: rowCount(table) },
            (_, row) => !keepRow || keepRow(row),
          ),
        ] as const
      }),
    )
    const namesKeptRow = (column: string, value: unknown) => {
      const target = indexes[column]
      return (
        target === undefined ||
        typeof value !== 'number' ||
        value < 0 ||
        (keeps.get(target)?.[value] ?? true)
      )
    }
    let dropped = true
    while (dropped) {
      dropped = false
      for (const [name, table] of Object.entries(tables)) {
        const rows = keeps.get(name)!
        const indexColumns = Object.entries(table).filter(
          ([column]) => indexes[column] !== undefined,
        )
        for (let row = 0; row < rows.length; row++) {
          if (
            rows[row] &&
            !indexColumns.every(([column, values]) =>
              namesKeptRow(column, values[row]),
            )
          ) {
            rows[row] = false
            dropped = true
          }
        }
      }
    }
    const kept = new Map(
      [...keeps].map(([name, rows]) => {
        let n = 0
        return [name, rows.map(k => (k ? n++ : -1))] as const
      }),
    )
    const indexOf = (column: string, value: unknown) => {
      const target = indexes[column]
      return target === undefined || typeof value !== 'number' || value < 0
        ? value
        : (kept.get(target)?.[value] ?? value) + (offsets.get(target) ?? 0)
    }
    for (const [name, table] of Object.entries(tables)) {
      const out = (joined[name] ??= {})
      const entries = Object.entries(table)
      const keptRows = keeps.get(name)!.flatMap((k, row) => (k ? [row] : []))
      for (const [column, values] of entries) {
        const into = (out[column] ??= [])
        for (const row of keptRows) {
          into.push(indexOf(column, values[row]))
        }
      }
      for (const [column, value] of Object.entries(columns)) {
        const into = (out[column] ??= [])
        for (const _ of keptRows) {
          into.push(value)
        }
      }
    }
    for (const [name, rows] of kept) {
      offsets.set(
        name,
        (offsets.get(name) ?? 0) + rows.filter(k => k >= 0).length,
      )
    }
  }
  return joined as Joined<T, C>
}

/**
 * A numbering of keys from 0 in the order they first appear: each call gives
 * its key's number, a key not seen before taking the next.
 */
export function numberByFirstAppearance<K>() {
  const numbers = new Map<K, number>()
  return (key: K) => {
    const known = numbers.get(key)
    const number = known ?? numbers.size
    numbers.set(key, number)
    return number
  }
}
