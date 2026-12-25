import { AuthNeededError } from '@jbrowse/core/util'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './SplitVcfTabixAdapter.ts'
import configSchema from './configSchema.ts'

function makeAdapter() {
  return new Adapter(
    configSchema.create({
      vcfGzLocationMap: {
        ctgA: {
          localPath:
            require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz'),
          locationType: 'LocalPathLocation',
        },
      },
      // localPath configs can't auto-resolve the index (that fallback keys off
      // the uri), so point at it explicitly
      indexLocationMap: {
        ctgA: {
          localPath:
            require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz.tbi'),
          locationType: 'LocalPathLocation',
        },
      },
      indexType: 'TBI',
    }),
  )
}

const region = {
  assemblyName: 'volvox',
  refName: 'ctgA',
  start: 0,
  end: 20000,
}

test('getRefNames returns the location map keys', async () => {
  expect(await makeAdapter().getRefNames()).toEqual(['ctgA'])
})

test('fetches features from the per-ref file', async () => {
  const feats = await firstValueFrom(
    makeAdapter().getFeatures(region).pipe(toArray()),
  )
  expect(feats.length).toBeGreaterThan(0)
  expect(feats.map(f => f.get('refName')).every(r => r === 'ctgA')).toBe(true)
})

// tabix offsets are per file, and per-contig files with one header put
// every contig's first record at one offset
test('a feature id names its contig', async () => {
  const adapter = makeAdapter()
  const [first] = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect(first!.id()).toMatch(/^ctgA-vcf-\d+$/)
})

test('getRegionByteSize returns a positive index estimate', async () => {
  const bytes = await makeAdapter().getRegionByteSize([region])
  expect(bytes).toBeGreaterThan(0)
})

test('getExportData round-trips header plus overlapping variant lines', async () => {
  const adapter = makeAdapter()
  const exported = await adapter.getExportData([region], 'vcf')
  const lines = exported!.split('\n')
  expect(lines.some(l => l.startsWith('##fileformat'))).toBe(true)

  const dataLines = lines.filter(l => l && !l.startsWith('#'))
  const feats = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect(dataLines.length).toBe(feats.length)

  // non-vcf formats aren't supported
  expect(await adapter.getExportData([region], 'gff3')).toBeUndefined()
})

// a chr1-22 split set has no file for chrX, which is no variants there
test('a contig missing from the location map has no features', async () => {
  const adapter = makeAdapter()
  const missing = { ...region, refName: 'chrA' }
  expect(
    await firstValueFrom(adapter.getFeatures(missing).pipe(toArray())),
  ).toEqual([])
  expect(await adapter.getRegionByteSize([missing])).toBe(0)
  const exported = await adapter.getExportData([missing], 'vcf')
  expect(exported!.split('\n').every(l => l.startsWith('#'))).toBe(true)
})

test('the header answers getHeader and getMetadata', async () => {
  const adapter = makeAdapter()
  expect(await adapter.getHeader()).toMatch(/^##fileformat/)
  expect(await adapter.getMetadata()).toHaveProperty('INFO')
})

test('a derived index resolves against the config like its vcf', async () => {
  const requested: string[] = []
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async input => {
      requested.push(`${input}`)
      throw new Error('offline')
    })
  const adapter = new Adapter(
    configSchema.create({
      vcfGzLocationMap: {
        ctgA: {
          uri: 'ctgA.vcf.gz',
          baseUri: 'https://example.com/data/c.json',
        },
      },
    }),
  )
  await expect(
    firstValueFrom(adapter.getFeatures(region).pipe(toArray())),
  ).rejects.toThrow()
  fetchSpy.mockRestore()
  expect(requested).toContain('https://example.com/data/ctgA.vcf.gz.tbi')
})

// the slot answers only for the indexes this adapter derives
test('a named .tbi is read as a TBI whatever the indexType slot says', async () => {
  const vcfGz =
    require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz')
  const adapter = new Adapter(
    configSchema.create({
      vcfGzLocationMap: {
        ctgA: { localPath: vcfGz, locationType: 'LocalPathLocation' },
      },
      indexLocationMap: {
        ctgA: { localPath: `${vcfGz}.tbi`, locationType: 'LocalPathLocation' },
      },
      indexType: 'CSI',
    }),
  )
  const features = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect(features.length).toBeGreaterThan(0)
})

