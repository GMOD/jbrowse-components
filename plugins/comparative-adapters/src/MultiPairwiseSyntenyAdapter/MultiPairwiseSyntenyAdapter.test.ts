import { firstValueFrom } from 'rxjs'
import { delay, toArray } from 'rxjs/operators'

import MCScanAnchorsAdapter from '../MCScanAnchorsAdapter/MCScanAnchorsAdapter.ts'
import MCScanConfigSchema from '../MCScanAnchorsAdapter/configSchema.ts'
import PAFAdapter from '../PAFAdapter/PAFAdapter.ts'
import PAFConfigSchema from '../PAFAdapter/configSchema.ts'
import PIFAdapter from '../PIFAdapter/PIFAdapter.ts'
import PIFConfigSchema from '../PIFAdapter/configSchema.ts'
import Adapter, {
  childrenFor,
  commonAssembly,
} from './MultiPairwiseSyntenyAdapter.ts'
import configSchema from './configSchema.ts'

import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'

interface Mate {
  refName: string
  assemblyName: string
  start: number
  end: number
}

// The fixtures beside this test are `jbrowse make-pif --coarse 1000` over the
// two-row PAFs next to them, except d_vs_anchor which is `--no-coarse`. The
// three files put the anchor on the target side twice and the query side once,
// which is what makes the star's perspective handling worth testing.
const loc = (uri: string) => ({
  localPath: require.resolve(uri),
  locationType: 'LocalPathLocation' as const,
})

function pif(stem: string, assemblyNames: string[]) {
  return {
    type: 'PIFAdapter',
    pifGzLocation: loc(`./test_data/${stem}.pif.gz`),
    index: { location: loc(`./test_data/${stem}.pif.gz.tbi`) },
    assemblyNames,
  }
}

function paf(stem: string, assemblyNames: string[]) {
  return {
    type: 'PAFAdapter',
    pafLocation: loc(`./test_data/${stem}.paf`),
    assemblyNames,
  }
}

function makeAdapter(subadapters: Record<string, unknown>[]) {
  return new Adapter(configSchema.create({ subadapters }), conf =>
    Promise.resolve({
      dataAdapter: (conf?.type === 'PAFAdapter'
        ? new PAFAdapter(PAFConfigSchema.create(conf))
        : new PIFAdapter(
            PIFConfigSchema.create(conf),
          )) as BaseFeatureDataAdapter,
      sessionIds: new Set<string>(),
    }),
  )
}

const STAR = [
  pif('b_vs_anchor', ['genomeB', 'anchor']),
  pif('anchor_vs_c', ['anchor', 'genomeC']),
  pif('d_vs_anchor', ['genomeD', 'anchor']),
]

function fetch(
  adapter: Adapter,
  region: { assemblyName: string; refName: string; start: number; end: number },
  targetAssemblyName?: string,
) {
  return firstValueFrom(
    adapter.getFeatures(region, { targetAssemblyName }).pipe(toArray()),
  )
}

function mateOf(f: Feature) {
  return f.get('mate') as Mate
}

describe('commonAssembly', () => {
  it('finds the one assembly every child names, on either side', () => {
    expect(
      commonAssembly([
        ['genomeB', 'anchor'],
        ['anchor', 'genomeC'],
        ['genomeD', 'anchor'],
      ]),
    ).toBe('anchor')
  })

  it('refuses children with no shared assembly, naming every pair', () => {
    expect(() =>
      commonAssembly([
        ['a', 'b'],
        ['c', 'd'],
      ]),
    ).toThrow(/share no assembly.*\[a, b\] \[c, d\]/)
  })

  it('refuses children sharing more than one assembly', () => {
    expect(() =>
      commonAssembly([
        ['a', 'b'],
        ['a', 'b'],
      ]),
    ).toThrow(/share 2 assemblies \(a, b\)/)
  })
})

