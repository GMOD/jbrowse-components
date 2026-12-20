import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'
import { updateStatus } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import { doesIntersect2 } from '@jbrowse/core/util/range'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { PairwiseAdapterBase } from '../PairwiseAdapterBase.ts'
import { genomeMode, readsByColumn } from '../genomeMode.ts'
import {
  indexMultiGenomeRecords,
  multiGenomeFeatures,
  multiGenomeHeader,
  multiGenomeRefNames,
} from '../multiGenomeIndex.ts'
import { sideSyntenyId } from '../util.ts'
import {
  indexPafRecords,
  loadPafRecords,
  makeSyntenyFeature,
  orientPafRecord,
  parsePafBuffer,
  recordIdentity,
} from './util.ts'

import type { PairwiseAssemblyConfigModel } from '../pairwiseAssemblyFields.ts'
import type { PAFAdapterConfig } from './configSchema.ts'
import type { PAFRecord } from './util.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

function sequenceNames(records: PAFRecord[]) {
  const names = new Set<string>()
  for (const { qname, tname } of records) {
    names.add(qname)
    names.add(tname)
  }
  return names
}

/**
 * Every adapter whose file reads as PAF records: PAF itself, and the delta,
 * chain, MashMap and BLAST formats, which each supply only `setupPre` and read
 * its file off their own config.
 *
 * The file's sequence names decide, once, whether it reads by column or by
 * PanSN name (see `genomeMode`). By column, `assemblyNames` is the
 * [query, target] pair and each side's rows are indexed per refName. By name,
 * the file may align any number of genomes and each side belongs to the
 * assembly its prefix names (see `multiGenomeIndex.ts`).
 */
export abstract class PafRecordsAdapter<
  CONF extends PairwiseAssemblyConfigModel,
