import { getSubfeatures, isCDS } from '@jbrowse/core/util/transcriptGeometry'

import { reservesBelowLabelRow } from '../labelUtils.ts'
import { isCleavageProduct } from '../util.ts'
import { boxLayout, holdsCDSRows } from './glyphUtils.ts'

import type { FeatureLayout, LayoutArgs } from '../types.ts'
import type { Feature } from '@jbrowse/core/util'

function getMatureProteinChildren(feature: Feature): Feature[] {
  return getSubfeatures(feature).filter(isCleavageProduct)
}

// A CDS carrying its cleavage products, or a feature whose children are only
// CDS rows and cleavage products: the gene a GenBank conversion hangs both
// under when nothing ties a mat_peptide to its CDS.
export function isPolyprotein(feature: Feature) {
  const subfeatures = getSubfeatures(feature)
  return (
    subfeatures.some(isCleavageProduct) &&
    (isCDS(feature) ||
      (subfeatures.some(isCDS) &&
        subfeatures.every(sub => isCDS(sub) || isCleavageProduct(sub))))
  )
}

// Whether a gene holds its proteins with no transcript between, each a CDS over
// its own rows, as an adapter gives one whose CDS rows name several.
export function stacksProteins(gene: Feature) {
  return getSubfeatures(gene).some(
    sub => holdsCDSRows(sub) && !isPolyprotein(sub),
  )
}

// Each polyprotein is its own reading frame and translates independently, so
// the walk collects one at whatever depth it sits.
export function collectPolyproteins(feature: Feature): Feature[] {
  const out: Feature[] = []
  const walk = (f: Feature) => {
    for (const sub of getSubfeatures(f)) {
      if (isPolyprotein(sub)) {
        out.push(sub)
      } else {
        walk(sub)
      }
    }
  }
  walk(feature)
  return out
}

// One row per product. A product written over several lines under one ID, such
// as nsp12 straddling the ORF1ab frameshift, is one product: its lines share a
// row, and the row's layout carries them as children.
function productRows(feature: Feature) {
  const rows: Feature[][] = []
  const byId = new Map<string, Feature[]>()
  const children = getMatureProteinChildren(feature).toSorted(
    (a, b) => a.get('start') - b.get('start') || b.get('end') - a.get('end'),
  )
  for (const child of children) {
    const id = child.get('id')
    const row = typeof id === 'string' ? byId.get(id) : undefined
    if (row) {
      row.push(child)
    } else {
      const fresh = [child]
      rows.push(fresh)
      if (typeof id === 'string') {
        byId.set(id, fresh)
      }
    }
  }
  return rows
}

export function layoutMatureProteinRegion(args: LayoutArgs): FeatureLayout {
  const { feature, config, jexl } = args
  // Every cleavage-product row is a uniform slice of the CDS's own height.
  const rowHeight = config.featureHeight
  const padding = 1
  const boxHeight = rowHeight - padding * 2

  let labelRows = 0
  const children = productRows(feature).map((lines, i) => {
    const row = boxLayout(lines[0]!, boxHeight)
    if (lines.length > 1) {
      row.children = lines.map(line => boxLayout(line, boxHeight))
    }
    row.y = i * rowHeight + padding
    row.labelRowsAbove = labelRows
    row.ownsLabelRow = reservesBelowLabelRow({
      feature: row.feature,
      config,
      glyphType: 'Box',
      jexl,
    })
    if (row.ownsLabelRow) {
      labelRows++
    }
    return row
  })

  // findGlyph routes here only when there are children, but the glyph is
  // callable directly and a zero-height CDS would vanish rather than degrade to
  // a plain box.
  return {
    feature,
    glyphType: 'MatureProteinRegion',
    y: 0,
    height: rowHeight * Math.max(1, children.length),
    children,
    labelRows,
  }
}
