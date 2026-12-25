import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { clearAdapterCache } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import MultiWiggleAdapterF from '../../../wiggle/src/MultiWiggleAdapter/index.ts'
import GWASAdapter from './GWASAdapter.ts'
import GWASAdapterConfigSchema from './configSchema.ts'
import { INDEX_SNP_MISSING, sparseIndexNotice } from './ldJoin.ts'
import { readMissingScoreColumn } from './missingScoreColumn.ts'
import {
  SLE_ADAPTER,
  SLE_INDEX_START,
  SLE_REGION,
  SleLDAdapter,
  slePluginManager,
} from './sle.fixture.ts'
import { TOP_HIT_FACT, readTopHits } from './topHit.ts'

import type { GWASFetchOptions, LdJoin } from './ldJoin.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

const volvox =
  require.resolve('../../../../test_data/volvox/volvox.gwas.tsv.gz')
const underflow =
  require.resolve('../../../../test_data/gwas/underflow_pvalues.tsv.gz')
const headerless =
  require.resolve('../../../../test_data/gwas/headerless.bed.gz')
const headerlessUnnamed =
  require.resolve('../../../../test_data/gwas/headerless_unnamed_column.bed.gz')
const scoreBetas =
  require.resolve('../../../../test_data/gwas/score_betas.tsv.gz')

function adapterOver(file: string, conf: Record<string, unknown>) {
  return new GWASAdapter(
    GWASAdapterConfigSchema.create(
      {
        bedGzLocation: { localPath: file, locationType: 'LocalPathLocation' },
        index: {
          location: {
            localPath: `${file}.tbi`,
            locationType: 'LocalPathLocation',
          },
        },
        ...conf,
      },
      { pluginManager },
    ),
    undefined,
    pluginManager,
  )
}

const REGION = { refName: 'ctgA', start: 0, end: 200, assemblyName: 'volvox' }

async function scoresOf(file: string, conf: Record<string, unknown>) {
  const features = await firstValueFrom(
    adapterOver(file, conf).getFeatures(REGION).pipe(toArray()),
  )
  return features.map(f => f.get('score'))
}

async function factsOf(file: string, conf: Record<string, unknown>) {
  const facts: Record<string, unknown> = {}
  await firstValueFrom(
    adapterOver(file, conf).getFeatures(REGION, { facts }).pipe(toArray()),
  )
  return facts
}

const scores = async (scoreTransform: string) =>
  (await scoresOf(volvox, { scoreTransform })).map(s => s!)

test('a jexl: scoreTransform is evaluated per score', async () => {
  const raw = await scores('none')
  expect(raw.length).toBeGreaterThan(0)
  expect(await scores('jexl:score * 10')).toEqual(raw.map(s => s * 10))
})

test('negLog10 reads a p-value too small for a normal double off its text, and clamps only a true 0', async () => {
  const [p1_2e400, p3e500, p0, p5e8, p7e324] = await scoresOf(underflow, {
    scoreColumn: 'pval',
    scoreTransform: 'negLog10',
  })
  expect(p1_2e400).toBeCloseTo(400 - Math.log10(1.2))
  expect(p3e500).toBeCloseTo(500 - Math.log10(3))
  expect(p0).toBeCloseTo(-Math.log10(Number.MIN_VALUE))
  expect(p5e8).toBeCloseTo(-Math.log10(5e-8))
  expect(p7e324).toBeCloseTo(324 - Math.log10(7))
})

test('a headerless BED, which declares no column by the default name, plots its score column', async () => {
  expect(await scoresOf(headerless, {})).toEqual([7.3, 2.5])
})

test('a headerless BED plots the column its config names by number, not its BED score', async () => {
  const conf = { scoreColumn: 'field6' }
  expect(await scoresOf(headerlessUnnamed, conf)).toEqual([12.5, 9.1])
  expect(readMissingScoreColumn(await factsOf(headerlessUnnamed, conf))).toBe(
    undefined,
  )
  expect(await scoresOf(headerlessUnnamed, {})).toEqual([7.3, 2.5])
})

test('a headerless BED reports a named column it cannot have', async () => {
  const conf = { scoreColumn: 'pval' }
  expect(await scoresOf(headerless, conf)).toEqual([undefined, undefined])
  expect(readMissingScoreColumn(await factsOf(headerless, conf))).toMatch(
    /^The file has no "pval" column/,
  )
})

test('a column number the header already names is reported as missing', async () => {
  expect(
    readMissingScoreColumn(await factsOf(underflow, { scoreColumn: 'field4' })),
  ).toMatch(/^The file has no "field4" column/)
})

