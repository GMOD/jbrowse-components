import { assembleLocString } from '@jbrowse/core/util'
import { getMate } from '@jbrowse/synteny-core'

import type { Feature } from '@jbrowse/core/util'

interface RibbonEnd {
  assemblyName?: string
  refName: string
  start: number
  end: number
}

/**
 * What a ribbon is, in one line: the two loci it joins and which way round
 * they read. The hover tooltip and the path's `<title>`. `assemblyLabel`
 * names an end's genome, the assembly's display name where the track joins
 * two, or nothing where it reads one, so a locus never shows the raw
 * `{assemblyName}` of a locstring.
 */
export function ribbonLabel(
  feature: Feature,
  assemblyLabel: (assemblyName: string) => string | undefined = () => undefined,
) {
  const locus = ({ assemblyName, refName, start, end }: RibbonEnd) => {
    const loc = assembleLocString({ refName, start, end })
    const label =
      assemblyName === undefined ? undefined : assemblyLabel(assemblyName)
    return label ? `${label} ${loc}` : loc
  }
  const mate = getMate(feature)
  const here = locus({
    assemblyName: feature.get('assemblyName') as string | undefined,
    refName: feature.get('refName'),
    start: feature.get('start'),
    end: feature.get('end'),
  })
  const there = mate ? locus(mate) : undefined
  const arrow = feature.get('strand') === -1 ? '←' : '→'
  const name = feature.get('name')
  return [name, there ? `${here} ${arrow} ${there}` : here]
    .filter(f => !!f)
    .join('  ')
}
