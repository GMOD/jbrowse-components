import { readConfObject } from '@jbrowse/core/configuration'
import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'
import { SimpleFeature } from '@jbrowse/core/util'
import { isLDRecordSource } from '@jbrowse/ld-core'
import { BedTabixAdapter } from '@jbrowse/plugin-bed'
import { defer, firstValueFrom, forkJoin, mergeMap, of, toArray } from 'rxjs'

import { DEFAULT_SCORE_COLUMN } from './configSchema.ts'
import { LD_FIELD, LD_ROLE_FIELD } from './ldFields.ts'
import { joinLd, ldOfIndex, ldToIndex, refNameIn } from './ldJoin.ts'
import {
  MISSING_SCORE_COLUMN_FACT,
  missingScoreColumn,
} from './missingScoreColumn.ts'
import { getScoreTransform } from './scoreTransforms.ts'
import { TOP_HIT_FACT, readTopHits, topHitsOf } from './topHit.ts'

import type { GWASAdapterConfig } from './configSchema.ts'
import type {
  GWASFetchOptions,
  JoinedLd,
  LdAtIndex,
  LdJoin,
  LdToIndex,
} from './ldJoin.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'
import type { LDRecordSource } from '@jbrowse/ld-core'
import type { BedFeatureData } from '@jbrowse/plugin-bed'

interface LdRead<T> {
  key: string
  load: (opts: BaseOptions) => Promise<T>
}

// A stack's studies share one LD adapter where they name one file, so the
// index's pairs are read and parsed once for all of them.
const ldReads = new WeakMap<LDRecordSource, LdRead<LdAtIndex>>()

function readLdAtIndex(source: LDRecordSource, join: LdJoin) {
  const key = `${join.refNames[0]}:${join.start}`
  const held = ldReads.get(source)
  if (held?.key === key) {
    return held
  }
  const read = {
    key,
    load: cachedSetup({
      label: 'Downloading LD data',
      setup: async (opts: BaseOptions) => {
        const names = await source.getRefNames(opts)
        const refName = refNameIn(names, join.refNames)
        return ldToIndex(source, { start: join.start, refName }, opts)
      },
    }),
  }
  ldReads.set(source, read)
  return read
}

export default class GWASAdapter extends BedTabixAdapter {
  declare config: GWASAdapterConfig

  private readonly scoreTransform: ReturnType<typeof getScoreTransform>

  // with one, the join's fields are its alone: a file's own r2 column is
  // imputation quality
  private readonly ldAdapterConfig: Record<string, unknown> | undefined

  constructor(...args: ConstructorParameters<typeof BedTabixAdapter>) {
    super(...args)
    this.ldAdapterConfig = readConfObject(this.config, 'ldAdapter')
    this.scoreTransform = getScoreTransform(
      this.config.scoreTransform,
      this.pluginManager?.jexl,
    )
  }

  // The window is the index's, not the fetched region's, so every region
  // under one index shares one read, which only all of them aborting cancels.
  private ldLookup: LdRead<LdToIndex | undefined> | undefined

  private ldToIndex(join: LdJoin, region: Region, opts: GWASFetchOptions) {
    const key = `${join.refNames[0]}:${join.start}`
    if (this.ldLookup?.key !== key) {
      this.ldLookup = {
        key,
        load: cachedSetup({
          label: 'Downloading LD data',
          setup: ({ signal, statusCallback }) =>
            this.readLdToIndex(join, region, { signal, statusCallback }),
        }),
      }
    }
    return this.ldLookup.load(opts)
  }

  private async readLdToIndex(join: LdJoin, region: Region, opts: BaseOptions) {
    const config = this.ldAdapterConfig
    if (!config || !this.getSubAdapter) {
      return undefined
    }
    const { dataAdapter } = await this.getSubAdapter(config)
    if (!isLDRecordSource(dataAdapter)) {
      throw new Error(
        `Adapter type "${config.type}" cannot supply LD records for coloring`,
      )
    }
    const [at, rowsAtIndex] = await Promise.all([
      readLdAtIndex(dataAdapter, join).load(opts),
      firstValueFrom(
        super
          .getFeatures(
            { ...region, start: join.start, end: join.start + 1 },
            opts,
          )
          .pipe(toArray()),
      ),
    ])
    return ldOfIndex(at, rowsAtIndex, join.start)
  }

