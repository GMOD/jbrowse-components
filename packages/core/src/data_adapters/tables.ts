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

export function lociOf(regions: readonly TablesRegion[]) {
  return regions.map(r => `${r.refName}:${r.start}-${r.end}`).join(', ')
}

/**
 * The refusal of a read whose `regions` need `bytes` of `what`, past
 * `byteLimit`. ggjbrowse parses this wording (`TOO_LARGE` in its
 * `R/engine.R`), so it changes only with that.
 */
export function overByteLimitError(
  regions: readonly TablesRegion[],
  bytes: number,
  byteLimit: number,
  what: string,
) {
  const several = regions.length > 1
  return new Error(
    `${lociOf(regions)} ${several ? 'need' : 'needs'} ${bytes} bytes of ${what}${several ? ' in total' : ''}, over the ${byteLimit}-byte limit; read a smaller region or raise byteLimit`,
  )
}

/**
 * The refusal of a read whose `table` would hold `rows` rows, past `rowLimit`.
 */
export function overRowLimitError(
  table: string,
  rows: number,
  rowLimit: number,
) {
  return new Error(
    `the file gives ${rows} rows of ${table}, over the ${rowLimit}-row limit for a read with no region; pass a region`,
  )
}

/** The refusal of a read whose records fill more heap than `heapLimit`. */
export function overHeapLimitError(
  regions: readonly { refName: string; start: number; end: number }[],
  heapLimit: number,
) {
  return new Error(
    `the records of ${lociOf(regions)} pass the ${heapLimit}-byte heap limit; read a smaller region`,
  )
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
