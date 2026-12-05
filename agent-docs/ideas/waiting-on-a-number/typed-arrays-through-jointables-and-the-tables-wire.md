---
name: typed-arrays-through-jointables-and-the-tables-wire
description: The tables engine's numeric columns could stay typed arrays through joinTables and the wire to R and Python instead of becoming plain arrays; waits on a bench on ada, since the profile share that motivated it was never reproduced.
---

# Typed arrays through joinTables and the tables wire

`joinTables` (`packages/core/src/data_adapters/tables.ts`) concatenates each
table's columns as plain arrays, and the wire's `numbers()`
(`packages/tables/src/wire.ts`) writes them out again. Keeping a numeric
column a typed array from the worker's buffers to the wire would skip both
copies.

An earlier agent reported a 12% profile share for this path in a ggjbrowse
read and a `score` column that is integer in one table and double in
another. Neither was reproduced. Bench a deep BAM and a large VCF read
through `createTablesEngine` on ada first; a column whose type differs
between joined tables needs a rule (widen to `Float64Array`) before it can
stay typed.
