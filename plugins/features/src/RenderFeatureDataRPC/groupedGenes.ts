import { isGeneRowType } from '@jbrowse/core/util'
import { featureBedColor } from '@jbrowse/core/util/colorBits'
import { doesIntersect2 } from '@jbrowse/core/util/range'
import { getSubfeatures } from '@jbrowse/core/util/transcriptGeometry'

import type { Feature } from '@jbrowse/core/util'

// A gene, or a row that is none and holds some, as a GFF3 `operon` does
function drawsAlone(row: Feature): boolean {
  return isGeneRowType(row.get('type')) || getSubfeatures(row).some(drawsAlone)
}

function groupsGenes(row: Feature) {
  return !isGeneRowType(row.get('type')) && drawsAlone(row)
}

/** A row that groups genes, over the children that are not genes. */
class GroupingRow implements Feature {
  private rest: Feature[]

  public constructor(private row: Feature) {
    this.rest = getSubfeatures(row).filter(child => !drawsAlone(child))
  }

  public get(name: 'refName'): string
  public get(name: 'name' | 'type' | 'id' | 'source'): string | undefined
  public get(name: 'start' | 'end'): number
  public get(name: 'phase'): 0 | 1 | 2 | undefined
  public get(name: 'strand'): -1 | 0 | 1 | undefined
  public get(name: 'score'): number | undefined
  public get(name: 'subfeatures'): Feature[] | undefined
  public get(name: string): unknown
  public get(name: string): unknown {
    return name === 'subfeatures' ? this.rest : this.row.get(name)
  }

  public id() {
    return this.row.id()
  }

  public parent() {
    return this.row.parent?.()
  }

  public bedColor(itemRgbOn: boolean) {
    return featureBedColor(this.row, itemRgbOn)
  }

  public toJSON() {
    return {
      ...this.row.toJSON(),
      subfeatures: this.rest.map(child => child.toJSON()),
    }
  }
}

export function isGroupingRow(feature: Feature) {
  return feature instanceof GroupingRow
}

function drawnFrom(row: Feature): Feature[] {
  return groupsGenes(row)
    ? [
        new GroupingRow(row),
        ...getSubfeatures(row).filter(drawsAlone).flatMap(drawnFrom),
      ]
    : [row]
}

/**
 * The features the rows of a file draw as. A gene draws as itself wherever the
 * file nests it, so a row that groups genes is one feature and each gene it
 * holds another, left out where it misses `region` as a fetch leaves out a row.
 */
export function drawnFeatures(
  rows: Feature[],
  region: { start: number; end: number },
) {
  return rows.flatMap(row =>
    groupsGenes(row)
      ? drawnFrom(row).filter(f =>
          doesIntersect2(
            f.get('start'),
            f.get('end'),
            region.start,
            region.end,
          ),
        )
      : [row],
  )
}
