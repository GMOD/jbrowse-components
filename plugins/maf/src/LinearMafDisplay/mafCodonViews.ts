/**
 * The codon layer's and the codon band's data: each region's codons, and the
 * genetic code that reads them.
 */
import { getSession } from '@jbrowse/core/util'
import { getGeneticCode } from '@jbrowse/core/util/geneticCodes'
import { isSameAssemblyName } from '@jbrowse/core/util/tracks'
import { createEncodeMemo } from '@jbrowse/render-core/encodeMemo'

import { locateRegionCodons } from './codons.ts'
import { keepEntries } from './keepEntries.ts'

import type { MafRegionData } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type { MafFrameRecord } from '../types.ts'
import type { CodonSource, LocatedCodon } from './codons.ts'
import type { Region } from '@jbrowse/core/util'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/** What {@link regionGeneticCode} reads: the contig each region is on. */
export interface MafGeneticCodeHost extends IStateTreeNode {
  loadedRegions: { get(displayedRegionIndex: number): Region | undefined }
}

/**
 * The genetic code a region's codons are read with, for every species: its
 * reference contig's (`geneticCodes` on the assembly).
 */
export function regionGeneticCode(
  self: MafGeneticCodeHost,
  displayedRegionIndex: number,
) {
  const region = self.loadedRegions.get(displayedRegionIndex)
  return getGeneticCode(
    region &&
      getSession(self)
        .assemblyManager.get(region.assemblyName)
        ?.getGeneticCodeId(region.refName),
  )
}

/** What {@link mafCodonViews} reads: whether a layer draws codons, the alignment and the frames. */
export interface MafCodonHost extends MafGeneticCodeHost {
  codonCellsActive: boolean
  codonConservationActive: boolean
  defaultCodonSpecies: string | undefined
  detailOnScreen: ReadonlyMap<number, MafRegionData>
  framesDataMap: ReadonlyMap<number, MafFrameRecord[]>
}

export function mafCodonViews(self: MafCodonHost) {
  const keepSources = keepEntries<number, CodonSource>()
  const located = createEncodeMemo(
    () => {
      const species = self.defaultCodonSpecies
      const { assemblyManager } = getSession(self)
      const sources: [number, CodonSource][] = []
      if (species && (self.codonCellsActive || self.codonConservationActive)) {
        for (const [i, detail] of self.detailOnScreen) {
          const frames = self.framesDataMap.get(i)
          // the frames file may spell the species by an alias
          const anchor = frames?.find(f =>
            isSameAssemblyName(f.src, species, assemblyManager),
          )?.src
          if (frames && anchor) {
            const { codonTable } = regionGeneticCode(self, i)
            sources.push([i, { detail, frames, anchor, codonTable }])
          }
        }
      }
      return keepSources(sources)
    },
    undefined,
    locateRegionCodons,
  )
  return {
    /**
     * #getter
     * Each region's codons with every row's call, which the cells, the
     * letters, the hover and the conservation band read. Empty while nothing
     * draws them.
     */
    get codonsByRegion(): ReadonlyMap<number, readonly LocatedCodon[]> {
      return located()
    },
  }
}
