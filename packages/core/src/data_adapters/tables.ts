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

function rowsKept(
  count: number,
  keepRow: ((row: number) => boolean) | undefined,
) {
  const rows = new Array<boolean>(count).fill(true)
  if (keepRow) {
    for (let row = 0; row < count; row++) {
      rows[row] = keepRow(row)
    }
  }
  return rows
}

function numberKept(rows: readonly boolean[]) {
  const numbers = new Array<number>(rows.length)
  const sources: number[] = []
  for (let row = 0; row < rows.length; row++) {
    numbers[row] = rows[row] ? sources.length : -1
    if (rows[row]) {
      sources.push(row)
    }
  }
  return { numbers, sources }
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
    const named = Object.entries(tables)
    const keeps = new Map(
      named.map(
        ([name, table]) =>
          [name, rowsKept(rowCount(table), keep?.[name])] as const,
      ),
    )
    let dropped = keep !== undefined
    while (dropped) {
      dropped = false
      for (const [name, table] of named) {
        const rows = keeps.get(name)!
        for (const [column, values] of Object.entries(table)) {
          const target = indexes[column]
          const targetRows =
            target === undefined ? undefined : keeps.get(target)
          if (targetRows) {
            for (let row = 0; row < rows.length; row++) {
              const value = values[row]
              if (
                rows[row] &&
                typeof value === 'number' &&
                value >= 0 &&
                targetRows[value] === false
              ) {
                rows[row] = false
                dropped = true
              }
            }
          }
        }
      }
    }
    const kept = new Map(
      [...keeps].map(([name, rows]) => [name, numberKept(rows)] as const),
    )
    for (const [name, table] of named) {
      const out = (joined[name] ??= {})
      const { sources } = kept.get(name)!
      for (const [column, values] of Object.entries(table)) {
        const into = (out[column] ??= [])
        const target = indexes[column]
        if (target === undefined) {
          for (const row of sources) {
            into.push(values[row])
          }
        } else {
          const numbers = kept.get(target)?.numbers
          const offset = offsets.get(target) ?? 0
          for (const row of sources) {
            const value = values[row]
            into.push(
              typeof value !== 'number' || value < 0
                ? value
                : (numbers?.[value] ?? value) + offset,
            )
          }
        }
      }
      for (const [column, value] of Object.entries(columns)) {
        const into = (out[column] ??= [])
        for (const _ of sources) {
          into.push(value)
        }
      }
    }
    for (const [name, { sources }] of kept) {
      offsets.set(name, (offsets.get(name) ?? 0) + sources.length)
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