> extends PairwiseAdapterBase<CONF> {
  // One download+parse shared by every display on this track, reporting to
  // whichever of them is currently waiting, plus the index every query walks.
  setup = cachedSetup({
    setup: async (opts: BaseOptions) => {
      const records = await this.setupPre(opts)
      return updateStatus(
        'Indexing alignments',
        opts.statusCallback,
        () =>
          genomeMode(this.config, sequenceNames(records)) === 'name'
            ? {
                records,
                multiGenome: indexMultiGenomeRecords(
                  records,
                  this.identitySeparatesRecords,
                ),
              }
            : { records, byRefName: indexPafRecords(records) },
        opts.signal,
      )
    },
  })

  abstract setupPre(opts?: BaseOptions): Promise<PAFRecord[]>

  /**
   * Whether two records over one drawn geometry can be different alignments,
   * told apart by identity, as tblastx's two frames of one region are. See
   * `createSideDedupe`, and `markReciprocalDuplicates` when read by name.
   */
  protected readonly identitySeparatesRecords: boolean = false

  // A file read by column names no anchor, which the config alone decides, so
  // a parent asking every child for its header downloads none of them.
  async getHeader(opts?: ComparativeOptions) {
    if (readsByColumn(this.config)) {
      return null
    } else {
      const setup = await this.setup(opts)
      return setup.multiGenome !== undefined
        ? multiGenomeHeader(this.config, setup.records)
        : null
    }
  }

  // A query naming no assembly, or one a file read by column does not list,
  // has no side however the file is written, so it is answered without
  // downloading it.
  async getRefNames(opts: ComparativeOptions = {}) {
    if (this.facesNothing(opts.assemblyName)) {
      return []
    } else {
      const setup = await this.setup(opts)
      return setup.multiGenome !== undefined
        ? multiGenomeRefNames(this.config, setup.multiGenome, opts)
        : this.facingRefNames(opts.assemblyName, async () => setup.byRefName)
    }
  }

  async getContigs(opts: ComparativeOptions = {}) {
    if (this.facesNothing(opts.assemblyName)) {
      return []
    } else {
      const setup = await this.setup(opts)
      return setup.multiGenome !== undefined
        ? (await this.getRefNames(opts)).map(refName => ({ refName }))
        : this.facingContigs(opts.assemblyName, async side => {
            const { records, byRefName } = setup
            return new Map(
              [...byRefName[side]].map(([refName, rows]) => [
                refName,
                rows
                  .map(i => (side === 0 ? records[i]!.qlen : records[i]!.tlen))
                  .find(
                    length => length !== undefined && Number.isFinite(length),
                  ),
              ]),
            )
          })
    }
  }

  // By name a side holds several genomes' contigs, so there are no per-side
  // lengths to state, and the tables fall back to `getRefNames`.
  async getContigLengths(side: 0 | 1, opts: BaseOptions = {}) {
    const setup = await this.setup(opts)
    if (setup.multiGenome !== undefined) {
      return undefined
    } else {
      const { records, byRefName } = setup
      const lengths = new Map<string, number>()
      for (const [refName, rows] of byRefName[side]) {
        let length = 0
        for (const i of rows) {
          const r = records[i]!
          const stated = side === 0 ? r.qlen : r.tlen
          const reached = side === 0 ? r.qend : r.tend
          length = Math.max(
            length,
            stated !== undefined && Number.isFinite(stated) ? stated : reached,
          )
        }
        lengths.set(refName, length)
      }
      return lengths
    }
  }

  getFeatures(query: Region, opts: ComparativeOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const setup = await this.setup(opts)
      if (setup.multiGenome !== undefined) {
        await multiGenomeFeatures({
          conf: this.config,
          records: setup.records,
          multiGenome: setup.multiGenome,
          query,
          opts,
          emit: feature => {
            observer.next(feature)
          },
        })
      } else {
        this.columnFeatures(query, setup, feature => {
          observer.next(feature)
        })
      }
      observer.complete()
    })
  }

  private columnFeatures(
    query: Region,
    {
      records,
      byRefName,
    }: { records: PAFRecord[]; byRefName: ReturnType<typeof indexPafRecords> },
    emit: (feature: Feature) => void,
  ) {
    const { start: qstart, end: qend, refName: qref, assemblyName } = query
    const sides = this.queriedSides(assemblyName)
    const notYetEmitted = this.createSideDedupe(sides)

    // Both sides only for a self-alignment, where each end of a duplicated
    // block is the other's mate and the queried contig can be named by either
    // column.
    for (const side of sides) {
      // if the getFeatures::query is on the query assembly, flip orientation
      // of data
      const flip = side === 0
      const mateAssemblyName = this.mateAssemblyName(side)

      // Only the rows anchored on the queried contig, rather than the whole
      // file per region — see indexRecordsByName. Walked in ascending record
      // index, so features still arrive in file order.
      for (const i of byRefName[side].get(qref) ?? []) {
        const record = records[i]!
        const { refName, start, end, mateRefName, mateStart, mateEnd } =
          orientPafRecord(record, flip)
        if (
          doesIntersect2(qstart, qend, start, end) &&
          notYetEmitted({
            refName,
            start,
            end,
            strand: record.strand,
            mateRefName,
            mateStart,
            mateEnd,
            identity: this.identitySeparatesRecords
              ? recordIdentity(record.extra)
              : undefined,
          })
        ) {
          emit(
            makeSyntenyFeature({
              syntenyId: sideSyntenyId(i, flip),
              row: i,
              assemblyName,
              refName,
              start,
              end,
              strand: record.strand,
              extra: record.extra,
              flip,
              mate: {
                start: mateStart,
                end: mateEnd,
                refName: mateRefName,
                assemblyName: mateAssemblyName,
              },
            }),
          )
        }
      }
    }
  }
}

export default class PAFAdapter extends PafRecordsAdapter<PAFAdapterConfig> {
  async setupPre(opts?: BaseOptions) {
    return loadPafRecords({
      file: openLocation(this.getConf('pafLocation'), this.pluginManager),
      parse: parsePafBuffer,
      opts,
    })
  }
}