describe('childrenFor', () => {
  const star = {
    anchor: 'anchor',
    children: [
      { index: 0, assemblyNames: ['genomeB', 'anchor'], adapter: 'b' },
      { index: 1, assemblyNames: ['anchor', 'genomeC'], adapter: 'c' },
    ],
  }
  const picked = (assemblyName: string, target?: string) =>
    childrenFor(star, assemblyName, target).map(child => child.adapter)

  it('fans an anchor query with no target out to every child', () => {
    expect(picked('anchor')).toEqual(['b', 'c'])
  })

  it('narrows an anchor query with a target to the child holding the pair', () => {
    expect(picked('anchor', 'genomeC')).toEqual(['c'])
  })

  it('answers a mate query from its own child', () => {
    expect(picked('genomeB')).toEqual(['b'])
    expect(picked('genomeB', 'anchor')).toEqual(['b'])
  })

  it('answers a mate pair no child holds with nothing rather than an error', () => {
    expect(picked('genomeB', 'genomeC')).toEqual([])
  })

  it('refuses an assembly no child names', () => {
    expect(() => picked('mouse')).toThrow(
      /assembly mouse is not one this adapter aligns \(anchor, genomeB, genomeC\)/,
    )
  })
})

describe('MultiPairwiseSyntenyAdapter', () => {
  it('concatenates every child from the anchor perspective, ids distinct per child', async () => {
    const features = await fetch(makeAdapter(STAR), {
      assemblyName: 'anchor',
      refName: 'ctgA',
      start: 0,
      end: 30000,
    })
    const byMate = new Map(
      features.map(f => [mateOf(f).assemblyName, f] as const),
    )
    expect([...byMate.keys()].sort()).toEqual(['genomeB', 'genomeC', 'genomeD'])
    expect(new Set(features.map(f => f.id())).size).toBe(3)
    expect(new Set(features.map(f => f.get('syntenyId'))).size).toBe(3)

    const b = byMate.get('genomeB')!
    expect(b.get('assemblyName')).toBe('anchor')
    expect([b.get('start'), b.get('end')]).toEqual([5000, 15000])
    expect(mateOf(b)).toEqual({
      assemblyName: 'genomeB',
      refName: 'bctg1',
      start: 0,
      end: 10000,
    })
    const c = byMate.get('genomeC')!
    expect([c.get('start'), c.get('end')]).toEqual([8000, 20000])
    expect(mateOf(c).refName).toBe('cctg1')
    expect(b.get('CIGAR')).toBe('10000M')
  })

  it('emits in child order whichever child answers first', async () => {
    const firstChildLast = new Adapter(
      configSchema.create({ subadapters: STAR }),
      conf => {
        const child = new PIFAdapter(PIFConfigSchema.create(conf))
        const getFeatures = child.getFeatures.bind(child)
        const wait = JSON.stringify(conf).includes('b_vs_anchor') ? 50 : 0
        child.getFeatures = (region, opts) =>
          getFeatures(region, opts).pipe(delay(wait))
        return Promise.resolve({
          dataAdapter: child as BaseFeatureDataAdapter,
          sessionIds: new Set<string>(),
        })
      },
    )
    const features = await fetch(firstChildLast, {
      assemblyName: 'anchor',
      refName: 'ctgA',
      start: 0,
      end: 30000,
    })
    expect(features.map(f => mateOf(f).assemblyName)).toEqual([
      'genomeB',
      'genomeC',
      'genomeD',
    ])
  })

  // d_vs_anchor.paf with the anchor contig spelled `A`, beside two files
  // spelling it `ctgA`
  it.each([
    ['ctgA', ['ctgA', 'A']],
    ['A', ['A', 'ctgA']],
  ])(
    'asks each file under its own name for the contig, and answers under %s',
    async (refName, fileRefNames) => {
      const adapter = makeAdapter([
        ...STAR.slice(0, 2),
        paf('d_vs_anchor_renamed', ['genomeD', 'anchor']),
      ])
      const region = { assemblyName: 'anchor', start: 0, end: 30000 }
      const read = (query: Parameters<Adapter['getFeatures']>[0]) =>
        firstValueFrom(
          adapter
            .getFeaturesInMultipleRegions([query], { clipToRegion: true })
            .pipe(toArray()),
        )
      const features = await read({ ...region, refName, fileRefNames })
      expect(features.map(f => mateOf(f).assemblyName)).toEqual([
        'genomeB',
        'genomeC',
        'genomeD',
      ])
      expect(new Set(features.map(f => f.get('refName')))).toEqual(
        new Set([refName]),
      )
      expect(await fetch(adapter, { ...region, refName })).not.toHaveLength(3)
    },
  )

  it('declares every mate as a lane, in child order', async () => {
    expect((await makeAdapter(STAR).getHeader()).lanes).toEqual([
      { name: 'genomeB' },
      { name: 'genomeC' },
      { name: 'genomeD' },
    ])
  })

  it('declares a lane with the label and group its config gives it', async () => {
    const adapter = new Adapter(
      configSchema.create({
        subadapters: STAR,
        lanes: [
          { name: 'genomeC', label: 'Species C', group: 'Clade 1' },
          { name: 'elsewhere', label: 'not a mate' },
        ],
      }),
      makeAdapter(STAR).getSubAdapter,
    )
    expect((await adapter.getHeader()).lanes).toEqual([
      { name: 'genomeB' },
      { name: 'genomeC', label: 'Species C', group: 'Clade 1' },
      { name: 'genomeD' },
    ])
  })

  it('reads only the children for the lanes asked for', async () => {
    const opened: string[] = []
    const adapter = new Adapter(
      configSchema.create({ subadapters: STAR }),
      conf => {
        const child = new PIFAdapter(PIFConfigSchema.create(conf))
        const getFeatures = child.getFeatures.bind(child)
        child.getFeatures = (region, opts) => {
          opened.push(JSON.stringify(conf?.assemblyNames))
          return getFeatures(region, opts)
        }
        return Promise.resolve({
          dataAdapter: child as BaseFeatureDataAdapter,
          sessionIds: new Set<string>(),
        })
      },
    )
    const features = await firstValueFrom(
      adapter
        .getFeatures(
          { assemblyName: 'anchor', refName: 'ctgA', start: 0, end: 30000 },
          { haplotypes: ['genomeD', 'genomeB'] },
        )
        .pipe(toArray()),
    )
    expect(features.map(f => mateOf(f).assemblyName)).toEqual([
      'genomeB',
      'genomeD',
    ])
    expect(opened).toEqual([
      JSON.stringify(['genomeB', 'anchor']),
      JSON.stringify(['genomeD', 'anchor']),
    ])
  })

  it('keeps the anchor as a lane of a view on a mate', async () => {
    const features = await firstValueFrom(
      makeAdapter(STAR)
        .getFeatures(
          { assemblyName: 'genomeB', refName: 'bctg2', start: 0, end: 20000 },
          { haplotypes: ['anchor', 'genomeC'] },
        )
        .pipe(toArray()),
    )
    expect(features.map(f => mateOf(f).assemblyName)).toEqual(['anchor'])
  })

  it('narrows an anchor query to the target pair', async () => {
    const features = await fetch(
      makeAdapter(STAR),
      { assemblyName: 'anchor', refName: 'ctgA', start: 0, end: 30000 },
      'genomeC',
    )
    expect(features.map(f => mateOf(f).assemblyName)).toEqual(['genomeC'])
  })

  it('answers a mate query from the mate side with the anchor as mate, strand kept', async () => {
    const features = await fetch(makeAdapter(STAR), {
      assemblyName: 'genomeB',
      refName: 'bctg2',
      start: 0,
      end: 20000,
    })
    expect(features.length).toBe(1)
    const f = features[0]!
    expect(f.get('assemblyName')).toBe('genomeB')
    expect([f.get('start'), f.get('end'), f.get('strand')]).toEqual([
      2000, 8000, -1,
    ])
    expect(mateOf(f)).toEqual({
      assemblyName: 'anchor',
      refName: 'ctgB',
      start: 10000,
      end: 16000,
    })
  })

  it('answers a mate pair no child holds with nothing', async () => {
    expect(
      await fetch(
        makeAdapter(STAR),
        { assemblyName: 'genomeB', refName: 'bctg1', start: 0, end: 20000 },
        'genomeC',
      ),
    ).toEqual([])
  })

  it('refuses a query on an assembly no child names', async () => {
    await expect(
      fetch(makeAdapter(STAR), {
        assemblyName: 'mouse',
        refName: 'chr1',
        start: 0,
        end: 100,
      }),
    ).rejects.toThrow(/assembly mouse is not one this adapter aligns/)
  })

  it('refuses a star with no common assembly at the first query', async () => {
    await expect(
      fetch(
        makeAdapter([
          pif('b_vs_anchor', ['genomeB', 'anchor']),
          pif('anchor_vs_c', ['other', 'genomeC']),
        ]),
        { assemblyName: 'anchor', refName: 'ctgA', start: 0, end: 100 },
      ),
    ).rejects.toThrow(/share no assembly/)
  })

  it('refuses an empty subadapters list', async () => {
    await expect(
      fetch(makeAdapter([]), {
        assemblyName: 'anchor',
        refName: 'ctgA',
        start: 0,
        end: 100,
      }),
    ).rejects.toThrow(/needs `subadapters`/)
  })

  it('reports refNames per assembly as the union over the children naming it', async () => {
    const adapter = makeAdapter(STAR)
    expect(
      (await adapter.getRefNames({ assemblyName: 'anchor' })).sort(),
    ).toEqual(['ctgA', 'ctgB', 'ctgC'])
    expect(
      (await adapter.getRefNames({ assemblyName: 'genomeB' })).sort(),
    ).toEqual(['bctg1', 'bctg2'])
    expect(await adapter.getRefNames({ assemblyName: 'genomeD' })).toEqual([
      'dctg1',
    ])
    expect(await adapter.getRefNames({})).toEqual([])
  })

  // A hub star has 241 children and a display draws eight; each child's tier
  // facts and refNames are its index, so the unnamed lanes' indexes go unread.
  // The unreadable child proves it: named lanes answer, every lane cannot.
  it("reads only the named lanes' children for its header and refNames", async () => {
    const unreadable = {
      ...pif('anchor_vs_c', ['anchor', 'genomeC']),
      index: {
        location: {
          localPath: '/nonexistent/anchor_vs_c.pif.gz.tbi',
          locationType: 'LocalPathLocation' as const,
        },
      },
    }
    const star = makeAdapter([
      pif('b_vs_anchor', ['genomeB', 'anchor']),
      unreadable,
    ])
    expect(await star.getHeader({ haplotypes: ['genomeB'] })).toMatchObject({
      hasCoarseTier: true,
      lanes: [{ name: 'genomeB' }, { name: 'genomeC' }],
    })
    expect(
      await star.getRefNames({
        assemblyName: 'anchor',
        haplotypes: ['genomeB'],
      }),
    ).toEqual(['ctgA', 'ctgB'])
    await expect(star.getHeader()).rejects.toThrow()
    await expect(star.getRefNames({ assemblyName: 'anchor' })).rejects.toThrow()
  })

  it('claims no coarse tier when its lanes select no child', async () => {
    const star = makeAdapter([
      pif('b_vs_anchor', ['genomeB', 'anchor']),
      pif('anchor_vs_c', ['anchor', 'genomeC']),
    ])
    expect(await star.getHeader({ haplotypes: ['genomeZ'] })).toMatchObject({
      hasCoarseTier: false,
    })
  })

  it('serves the coarse tier only when every child carries one', async () => {
    const tiered = makeAdapter([
      pif('b_vs_anchor', ['genomeB', 'anchor']),
      pif('anchor_vs_c', ['anchor', 'genomeC']),
    ])
    expect(await tiered.getHeader()).toEqual({
      hasCoarseTier: true,
      coarseGap: 1000,
      anchorAssemblyName: 'anchor',
      assemblyNames: ['anchor', 'genomeB', 'genomeC'],
      lanes: [{ name: 'genomeB' }, { name: 'genomeC' }],
    })
    const coarse = await firstValueFrom(
      tiered
        .getFeatures(
          { assemblyName: 'anchor', refName: 'ctgA', start: 0, end: 30000 },
          { lodTier: 'coarse' },
        )
        .pipe(toArray()),
    )
    expect(coarse.map(f => f.get('CIGAR'))).toEqual([undefined, undefined])
    expect(coarse.map(f => f.get('coarseCigar')).sort()).toEqual([
      '10000M',
      '12000M',
    ])

    const mixed = makeAdapter(STAR)
    expect((await mixed.getHeader()).hasCoarseTier).toBe(false)

    const withPaf = makeAdapter([
      pif('b_vs_anchor', ['genomeB', 'anchor']),
      paf('anchor_vs_c', ['anchor', 'genomeC']),
    ])
    expect((await withPaf.getHeader()).hasCoarseTier).toBe(false)
    const features = await fetch(withPaf, {
      assemblyName: 'anchor',
      refName: 'ctgA',
      start: 0,
      end: 30000,
    })
    expect(features.map(f => mateOf(f).assemblyName).sort()).toEqual([
      'genomeB',
      'genomeC',
    ])
  })

  // Each child clips its own records and the star does not clip again, so a
  // record is cut once: the child re-key is the id's prefix, the window its
  // one suffix, and the CIGAR is gone.
  it('clips each child record to the region once', async () => {
    const pieces = await firstValueFrom(
      makeAdapter(STAR)
        .getFeaturesInMultipleRegions(
          [{ assemblyName: 'anchor', refName: 'ctgA', start: 7000, end: 9000 }],
          { clipToRegion: true },
        )
        .pipe(toArray()),
    )
    const b = pieces.find(f => mateOf(f).assemblyName === 'genomeB')!
    expect([b.get('start'), b.get('end')]).toEqual([7000, 9000])
    expect(mateOf(b)).toEqual({
      assemblyName: 'genomeB',
      refName: 'bctg1',
      start: 2000,
      end: 4000,
    })
    expect(b.get('CIGAR')).toBeUndefined()
    expect(b.id()).toMatch(/^0-[^:]+:7000-9000$/)
    expect(String(b.get('syntenyId'))).toMatch(/^0:[^:]+:7000-9000$/)
  })

  // The multiway display reads a gap between two pieces sharing a recordId as
  // the record's own deletion, so two children's row 0 must not share one
  it("prefixes a clipped piece's recordId with its child index", async () => {
    const pieces = await firstValueFrom(
      makeAdapter([
        paf('b_vs_anchor', ['genomeB', 'anchor']),
        paf('d_vs_anchor', ['genomeD', 'anchor']),
      ])
        .getFeaturesInMultipleRegions(
          [{ assemblyName: 'anchor', refName: 'ctgA', start: 7000, end: 9000 }],
          { clipToRegion: true },
        )
        .pipe(toArray()),
    )
    expect(pieces.map(f => f.get('recordId'))).toEqual([
      '0-0-t-anchor',
      '1-0-t-anchor',
    ])
  })

  it('keeps a gene child record whole when clipping to the region', async () => {
    const mcscan = (mate: string) => ({
      type: 'MCScanAnchorsAdapter',
      mcscanAnchorsLocation: loc(
        '../MCScanAnchorsAdapter/test_data/grape.peach.anchors.gz',
      ),
      bed1Location: loc('../MCScanAnchorsAdapter/test_data/grape.bed.gz'),
      bed2Location: loc('../MCScanAnchorsAdapter/test_data/peach.bed.gz'),
      assemblyNames: ['grape', mate],
    })
    const star = new Adapter(
      configSchema.create({ subadapters: [mcscan('peach'), mcscan('peachB')] }),
      conf =>
        Promise.resolve({
          dataAdapter: new MCScanAnchorsAdapter(
            MCScanConfigSchema.create(conf),
          ),
          sessionIds: new Set<string>(),
        }),
    )
    const genes = await firstValueFrom(
      star
        .getFeaturesInMultipleRegions(
          [
            {
              assemblyName: 'grape',
              refName: 'chr1',
              start: 100566,
              end: 300566,
            },
          ],
          { clipToRegion: true },
        )
        .pipe(toArray()),
    )
    const straddling = genes.filter(
      f => f.get('name') === genes[0]!.get('name'),
    )
    expect(
      straddling.map(f => [f.id().split('-')[0], f.get('start'), f.get('end')]),
    ).toEqual([
      ['0', 93399, 107732],
      ['1', 93399, 107732],
    ])
  })
})