test('an empty location map is reported rather than read as undefined', async () => {
  const adapter = new Adapter(
    configSchema.create({ vcfGzLocationMap: {}, indexType: 'TBI' }),
  )
  await expect(adapter.getSources([])).rejects.toThrow(/empty vcfGzLocationMap/)
})

// The `.tbi` sibling is derived by appending to the uri, so a localPath/blob
// entry with no indexLocationMap of its own used to build the literal string
// "undefined.tbi" and fail inside tabix, naming a path nobody wrote. (This is
// why makeAdapter above points at its index explicitly.)
test('a non-uri entry with no configured index says so instead of fetching "undefined.tbi"', async () => {
  const adapter = new Adapter(
    configSchema.create({
      vcfGzLocationMap: {
        ctgA: {
          localPath:
            require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz'),
          locationType: 'LocalPathLocation',
        },
      },
      indexType: 'TBI',
    }),
  )
  await expect(
    firstValueFrom(adapter.getFeatures(region).pipe(toArray())),
  ).rejects.toThrow(/needs an indexLocationMap entry for "ctgA"/)
})

// A named index says which kind it is by its extension, so the slot only has to
// answer for the ones this adapter derives. Reading a named `.csi` as the slot's
// TBI opened it with the wrong parser, and one map could not mix the two at all.
test('a named .csi is read as a CSI whatever the indexType slot says', async () => {
  const vcfGz =
    require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz')
  const adapter = new Adapter(
    configSchema.create({
      vcfGzLocationMap: {
        ctgA: { localPath: vcfGz, locationType: 'LocalPathLocation' },
      },
      indexLocationMap: {
        ctgA: { localPath: `${vcfGz}.csi`, locationType: 'LocalPathLocation' },
      },
      indexType: 'TBI',
    }),
  )
  const features = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect(features.length).toBeGreaterThan(0)
})

test('a record spanning two exported regions is exported once', async () => {
  const adapter = makeAdapter()
  const once = await adapter.getExportData([region], 'vcf')
  const twice = await adapter.getExportData([region, region], 'vcf')
  expect(twice).toBe(once)
})

