import { CONNECTION_LABELS } from '@jbrowse/alignments-core'
import { THROUGH_HIDDEN_LABEL } from '@jbrowse/sv-core'

import type { ConnectionKind } from '@jbrowse/alignments-core'

const KIND_ORDER = Object.keys(CONNECTION_LABELS) as ConnectionKind[]

export interface StyledConnection {
  kind: ConnectionKind
  color: string
  label: string
  throughHidden?: boolean
}

// One row per color, since kinds that share a swatch read as one meaning,
// their labels joined; rows in CONNECTION_LABELS order of their first kind.
// The connections through regions not shown key one row of their own, last.
export function connectionKeyRows(styled: Iterable<StyledConnection>) {
  const rows = new Map<string, { kind: ConnectionKind; labels: string[] }>()
  let throughHiddenColor: string | undefined
  for (const { kind, color, label, throughHidden } of styled) {
    if (throughHidden) {
      throughHiddenColor ??= color
    } else {
      const row = rows.get(color)
      if (!row) {
        rows.set(color, { kind, labels: [label] })
      } else {
        if (!row.labels.includes(label)) {
          row.labels.push(label)
        }
        if (KIND_ORDER.indexOf(kind) < KIND_ORDER.indexOf(row.kind)) {
          row.kind = kind
        }
      }
    }
  }
  return [
    ...[...rows]
      .sort(
        ([, a], [, b]) =>
          KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
      )
      .map(([color, { labels }]) => ({
        key: color,
        color,
        label: labels.join(' / '),
      })),
    ...(throughHiddenColor === undefined
      ? []
      : [
          {
            key: THROUGH_HIDDEN_LABEL,
            color: throughHiddenColor,
            label: THROUGH_HIDDEN_LABEL,
          },
        ]),
  ]
}