test('a header file lacking the configured column reads no score, not its BED score column', async () => {
  expect(await scoresOf(scoreBetas, { scoreColumn: 'neg_log_pval' })).toEqual([
    undefined,
    undefined,
  ])
  expect(await scoresOf(scoreBetas, {})).toEqual([7.3, 2.5])
})

test('a score column the file lacks is reported with the columns it has', async () => {
  expect(readMissingScoreColumn(await factsOf(underflow, {}))).toBe(
    'The file has no "neg_log_pvalue" column to plot: set the adapter\'s scoreColumn to one of its columns (name, pval)',
  )
  const autoSql = `table gwas "p" (
string chrom; "c"
uint chromStart; "s"
uint chromEnd; "e"
string name; "n"
string pval; "p"
)`
  expect(
    readMissingScoreColumn(
      await factsOf(headerless, { autoSql, scoreColumn: 'pvall' }),
    ),
  ).toMatch(/^The file has no "pvall" column/)
  for (const [file, conf] of [
    [underflow, { scoreColumn: 'pval' }],
    [underflow, { scoreColumn: '' }],
    [headerless, {}],
    [scoreBetas, {}],
  ] as const) {
    expect(readMissingScoreColumn(await factsOf(file, conf))).toBeUndefined()
  }
})

test('no top hit is read for a file with no ldAdapter to join', async () => {
  expect(await factsOf(volvox, {})).not.toHaveProperty(TOP_HIT_FACT)
})

test('a named score column the file declares is read over its BED score', async () => {
  expect((await scoresOf(volvox, {})).slice(0, 2)).toEqual([1.051, 4.033])
})