  // a headerless BED declares no column by the default name; one the config
  // names is read as asked
  protected override async getScoreColumn() {
    const [column, names, fields] = await Promise.all([
      super.getScoreColumn(),
      this.getNames(),
      this.getAutoSqlFields(),
    ])
    return column === DEFAULT_SCORE_COLUMN &&
      names === undefined &&
      !fields.some(f => f.name === column)
      ? 'score'
      : column
  }

  private async missingScoreColumn() {
    const [column, header, fields] = await Promise.all([
      this.getScoreColumn(),
      this.getNames(),
      this.getAutoSqlFields(),
    ])
    const names = fields.map(f => f.name)
    // `field6`, the parser's name for a column nothing else names: any on a
    // headerless file, else one past the header's last
    const byNumber = /^field(\d+)$/.exec(column)
    const isUnnamed =
      byNumber && (header === undefined || Number(byNumber[1]) >= names.length)
    return column === '' || names.includes(column) || isUnnamed
      ? undefined
      : missingScoreColumn(this.config.scoreColumn, names)
  }

  protected override featureOf(data: BedFeatureData, scoreColumn: string) {
    const transform = this.scoreTransform
    if (transform && data.score !== undefined) {
      data.score = transform(data.score, data[scoreColumn])
    }
    if (this.ldAdapterConfig) {
      delete data[LD_FIELD]
      delete data[LD_ROLE_FIELD]
    }
    return super.featureOf(data)
  }

  private joined(f: Feature, ld?: JoinedLd) {
    return ld
      ? new SimpleFeature({
          ...f.toJSON(),
          [LD_FIELD]: ld.r2,
          [LD_ROLE_FIELD]: ld.role,
        })
      : f
  }

  // A study with no LD file in a stack that joins LD: its own column of either
  // name is no r² to the index.
  private withoutLdFields(f: Feature) {
    if (f.get(LD_FIELD) === undefined && f.get(LD_ROLE_FIELD) === undefined) {
      return f
    }
    const { [LD_FIELD]: _r2, [LD_ROLE_FIELD]: _role, ...rest } = f.toJSON()
    return new SimpleFeature(rest)
  }

  // The top hits are read here, off the rescored file before every step of
  // the plot, so nothing a plot filters or draws moves the index the join
  // follows; the join writes no score, so it cannot move it either.
  getFeatures(region: Region, opts: GWASFetchOptions = {}) {
    const { ld, facts } = opts
    return forkJoin([
      ld ? defer(() => this.ldToIndex(ld, region, opts)) : of(undefined),
      super.getFeatures(region, opts).pipe(toArray()),
      facts ? defer(() => this.missingScoreColumn()) : of(undefined),
    ]).pipe(
      mergeMap(([lookup, loaded, missing]) => {
        const { joined, notice } =
          ld && lookup
            ? joinLd(loaded, lookup, ld.start, region)
            : { joined: [], notice: undefined }
        if (notice) {
          opts.notices?.push(notice)
        }
        const features =
          ld !== undefined && !this.ldAdapterConfig
            ? loaded.map(f => this.withoutLdFields(f))
            : loaded.map((f, i) => this.joined(f, joined[i]))
        if (facts && missing) {
          facts[MISSING_SCORE_COLUMN_FACT] = missing
        }
        // a stack's studies share one `facts`
        if (facts && this.ldAdapterConfig) {
          facts[TOP_HIT_FACT] = [
            ...readTopHits(facts),
            ...topHitsOf(features, region),
          ]
        }
        return features
      }),
    )
  }
}
