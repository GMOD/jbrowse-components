/**
 * The MAF display's rows as one seam: the species the worker reports, the
 * `TreeSidebarMixin` hooks that arrange them, the copy rows a block aligning a
 * species twice adds, and which rows draw where. The model composes these in
 * order, each block reading the ones before it.
 */
import { copyParent } from '@gmod/taffy'
import { getSession, viewAssemblyNameFor } from '@jbrowse/core/util'
import { deepEqual } from '@jbrowse/core/util/deepEqual'
import { testsSomething } from '@jbrowse/core/util/fieldPredicate'
import { isSameAssemblyName } from '@jbrowse/core/util/tracks'
import { sameAsLast } from '@jbrowse/display-kit/stableIdentityComputed'
import { narrows } from '@jbrowse/tree-sidebar/narrowRows'

import { placeCopyRows } from '../util/sampleCopies.ts'
import { visibleRowTest } from '../util/visibleRowTest.ts'
import { unionSources } from './fetchMafData.ts'

import type { MafRow } from '../types.ts'
import type { MafRowNarrowing } from '../util/visibleRowTest.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type {
  RowAlias,
  RowParent,
  SvgSidebarProps,
} from '@jbrowse/tree-sidebar'
import type { RowNarrowing } from '@jbrowse/tree-sidebar/narrowRows'

/**
 * A listed sample set plus the copy rows earlier regions found: a region
 * without the copy must not drop it.
 */
function withKnownCopies(
  known: readonly MafRow[],
  incoming: readonly MafRow[],
): MafRow[] {
  const names = new Set(incoming.map(s => s.name))
  const kept = known.filter(s => {
    const parent = copyParent(s.name)
    return parent !== undefined && names.has(parent) && !names.has(s.name)
  })
  return [...incoming, ...kept]
}

/** What {@link mafRowActions} writes: the worker's rows, tree and warnings. */
export interface MafReportedRowsHost {
  reportedRows: MafRow[]
  treeNewickVolatile: string | undefined
  speciesListed: boolean
  sampleWarnings: string[]
}

/** What {@link mafRowActions} reads beside what it writes. */
export interface MafRowActionsHost extends MafReportedRowsHost {
  adapterConfig: Record<string, unknown>
  reportedRowsAdapter: Record<string, unknown> | undefined
}

/** How the worker's row set lands on the display. */
export function mafRowActions(self: MafRowActionsHost) {
  return {
    /**
     * #action
     * Receive the worker's `samples` and serialized Newick tree.
     *
     * `samplesCanonical` marks the set authoritative (config- or
     * tree-derived), so it replaces the rows. A discovery set names only
     * the genomes its region's blocks hold, so it unions into the known
     * rows (`unionSources`), which are the ones this adapter config read:
     * an edited adapter's first set starts over.
     *
     * The deepEqual guard covers the sample set only; a tree can change
     * while the set does not.
     */
    setSamples({
      samples,
      treeNewick,
      samplesCanonical,
      sampleWarnings = [],
    }: {
      samples: MafRow[]
      treeNewick: string | undefined
      samplesCanonical: boolean
      sampleWarnings?: string[]
    }) {
      const { adapterConfig } = self
      const known = deepEqual(adapterConfig, self.reportedRowsAdapter)
        ? self.reportedRows
        : []
      self.reportedRowsAdapter = adapterConfig
      const next = placeCopyRows(
        samplesCanonical
          ? withKnownCopies(known, samples)
          : unionSources([known, samples]),
      )
      if (!deepEqual(next, self.reportedRows)) {
        self.reportedRows = next
      }
      if (treeNewick !== self.treeNewickVolatile) {
        self.treeNewickVolatile = treeNewick
      }
      self.speciesListed = samplesCanonical
      if (!deepEqual(sampleWarnings, self.sampleWarnings)) {
        self.sampleWarnings = sampleWarnings
      }
    },
  }
}

/** What {@link mafRowViews} reads: the worker's rows and the reference it named. */
export interface MafRowHost extends IStateTreeNode, MafReportedRowsHost {
  refSampleIdVolatile: string | undefined
}