describe('an LD join asked for through the fetch options', () => {
  async function sle(
    opts: GWASFetchOptions = {},
    region = SLE_REGION,
    adapterConfig: Record<string, unknown> = SLE_ADAPTER,
  ) {
    const dataAdapter = await getFeatureAdapterOrThrow({
      pluginManager: slePluginManager(),
      sessionId: 's',
      adapterConfig,
    })
    return dataAdapter.getFeaturesArray(region, opts)
  }
  const named = (features: Feature[], name: string) =>
    features.find(f => f.get('name') === name)!

  it("writes each SNP its r² to the index, read from the adapter's ldAdapter", async () => {
    const features = await sle({
      ld: { start: SLE_INDEX_START, refNames: ['2'] },
    })
    const index = named(features, 'rs4274624')
    const partner = named(features, 'rs193239665')
    expect([index.get('r2'), index.get('ld_role')]).toEqual([1, 'index'])
    expect(partner.get('r2')).toBeCloseTo(0.037)
    expect(partner.get('ld_role')).toBe('partner')
    expect(partner.get('beta')).toBe('0.3293')
  })

  it('leaves every feature alone without one', async () => {
    const features = await sle()
    expect(features.length).toBeGreaterThan(100)
    expect(features.some(f => f.get('r2') !== undefined)).toBe(false)
  })

  it("keeps a file's own r2 column out of the join's field", async () => {
    const features = await sle(
      { ld: { start: SLE_INDEX_START, refNames: ['2'] } },
      SLE_REGION,
      {
        ...SLE_ADAPTER,
        columnNames: [
          'chrom',
          'chromStart',
          'name',
          'ref',
          'alt',
          'neg_log_pvalue',
          'r2',
        ],
      },
    )
    const unjoined = features.filter(f => f.get('ld_role') === undefined)
    expect(unjoined.length).toBeGreaterThan(0)
    expect(unjoined.every(f => f.get('r2') === undefined)).toBe(true)
    expect(named(features, 'rs193239665').get('r2')).toBeCloseTo(0.037)
  })

  it('joins only the index where the LD file is asked under another name', async () => {
    const features = await sle({
      ld: { start: SLE_INDEX_START, refNames: ['chr2'] },
    })
    expect(features.filter(f => f.get('r2') !== undefined)).toEqual([
      named(features, 'rs4274624'),
    ])
  })

  it('notes a region holding the index SNP that no partner joined to, and only that', async () => {
    const noticesOf = async (ld: LdJoin) => {
      const notices: string[] = []
      await sle({ ld, notices })
      return notices
    }
    expect(
      await noticesOf({ start: SLE_INDEX_START, refNames: ['chr2'] }),
    ).toEqual([INDEX_SNP_MISSING])
    expect(
      await noticesOf({ start: SLE_INDEX_START, refNames: ['2'] }),
    ).toEqual([])
    expect(
      await noticesOf({ start: SLE_INDEX_START + 1, refNames: ['2'] }),
    ).toEqual([INDEX_SNP_MISSING])
    expect(
      await noticesOf({ start: SLE_REGION.end + 1, refNames: ['2'] }),
    ).toEqual([])
  })

  // SLE.ld holds r² to three index SNPs, as LocusZoom's tables do
  it('names the SNP the LD file lists an index it was not written for under', async () => {
    const notices: string[] = []
    const features = await sle({
      ld: { start: 191_964_632, refNames: ['2'] },
      notices,
    })
    expect(notices).toEqual([sparseIndexNotice(['rs4274624 at 2:191,958,656'])])
    expect(features.filter(f => f.get('ld_role') === 'partner')).toEqual([
      named(features, 'rs4274624'),
    ])
  })

  it('notes nothing for a region too narrow to hold a partner', async () => {
    const notices: string[] = []
    const features = await sle(
      { ld: { start: SLE_INDEX_START, refNames: ['2'] }, notices },
      { ...SLE_REGION, start: SLE_INDEX_START - 50, end: SLE_INDEX_START + 50 },
    )
    expect(features.map(f => f.get('ld_role'))).toEqual(['index'])
    expect(notices).toEqual([])
  })

  // The window follows the index, so a pan under one index reads the same
  // rows of the LD file.
  it('reads the LD file once per index SNP', async () => {
    clearAdapterCache()
    const read = jest.spyOn(SleLDAdapter.prototype, 'getLDRecords')
    const dataAdapter = await getFeatureAdapterOrThrow({
      pluginManager: slePluginManager(),
      sessionId: 's',
      adapterConfig: SLE_ADAPTER,
    })
    const fetch = (start: number, region = SLE_REGION) => {
      const opts: GWASFetchOptions = { ld: { start, refNames: ['2'] } }
      return dataAdapter.getFeaturesArray(region, opts)
    }
    await fetch(SLE_INDEX_START)
    const panned = await fetch(SLE_INDEX_START, {
      ...SLE_REGION,
      start: SLE_REGION.start + 100_000,
    })
    expect(read).toHaveBeenCalledTimes(1)
    expect(panned.some(f => f.get('ld_role') === 'partner')).toBe(true)
    await fetch(SLE_INDEX_START + 1)
    expect(read).toHaveBeenCalledTimes(2)
    read.mockRestore()
  })

  describe('two regions fetched at once under one index', () => {
    const halves = [
      { ...SLE_REGION, end: SLE_INDEX_START },
      { ...SLE_REGION, start: SLE_INDEX_START },
    ]
    async function held() {
      clearAdapterCache()
      let release = () => {}
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      const original = SleLDAdapter.prototype.getLDRecords
      const read = jest
        .spyOn(SleLDAdapter.prototype, 'getLDRecords')
        .mockImplementation(async function (
          this: SleLDAdapter,
          query,
          opts?: BaseOptions,
        ) {
          await gate
          checkAbortSignal(opts?.signal)
          return original.call(this, query)
        })
      const dataAdapter = await getFeatureAdapterOrThrow({
        pluginManager: slePluginManager(),
        sessionId: 's',
        adapterConfig: SLE_ADAPTER,
      })
      const fetch = (region: typeof SLE_REGION, signal?: AbortSignal) =>
        dataAdapter.getFeaturesArray(region, {
          ld: { start: SLE_INDEX_START, refNames: ['2'] },
          signal,
        } as GWASFetchOptions)
      return { read, release, fetch }
    }

    it('share one LD read', async () => {
      const { read, release, fetch } = await held()
      const both = Promise.all(halves.map(r => fetch(r)))
      release()
      await both
      expect(read).toHaveBeenCalledTimes(1)
      read.mockRestore()
    })

    it('keep the read alive when only one of them aborts', async () => {
      const { read, release, fetch } = await held()
      const controller = new AbortController()
      const aborted = fetch(halves[0]!, controller.signal)
      const kept = fetch(halves[1]!)
      controller.abort()
      await expect(aborted).rejects.toThrow(/abort/i)
      release()
      const features = await kept
      expect(features.some(f => f.get('ld_role') === 'partner')).toBe(true)
      expect(read).toHaveBeenCalledTimes(1)
      read.mockRestore()
    })
  })

  // The index the join follows is read off the file, so the join it leads to
  // cannot move it.
  it('reports the same top hits with and without a join', async () => {
    const reported = async (opts: GWASFetchOptions) => {
      const facts: Record<string, unknown> = {}
      const features = await sle({ ...opts, facts })
      return { hits: readTopHits(facts), features }
    }
    const { hits, features } = await reported({})
    const top = Math.max(...features.map(f => f.get('score')!))
    expect(Math.max(...hits.map(h => h.score))).toBe(top)
    const index = hits.find(h => h.score === top)!
    const joined = await reported({
      ld: { start: index.start, refNames: ['2'] },
    })
    expect(joined.hits).toEqual(hits)
  })

  describe('a stack of studies', () => {
    const { ldAdapter: _none, ...noLd } = SLE_ADAPTER
    // an LD file with nothing to say of the index
    class EmptyLDAdapter extends SleLDAdapter {
      override async getLDRecords() {
        return []
      }
    }

    async function stack(...subadapters: Record<string, unknown>[]) {
      return stackJoining(
        { start: SLE_INDEX_START, refNames: ['chr2', '2'] },
        ...subadapters,
      )
    }

    async function stackJoining(
      ld: GWASFetchOptions['ld'],
      ...subadapters: Record<string, unknown>[]
    ) {
      const dataAdapter = await getFeatureAdapterOrThrow({
        pluginManager: slePluginManager(pluginManager => {
          MultiWiggleAdapterF(pluginManager)
          pluginManager.addAdapterType(
            () =>
              new AdapterType({
                name: 'EmptyLDAdapter',
                configSchema: ConfigurationSchema(
                  'EmptyLDAdapter',
                  {},
                  { explicitlyTyped: true, closed: true },
                ),
                getAdapterClass: () => Promise.resolve(EmptyLDAdapter),
              }),
          )
        }),
        sessionId: 's',
        adapterConfig: { type: 'MultiWiggleAdapter', subadapters },
      })
      const facts: Record<string, unknown> = {}
      const notices: string[] = []
      const features = await dataAdapter.getFeaturesArray(SLE_REGION, {
        ld,
        facts,
        notices,
      } as GWASFetchOptions)
      const of = (source: string) =>
        features.filter(f => f.get('source') === source)
      const roles = (source: string) =>
        ['index', 'partner'].map(
          role => of(source).filter(f => f.get('ld_role') === role).length,
        )
      return { facts, notices, of, roles }
    }

    it('joins each study with an LD file, and reads a shared one once', async () => {
      const read = jest.spyOn(SleLDAdapter.prototype, 'getLDRecords')
      const { facts, notices, of, roles } = await stack(
        { ...SLE_ADAPTER, source: 'low', scoreTransform: 'jexl:score/2' },
        { ...SLE_ADAPTER, source: 'high' },
        { ...noLd, source: 'no LD file', scoreTransform: 'jexl:score*2' },
      )
      const [index, partners] = roles('high')
      expect(index).toBe(1)
      expect(partners).toBeGreaterThan(100)
      expect(roles('low')).toEqual([index, partners])
      expect(roles('no LD file')).toEqual([0, 0])
      // the top hit of every study with an LD file, whichever lands last
      expect(Math.max(...readTopHits(facts).map(h => h.score))).toBe(
        Math.max(...of('high').map(f => f.get('score')!)),
      )
      expect(notices).toEqual([])
      expect(read).toHaveBeenCalledTimes(1)
      read.mockRestore()
    })

    it('names the study a notice speaks of, unless it is all of them', async () => {
      const empty = { type: 'EmptyLDAdapter' }
      expect(
        (
          await stack(
            { ...SLE_ADAPTER, source: 'covered' },
            { ...SLE_ADAPTER, source: 'uncovered', ldAdapter: empty },
          )
        ).notices,
      ).toEqual([`uncovered: ${INDEX_SNP_MISSING}`])
      expect(
        (
          await stack(
            { ...SLE_ADAPTER, source: 'a', ldAdapter: empty },
            { ...SLE_ADAPTER, source: 'b', ldAdapter: empty },
          )
        ).notices,
      ).toEqual([INDEX_SNP_MISSING])
    })

    it.each<[string, GWASFetchOptions['ld'], boolean]>([
      [
        'on its contig',
        { start: SLE_INDEX_START, refNames: ['chr2', '2'] },
        false,
      ],
      ['on another contig', null, false],
      ['not asked for', undefined, true],
    ])(
      'an r2 column of a study with no LD file, the index SNP %s',
      async (_name, ld, kept) => {
        const { of } = await stackJoining(
          ld,
          { ...SLE_ADAPTER, source: 'joined' },
          {
            ...noLd,
            source: 'no LD file',
            columnNames: [
              'chrom',
              'chromStart',
              'name',
              'ref',
              'alt',
              'neg_log_pvalue',
              'r2',
            ],
          },
        )
        const own = of('no LD file')
        expect(own.length).toBeGreaterThan(0)
        expect(own.some(f => f.get('r2') !== undefined)).toBe(kept)
      },
    )
  })
})
