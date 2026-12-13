import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { PairwiseAdapterBase } from '../PairwiseAdapterBase.ts'
import { PifFile } from '../PifFile.ts'
import { genomeMode } from '../genomeMode.ts'
import {
  indexPifSeqids,
  pifMultiGenomeHeader,
  pifMultiGenomeRefNames,
  readPifMultiGenomeFeatures,
} from '../pifMultiGenome.ts'
import { makeIndexedSyntenyFeature, resolveCoarseTier } from '../util.ts'

import type { PIFAdapterConfig } from './configSchema.ts'
import type { LodTier } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

// PIF indexes each line by perspective: a 'q' prefix means indexed by query
// coordinates (drawn when viewing the query), 't' means indexed by target
// coordinates. Uppercase T/Q are the optional coarse tier, whose CIGAR is
// folded to its large indels (see resolveCoarseTier). pickPifPrefix chooses the
// perspective letter for the fine tier and upper-cases it when the coarse tier
// should be served.
export function pickPifPrefix({
  flip,
  hasCoarseTier,
  lodTier,
}: {
  flip: boolean
  hasCoarseTier: boolean
  lodTier?: LodTier
}) {
  const fineLetter = flip ? 'q' : 't'
  return resolveCoarseTier({ hasCoarseTier, lodTier })
    ? fineLetter.toUpperCase()
    : fineLetter
}

/**
 * A tabix-indexed PAF. The seqid list decides, once, whether it reads by
 * column (a two-genome file, `assemblyNames` the [query, target] pair) or by
 * PanSN name (any number of genomes, see `genomeMode` and
 * `pifMultiGenome.ts`).
 */
export default class PIFAdapter extends PairwiseAdapterBase<PIFAdapterConfig> {
  private pif = new PifFile(this.config, this.pluginManager)

  freeResources() {
    this.pif.clearChunkCache()
  }

  // The PanSN seqid index when the file reads by name, undefined when it
  // reads by column
  private nameIndex = cachedSetup({
    setup: async (opts: ComparativeOptions) => {
      const names = await this.pif.refSeqNames(opts)
      return genomeMode(
        this.config,
        names.map(n => n.slice(1)),
      ) === 'name'
        ? indexPifSeqids(names)
        : undefined
    },
  })

  async getHeader(opts?: ComparativeOptions) {
    return (await this.nameIndex(opts))
      ? pifMultiGenomeHeader(this.config, this.pif, opts)
      : this.pif.info(opts)
  }

  async getRefNames(opts: ComparativeOptions = {}) {
    const { assemblyName } = opts
    if (assemblyName === undefined || this.facesNothing(assemblyName)) {
      return []
    } else {
      const seqIndex = await this.nameIndex(opts)
      return seqIndex
        ? pifMultiGenomeRefNames(this.config, seqIndex, assemblyName)
        : this.columnRefNames(assemblyName, opts)
    }
  }

  private async columnRefNames(assemblyName: string, opts: ComparativeOptions) {
    // Only the fine tier here, so a file that also carries the coarse T/Q tier
    // does not report every chrom twice.
    const letters = this.facingSides(assemblyName).map(side =>
      side === 0 ? 'q' : 't',
    )
    const names = await this.pif.refSeqNames(opts)
    return [
      ...new Set(
        names
          .filter(n => letters.some(letter => n.startsWith(letter)))
          .map(n => n.slice(1)),
      ),
    ]
  }

  // By name a side holds several genomes' contigs, so there are no per-side
  // lengths to state, and the tables fall back to `getRefNames`.
  async getContigLengths(side: 0 | 1, opts: ComparativeOptions = {}) {
    if (await this.nameIndex(opts)) {
      return undefined
    } else {
      const letter = side === 0 ? 'q' : 't'
      const seqids = (await this.pif.refSeqNames(opts)).filter(n =>
        n.startsWith(letter),
      )
      const rows = await Promise.all(
        seqids.map(seqid => this.pif.firstLine(seqid, opts)),
      )
      return new Map(
        seqids.map((seqid, i) => [
          seqid.slice(1),
          rows[i]?.indexedLength ?? Number.NaN,
        ]),
      )
    }
  }

  getFeatures(query: Region, opts: ComparativeOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const seqIndex = await this.nameIndex(opts)
      const emit = (feature: Feature) => {
        observer.next(feature)
      }
      await (seqIndex
        ? readPifMultiGenomeFeatures({
            conf: this.config,
            pif: this.pif,
            seqIndex,
            query,
            opts,
            emit,
          })
        : this.columnFeatures(query, opts, emit))
      observer.complete()
    })
  }

  private async columnFeatures(
    query: Region,
    opts: ComparativeOptions,
    emit: (feature: Feature) => void,
  ) {
    const { statusCallback, signal } = opts
    const { assemblyName } = query
    const sides = this.queriedSides(assemblyName)
    const hasCoarseTier = await this.pif.hasCoarseTier(opts)
    const meta = await this.pif.meta(opts)
    const notYetEmitted = this.createSideDedupe(sides)

    // Both sides only for a self-alignment: PIF files the two perspectives of
    // a row under separate q/t seqids, so one assembly named on both sides has
    // its contig indexed under both letters.
    for (const side of sides) {
      // flip=true when viewing from query assembly perspective
      // flip=false when viewing from target assembly perspective
      const flip = side === 0
      const letter = pickPifPrefix({
        flip,
        hasCoarseTier,
        lodTier: opts.lodTier,
      })
      const mateAssemblyName = this.mateAssemblyName(side)

      await this.pif.readLines({
        seqid: letter + query.refName,
        start: query.start,
        end: query.end,
        statusCallback,
        signal,
        lineCallback: (parsed, fileOffset) => {
          if (
            notYetEmitted({
              refName: parsed.indexedRefName,
              start: parsed.indexedStart,
              end: parsed.indexedEnd,
              strand: parsed.strand,
              mateRefName: parsed.mateName,
              mateStart: parsed.mateStart,
              mateEnd: parsed.mateEnd,
            })
          ) {
            emit(
              makeIndexedSyntenyFeature({
                line: parsed,
                fileOffset,
                assemblyName,
                meta,
                refName: parsed.indexedRefName,
                mate: {
                  start: parsed.mateStart,
                  end: parsed.mateEnd,
                  refName: parsed.mateName,
                  assemblyName: mateAssemblyName,
                },
              }),
            )
          }
        },
      })
    }
  }
}