/**
 * The reference row, and the `TreeSidebarMixin` hooks the worker's rows
 * answer.
 */
export function mafRowViews(self: MafRowHost) {
  return {
    /**
     * #getter
     * The genome the alignment's coordinates are on, as the view spells it.
     */
    get referenceAssemblyName(): string | undefined {
      return viewAssemblyNameFor(self)
    },
    /**
     * #getter
     * The reference sample row as the worker resolved it (`MafRegionSink`),
     * and until a detail region loads, the row naming the track's assembly
     * or one of its aliases: the HPRC summary tier names hg38's row
     * `GRCh38`.
     *
     * Every consumer reads this getter, so the codon conservation band and
     * the per-base band exclude the same row.
     */
    get referenceSampleId(): string | undefined {
      const { assemblyManager } = getSession(self)
      const assemblyName = this.referenceAssemblyName
      return (
        self.refSampleIdVolatile ??
        self.reportedRows.find(s =>
          isSameAssemblyName(s.name, assemblyName, assemblyManager),
        )?.name
      )
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the worker's species, in the order it
     * reported them. Empty until the first fetch populates the set;
     * `rowsReported` is the readiness question.
     */
    get discoveredRows(): MafRow[] {
      return self.reportedRows
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the adapter's guide tree.
     */
    get guideTreeNewick(): string | undefined {
      return self.treeNewickVolatile
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: never, since the cells paint by base and a
     * row's color shows only on its label bar.
     */
    get rowColorPaintsMarks(): boolean {
      return false
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the fields naming the genome a species
     * opens in, which describe the config rather than the species.
     */
    get internalRowFields(): readonly string[] {
      return ['assemblyName', 'assemblyConfigLocation']
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: whether the track's config lists its
     * species, so a `rows.kept` name none has is named; a copy row
     * (`mm10~2`) exists at some loci only, and `unmatchedKeptNames`
     * leaves it out.
     */
    get rowsListedUpFront(): boolean {
      return self.speciesListed
    },
    /**
     * #method
     * `TreeSidebarMixin`'s hook: a copy row (`mm10~2`) exists only where
     * a block aligns that species twice.
     */
    rowFoundAtSomeLoci(name: string): boolean {
      return copyParent(name) !== undefined
    },
    /**
     * #method
     * `TreeSidebarMixin`'s hook: a copy row refines its sample, so a
     * label written against the sample reaches its copies as
     * `Mouse copy 2`, as the copy's own label reads.
     */
    rowParent(row: MafRow): RowParent | undefined {
      const parent = copyParent(row.name)
      return parent === undefined
        ? undefined
        : {
            name: parent,
            labelSuffix: ` copy ${row.name.slice(parent.length + 1)}`,
          }
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s, read off the copy row's name rather than the
     * rows: a copy row exists at some loci only, so a name a `rows.kept`
     * or `rows.sort` entry gives one answers to its sample where no block
     * here aligns that copy. An order, label, color or focus written
     * against the sample reaches its copies. Undefined while no row is a
     * copy.
     */
    get rowAlias(): RowAlias | undefined {
      const names = self.reportedRows.map(s => s.name)
      if (!names.some(name => copyParent(name) !== undefined)) {
        return undefined
      }
      const known = new Set(names)
      return name => copyParent(name) ?? (known.has(name) ? name : undefined)
    },
  }
}

/** What {@link mafDrawnRowViews} reads: the arranged rows and the reference row. */
export interface MafDrawnRowHost {
  reportedRows: MafRow[]
  shownRows: MafRow[]
  rowFocus: readonly string[] | undefined
  rowHidden: readonly string[]
  rowFilter: readonly FieldPredicate[]
  rowNarrowing: RowNarrowing
  rowSidebarProps: SvgSidebarProps
  showReferenceRow: boolean
  referenceSampleId: string | undefined
  referenceAssemblyName: string | undefined
}

/** The rows drawn, in order, and the row each species sits on. */
export function mafDrawnRowViews(self: MafDrawnRowHost) {
  const keepRowIndex = sameAsLast<Map<string, number>>()
  return {
    /**
     * #method
     * `TreeSidebarMixin`'s hook: `rows` narrowed by the worker's own rule,
     * `visibleRowTest`, so the rows drawn are the rows shipped.
     */
    narrowRows<T extends { name: string }>(
      rows: T[],
      narrowing: RowNarrowing = self.rowNarrowing,
    ): T[] {
      const isVisible = visibleRowTest(self.reportedRows, narrowing)
      return narrows(narrowing) ? rows.filter(row => isVisible(row.name)) : rows
    },
    /**
     * #method
     * `TreeSidebarMixin`'s hook: every row but the reference's while
     * `showReferenceRow` is off.
     */
    drawsRow(row: { name: string }): boolean {
      return self.showReferenceRow || row.name !== self.referenceSampleId
    },
    /**
     * #getter
     * The display rows: `shownRows`, less the reference row when
     * `showReferenceRow` is off. An empty array means no fetch yet or a
     * narrowing that leaves no row; `rowsReported` tells them apart.
     */
    get drawnRows(): MafRow[] {
      const rows = self.shownRows
      return self.showReferenceRow
        ? rows
        : rows.filter(row => this.drawsRow(row))
    },

    /**
     * #getter
     * `TreeSidebarMixin`'s hook: two or more display rows, so a hidden
     * reference row does not count.
     */
    get clusterInputsReady(): boolean {
      return this.drawnRows.length > 1
    },

    /**
     * #getter
     * Whether the species list has arrived from the adapter. `rowsVisible`
     * and the render callback's first-paint gate read this, since an empty
     * `drawnRows` is ambiguous.
     */
    get rowsReported(): boolean {
      return self.reportedRows.length > 0
    },

    /**
     * #getter
     * `rows.kept`, `rows.hidden` and `rows.filter` as written, for the
     * worker to resolve: read off config alone, since the species they leave
     * is known only once a fetch lands. The names are sorted, which keeps a
     * re-cluster's new leaf order out of the fetch key
     * (reference/FETCH_KEYS.md, "Row order is not a fetch input"), and a
     * predicate testing nothing stays out of it too.
     */
    get rowNarrowingKey(): MafRowNarrowing | undefined {
      const { rowFocus = [], rowHidden, rowFilter } = self
      const narrowing = {
        kept: [...rowFocus].sort(),
        hidden: [...rowHidden].sort(),
        filter: rowFilter.filter(testsSomething),
      }
      return narrows(narrowing) ? narrowing : undefined
    },
    /**
     * #getter
     * Maps a `src` (species) to its display row index. The single source for
     * the `src`→row projection used by the summary-bar and CDS-frame overlays
     * and the frame hover lookup, so they can't disagree on row placement.
     * The same object while the row order is, since every region's
     * placement and encode keys on it: a relabel or recolor moves no row.
     */
    get rowIndexBySrc(): Map<string, number> {
      return keepRowIndex(
        new Map(this.drawnRows.map((s, i): [string, number] => [s.name, i])),
      )
    },
    /**
     * #getter
     * The anchor species whose `mafFrames` reading frame translates every
     * row (UCSC `codonDefault`). Tied to the reference assembly's
     * `referenceSampleId`, not the top row, since codons compare against
     * the reference sequence (`block.refSeqBytes`). The track's assembly where
     * the sample list leaves the reference out; another species' frame is not
     * the reference's.
     */
    get defaultCodonSpecies(): string | undefined {
      const refSrc = self.referenceSampleId
      const rows = self.reportedRows
      return rows.length === 0 || rows.some(s => s.name === refSrc)
        ? refSrc
        : self.referenceAssemblyName
    },
    /**
     * #getter
     * The reference's display row for the band's codon mode, matching the
     * per-base band's worker-side `refSampleId`; -1 where the reference is
     * no drawn row.
     */
    get referenceRowIndex(): number {
      const refSrc = self.referenceSampleId
      return refSrc === undefined ? -1 : (this.rowIndexBySrc.get(refSrc) ?? -1)
    },
    /**
     * #getter
     */
    get svgSidebar(): SvgSidebarProps {
      return self.rowSidebarProps
    },
  }
}