describe('files whose headers list different samples', () => {
  const file = (name: string) => require.resolve(`./test_data/${name}.vcf.gz`)
  const makeSplit = (contigs: ('ctgA' | 'ctgB')[]) =>
    new Adapter(
      configSchema.create({
        vcfGzLocationMap: Object.fromEntries(
          contigs.map(c => [
            c,
            { localPath: file(c), locationType: 'LocalPathLocation' },
          ]),
        ),
        indexLocationMap: Object.fromEntries(
          contigs.map(c => [
            c,
            {
              localPath: `${file(c)}.tbi`,
              locationType: 'LocalPathLocation',
            },
          ]),
        ),
        indexType: 'TBI',
      }),
    )
  const sourceNames = async (adapter: Adapter) =>
    (await adapter.getSources([])).map(s => s.name)
  const ctgBRegion = { assemblyName: 'x', refName: 'ctgB', start: 0, end: 1000 }

  test('the sources are every file’s samples, in file order', async () => {
    expect(await sourceNames(makeSplit(['ctgA', 'ctgB']))).toEqual([
      'onlyA',
      'shared',
      'onlyB',
    ])
    expect(await sourceNames(makeSplit(['ctgB', 'ctgA']))).toEqual([
      'shared',
      'onlyB',
      'onlyA',
    ])
  })

  test('the sources do not depend on which contig was opened first', async () => {
    const adapter = makeSplit(['ctgA', 'ctgB'])
    await firstValueFrom(adapter.getFeatures(ctgBRegion).pipe(toArray()))
    expect(await sourceNames(adapter)).toEqual(['onlyA', 'shared', 'onlyB'])
  })

  const makeWithMissing = (missing: string[]) =>
    new Adapter(
      configSchema.create({
        vcfGzLocationMap: {
          ...(missing.includes('ctgA')
            ? {}
            : {
                ctgA: {
                  localPath: file('ctgA'),
                  locationType: 'LocalPathLocation',
                },
              }),
          chrM: {
            localPath: file('ctgA').replace('ctgA', 'noSuchFile'),
            locationType: 'LocalPathLocation',
          },
        },
        indexLocationMap: {
          ctgA: {
            localPath: `${file('ctgA')}.tbi`,
            locationType: 'LocalPathLocation',
          },
          chrM: {
            localPath: `${file('ctgA').replace('ctgA', 'noSuchFile')}.tbi`,
            locationType: 'LocalPathLocation',
          },
        },
        indexType: 'TBI',
      }),
    )

  test('a file that will not open warns instead of failing the sources', async () => {
    const { sources, warnings } = await makeWithMissing(
      [],
    ).getSourcesAndWarnings()
    expect(sources.map(s => s.name)).toEqual(['onlyA', 'shared'])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(/chrM/)
  })

  test('a file whose login is refused fails the sources, so the login is renewed', async () => {
    const adapter = makeSplit(['ctgA', 'ctgB'])
    await adapter.configure('ctgA')
    const configure = adapter.configure.bind(adapter)
    const refused = new AuthNeededError('refused', 'https://x.org/ctgB.vcf.gz')
    jest
      .spyOn(adapter, 'configure')
      .mockImplementation(async (refName, opts) => {
        if (refName === 'ctgB') {
          throw refused
        }
        return configure(refName, opts)
      })
    await expect(adapter.getSourcesAndWarnings()).rejects.toBe(refused)
  })

  test('the contigs that did open still serve features', async () => {
    const adapter = makeWithMissing([])
    const feats = await firstValueFrom(
      adapter
        .getFeatures({
          refName: 'ctgA',
          start: 0,
          end: 1000,
        })
        .pipe(toArray()),
    )
    expect(feats).toHaveLength(1)
  })

  test('sources fail when no file opens', async () => {
    await expect(makeWithMissing(['ctgA']).getSources([])).rejects.toThrow()
  })

  test('a broken file listed first leaves the header to the next', async () => {
    const broken = file('ctgA').replace('ctgA', 'noSuchFile')
    const adapter = new Adapter(
      configSchema.create({
        vcfGzLocationMap: {
          chrM: { localPath: broken, locationType: 'LocalPathLocation' },
          ctgA: { localPath: file('ctgA'), locationType: 'LocalPathLocation' },
        },
        indexLocationMap: {
          chrM: {
            localPath: `${broken}.tbi`,
            locationType: 'LocalPathLocation',
          },
          ctgA: {
            localPath: `${file('ctgA')}.tbi`,
            locationType: 'LocalPathLocation',
          },
        },
        indexType: 'TBI',
      }),
    )
    await adapter.getSourcesAndWarnings()
    expect(await adapter.getHeader()).toMatch(/^##fileformat/)
    expect(await adapter.getMetadata()).toHaveProperty('INFO')
  })

  test('the header fails when no file opens', async () => {
    await expect(makeWithMissing(['ctgA']).getHeader()).rejects.toThrow()
  })

  test('an export writes the #CHROM line of the contig it exports', async () => {
    const exported = await makeSplit(['ctgA', 'ctgB']).getExportData(
      [ctgBRegion],
      'vcf',
    )
    const chromLine = exported!.split('\n').find(l => l.startsWith('#CHROM'))
    expect(chromLine!.split('\t').slice(9)).toEqual(['shared', 'onlyB'])
  })

  test('an export across files with different samples is refused', async () => {
    await expect(
      makeSplit(['ctgA', 'ctgB']).getExportData(
        [{ ...ctgBRegion, refName: 'ctgA' }, ctgBRegion],
        'vcf',
      ),
    ).rejects.toThrow(/ctgA and ctgB list different samples/)
  })

  test('getFeatures opens only its own contig', async () => {
    const adapter = makeSplit(['ctgA', 'ctgB'])
    const configure = jest.spyOn(adapter, 'configure')
    await firstValueFrom(adapter.getFeatures(ctgBRegion).pipe(toArray()))
    expect(configure.mock.calls.map(([refName]) => refName)).toEqual(['ctgB'])
  })
})
