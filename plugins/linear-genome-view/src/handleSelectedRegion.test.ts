import BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import {
  handleSelectedRegion,
  navigateToSelectedOption,
} from './searchUtils.ts'

import type { LinearGenomeViewModel } from './index.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const numberedContigs = [
  { refName: '1', uniqueId: 'c', start: 0, end: 7000 },
  { refName: 'III', uniqueId: 'd', start: 0, end: 8000 },
]

async function setup(extraContigs: typeof numberedContigs = []) {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'seq',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'a', start: 0, end: 50_000 },
          { refName: 'ctgB', uniqueId: 'b', start: 0, end: 6000 },
          ...extraContigs,
        ],
      },
    },
  })
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 50_000 },
    ],
  }) as LinearGenomeViewModel
  view.setWidth(800)
  await when(() => view.initialized)
  const searchIndexes = jest.spyOn(session.textSearchManager, 'searchIndexes')
  const go = (input: string) =>
    handleSelectedRegion({ input, model: view, assemblyName: 'volMyt1' })
  return { session, view, searchIndexes, go }
}

test.each([
  ['a refName/start/end triplet', 'ctgA 1001 2000', 'ctgA', 1000, 2000],
  ['an {assembly}-prefixed locstring', '{volMyt1}ctgB:11-20', 'ctgB', 10, 20],
  ['a refName with a trailing colon', 'ctgB:', 'ctgB', 0, 6000],
])(
  '%s navigates without asking the text index',
  async (_, input, refName, start, end) => {
    const { view, searchIndexes, go } = await setup()
    expect(await go(input)).toBe(true)
    expect(searchIndexes).not.toHaveBeenCalled()
    const [region] = view.displayedRegions
    expect(region!.refName).toBe(refName)
    expect(view.pxToBp(0).coord - 1).toBeCloseTo(start, -1)
    expect(view.pxToBp(view.width).coord - 1).toBeCloseTo(end, -1)
  },
)

test('a plain name with no hits is a name miss, after asking the index', async () => {
  const { searchIndexes, go } = await setup()
  await expect(go('nosuchgene')).rejects.toThrow(
    /No results found for "nosuchgene"/,
  )
  expect(searchIndexes).toHaveBeenCalled()
})

// IMGT allele names hold a `*`, and the dropdown lists them
test('a name holding a * that matches no refName is searched', async () => {
  const { view, searchIndexes, go } = await setup()
  searchIndexes.mockResolvedValue({
    results: [
      new BaseResult({
        label: 'IGHV1-2*02',
        locString: 'ctgB:101..200',
        exact: true,
      }),
    ],
    indexCount: 1,
    failures: [],
  })
  expect(await go('IGHV1-2*02')).toBe(true)
  expect(view.displayedRegions[0]!.refName).toBe('ctgB')
})

test('a padded glob opens the regions it matches', async () => {
  const { view, go } = await setup()
  expect(await go(' ctg* ')).toBe(true)
  expect(view.displayedRegions.map(r => r.refName)).toEqual(['ctgA', 'ctgB'])
})

test('only spaces go nowhere', async () => {
  const { go } = await setup()
  expect(await go('  ')).toBe(false)
})

test('a glob matching nothing is a name miss', async () => {
  const { go } = await setup()
  await expect(go('nope*')).rejects.toThrow(/No results found for "nope\*"/)
})

test('a coordinate on an unknown refName keeps its ref error', async () => {
  const { go } = await setup()
  await expect(go('chrNope:1-10')).rejects.toThrow(/unknown reference sequence/)
})

test('an {assembly} the session lacks is named in the error', async () => {
  const { go } = await setup()
  await expect(go('{nope}ctgA:1-10')).rejects.toThrow(
    /assembly "nope" could not be resolved/,
  )
})

test('a search still running does not move a view a row was since picked in', async () => {
  const { view, searchIndexes, go } = await setup()
  const report = { results: [], indexCount: 1, failures: [] }
  let answer = () => {}
  searchIndexes.mockReturnValue(
    new Promise(resolve => {
      answer = () => {
        resolve(report)
      }
    }),
  )
  const slow = go('nosuchgene')
  await navigateToSelectedOption({
    option: new BaseResult({ label: 'EDEN', locString: 'ctgB:101..200' }),
    model: view,
    assemblyName: 'volMyt1',
  })
  answer()
  expect(await slow).toBe(false)
  expect(view.displayedRegions[0]!.refName).toBe('ctgB')
})

test('a picked option reports whether the view moved', async () => {
  const { view } = await setup()
  const pick = (option: BaseResult) =>
    navigateToSelectedOption({ option, model: view, assemblyName: 'volMyt1' })
  const hit = (locString: string) =>
    new BaseResult({ label: 'EDEN', locString })

  expect(await pick(hit('ctgA:101..200'))).toBe(true)
  expect(
    await pick(
      new BaseResult({
        label: 'EDEN',
        results: [hit('ctgA:101..200'), hit('ctgB:101..200')],
      }),
    ),
  ).toBe(false)
  expect(view.searchPicker).toBeDefined()
})

// A stub index: each query answers the hits listed for it, and nothing else
function answer(
  searchIndexes: jest.SpyInstance,
  hits: Record<string, BaseResult[]>,
) {
  searchIndexes.mockImplementation(
    async ({ queryString }: { queryString: string }) => ({
      results: hits[queryString] ?? [],
      indexCount: 1,
      failures: [],
    }),
  )
}

const gene = (label: string, locString: string) =>
  new BaseResult({ label, locString, exact: true })

const shown = (view: LinearGenomeViewModel) =>
  view.displayedRegions.map(r => `${r.refName}:${r.start}-${r.end}`)

describe('a list of names', () => {
  test('opens every name, in the order typed, with search padding', async () => {
    const { view, searchIndexes, go } = await setup()
    answer(searchIndexes, {
      EDEN: [gene('EDEN', 'ctgA:1001..2000')],
      TWIN: [gene('TWIN', 'ctgB:101..200')],
    })
    expect(await go('TWIN EDEN')).toBe(true)
    expect(shown(view)).toEqual(['ctgB:80-220', 'ctgA:800-2200'])
    // one search per name, and the phrase searched alongside them
    expect(searchIndexes.mock.calls.map(c => c[0].queryString).sort()).toEqual([
      'EDEN',
      'TWIN',
      'TWIN EDEN',
    ])
  })

  test('a name repeated, or naming the region a locstring gave, opens once', async () => {
    const { view, searchIndexes, go } = await setup()
    answer(searchIndexes, { EDEN: [gene('EDEN', 'ctgA:1001..2000')] })
    expect(await go('EDEN ctgB:1-100 EDEN')).toBe(true)
    expect(shown(view)).toEqual(['ctgA:800-2200', 'ctgB:0-100'])
  })

  test('a refName that is also a gene name opens the sequence', async () => {
    const { view, searchIndexes, go } = await setup()
    answer(searchIndexes, {
      ctgB: [gene('ctgB', 'ctgA:5001..6000')],
      EDEN: [gene('EDEN', 'ctgA:1001..2000')],
    })
    expect(await go('ctgB EDEN')).toBe(true)
    expect(shown(view)).toEqual(['ctgB:0-6000', 'ctgA:800-2200'])
    expect(searchIndexes.mock.calls.map(c => c[0].queryString)).not.toContain(
      'ctgB',
    )
  })

  test('a typo opens the rest and names the miss', async () => {
    const { session, view, searchIndexes, go } = await setup()
    answer(searchIndexes, { EDEN: [gene('EDEN', 'ctgA:1001..2000')] })
    expect(await go('EDEN EDNE')).toBe(true)
    expect(view.visibleLocStrings).toBe('ctgA:801..2,200')
    expect(session.snackbarMessages.at(-1)).toMatchObject({
      message: 'Showing 1 of 2: No results found for "EDNE"',
      level: 'warning',
    })
  })

  test('a failed index is reported as a failure, not as a miss', async () => {
    const { session, view, searchIndexes, go } = await setup()
    const failure = new Error('HTTP 503')
    searchIndexes.mockImplementation(
      async ({ queryString }: { queryString: string }) =>
        queryString === 'EDEN'
          ? {
              results: [gene('EDEN', 'ctgA:1001..2000')],
              indexCount: 1,
              failures: [],
            }
          : { results: [], indexCount: 1, failures: [failure] },
    )
    expect(await go('EDEN TWIN')).toBe(true)
    expect(view.visibleLocStrings).toBe('ctgA:801..2,200')
    expect(session.snackbarMessages.at(-1)?.message).toBe(
      'Showing 1 of 2: Searching for "TWIN" failed: Error: HTTP 503',
    )
  })

  test('an ambiguous name opens the rest and lists its places, with no picker', async () => {
    const { session, view, searchIndexes, go } = await setup()
    answer(searchIndexes, {
      EDEN: [gene('EDEN', 'ctgA:1001..2000')],
      TWIN: [gene('TWIN', 'ctgA:20001..21000'), gene('TWIN', 'ctgB:101..200')],
    })
    expect(await go('EDEN TWIN')).toBe(true)
    expect(view.visibleLocStrings).toBe('ctgA:801..2,200')
    expect(view.searchPicker).toBeUndefined()
    expect(session.snackbarMessages.at(-1)?.message).toBe(
      'Showing 1 of 2: "TWIN" names 2 places (ctgA:20001..21000, ctgB:101..200)',
    )
  })

  test('the whole phrase hitting wins over a list that did not fully resolve', async () => {
    const { view, searchIndexes, go } = await setup()
    answer(searchIndexes, {
      breast: [gene('breast', 'ctgA:1001..2000')],
      'breast cancer': [
        new BaseResult({ label: 'BRCA1', locString: 'ctgB:101..200' }),
      ],
    })
    expect(await go('breast cancer')).toBe(true)
    expect(shown(view)).toEqual(['ctgB:0-6000'])
  })

  const miss = (word: string) => `No results found for "${word}"`
  const twin = '"TWIN" names 2 places (ctgA:20001..21000, ctgB:101..200)'

  test.each([
    ['HLA class 1', `${miss('HLA')}; ${miss('class')}`],
    ['RNA polymerase III', `${miss('RNA')}; ${miss('polymerase')}`],
    ['1, III, NOPE', miss('NOPE')],
    ['ctgB NOPE', miss('NOPE')],
    ['III TWIN', twin],
  ])(
    'beside a word that misses, a bare sequence name does not move the view: %s',
    async (input, message) => {
      const { view, searchIndexes, go } = await setup(numberedContigs)
      answer(searchIndexes, {
        TWIN: [
          gene('TWIN', 'ctgA:20001..21000'),
          gene('TWIN', 'ctgB:101..200'),
        ],
      })
      await expect(go(input)).rejects.toThrow(
        expect.objectContaining({ message }),
      )
      expect(shown(view)).toEqual(['ctgA:0-50000'])
    },
  )

  test.each([
    ['1', ['1:0-7000']],
    ['1 III', ['1:0-7000', 'III:0-8000']],
    ['1, EDEN', ['1:0-7000', 'ctgA:800-2200']],
    ['ctgB:1-100 NOPE', ['ctgB:0-6000']],
  ])('a sequence name or a location opens: %s', async (input, regions) => {
    const { view, searchIndexes, go } = await setup(numberedContigs)
    answer(searchIndexes, { EDEN: [gene('EDEN', 'ctgA:1001..2000')] })
    expect(await go(input)).toBe(true)
    expect(shown(view)).toEqual(regions)
  })

  test('nothing resolving is the old name miss', async () => {
    const { searchIndexes, go } = await setup()
    answer(searchIndexes, {})
    await expect(go('EDNE TWNI')).rejects.toThrow(
      /No results found for "EDNE TWNI"/,
    )
  })

  test.each([
    ['bare numbers', 'EDEN 100'],
    ['a stray dash', 'ctgA:100 - 200'],
  ])('%s are not a list', async (_, input) => {
    const { searchIndexes, go } = await setup()
    answer(searchIndexes, { EDEN: [gene('EDEN', 'ctgA:1001..2000')] })
    await go(input).catch(() => {})
    expect(searchIndexes).toHaveBeenCalledTimes(1)
    expect(searchIndexes.mock.calls[0]![0].queryString).toBe(input)
  })

  test('an {assembly}-prefixed name is a miss with its own reason', async () => {
    const { session, view, searchIndexes, go } = await setup()
    answer(searchIndexes, { EDEN: [gene('EDEN', 'ctgA:1001..2000')] })
    expect(await go('EDEN {volMyt1}TWIN')).toBe(true)
    expect(view.visibleLocStrings).toBe('ctgA:801..2,200')
    expect(session.snackbarMessages.at(-1)?.message).toContain(
      '"{volMyt1}TWIN": a prefixed assembly takes a sequence name',
    )
  })

  test.each([['EDEN, TWIN'], ['EDEN,TWIN'], ['EDEN;TWIN']])(
    'names separated by punctuation, %s, are a list',
    async input => {
      const { view, searchIndexes, go } = await setup()
      answer(searchIndexes, {
        EDEN: [gene('EDEN', 'ctgA:1001..2000')],
        TWIN: [gene('TWIN', 'ctgB:101..200')],
      })
      expect(await go(input)).toBe(true)
      expect(shown(view)).toEqual(['ctgA:800-2200', 'ctgB:80-220'])
      const queries = searchIndexes.mock.calls.map(c => c[0].queryString)
      expect(queries).toEqual(expect.arrayContaining(['EDEN', 'TWIN']))
      expect(queries).not.toContain('EDEN,')
    },
  )

  test("a locstring's digit commas are not separators", async () => {
    const { view, searchIndexes, go } = await setup()
    answer(searchIndexes, { EDEN: [gene('EDEN', 'ctgA:1001..2000')] })
    expect(await go('ctgB:1,001-2,000 EDEN')).toBe(true)
    expect(shown(view)).toEqual(['ctgB:1000-2000', 'ctgA:800-2200'])
  })

  test('a list whose search lands after the view moved on stays put', async () => {
    const { view, searchIndexes, go } = await setup()
    let release = () => {}
    const held = new Promise<void>(resolve => {
      release = resolve
    })
    searchIndexes.mockImplementation(
      async ({ queryString }: { queryString: string }) => {
        await held
        return {
          results:
            queryString === 'EDEN'
              ? [gene('EDEN', 'ctgA:1001..2000')]
              : queryString === 'TWIN'
                ? [gene('TWIN', 'ctgB:101..200')]
                : [],
          indexCount: 1,
          failures: [],
        }
      },
    )
    const list = go('EDEN TWIN')
    expect(await go('ctgB:1-50')).toBe(true)
    release()
    expect(await list).toBe(false)
    expect(view.visibleLocStrings).toBe('ctgB:1..50')
  })

  test('a location open at one end keeps the other', async () => {
    const { view, go } = await setup()
    expect(await go('ctgA:5001.. ctgB:1-100')).toBe(true)
    expect(shown(view)).toEqual(['ctgA:5000-50000', 'ctgB:0-100'])
  })

  test("a list clears the last search's highlight", async () => {
    const { session, view, searchIndexes, go } = await setup()
    session.addTrackConf({
      type: 'FeatureTrack',
      trackId: 'genes',
      name: 'genes',
      assemblyNames: ['volMyt1'],
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
    const track = await view.launchTrack('genes')
    // the features plugin's display, typed here by what this test touches
    const display = track!.displays[0] as {
      setSearchHighlight: (h: {
        refName: string
        start: number
        end: number
        name: string
      }) => void
      featureHighlights: unknown[]
    }
    display.setSearchHighlight({
      refName: 'ctgA',
      start: 100,
      end: 200,
      name: 'OLD',
    })
    expect(display.featureHighlights).toHaveLength(1)
    answer(searchIndexes, {
      EDEN: [gene('EDEN', 'ctgA:1001..2000')],
      TWIN: [gene('TWIN', 'ctgB:101..200')],
    })
    expect(await go('EDEN TWIN')).toBe(true)
    expect(display.featureHighlights).toHaveLength(0)
  })

  // Known and kept for now: places are grouped by label (groupByPlace), so an
  // index labelling each transcript (a GTF's EDEN.1, EDEN.2) answers a gene
  // name with one exact hit per transcript, and overlapping transcripts at one
  // locus still read as several places.
  test('transcripts labelled apart at one locus are ambiguous', async () => {
    const { session, searchIndexes, go } = await setup()
    answer(searchIndexes, {
      EDEN: [
        new BaseResult({
          label: 'EDEN.1',
          locString: 'ctgA:1001..2000',
          exact: true,
        }),
        new BaseResult({
          label: 'EDEN.2',
          locString: 'ctgA:1101..2000',
          exact: true,
        }),
      ],
      TWIN: [gene('TWIN', 'ctgB:101..200')],
    })
    expect(await go('EDEN TWIN')).toBe(true)
    expect(session.snackbarMessages.at(-1)?.message).toContain(
      '"EDEN" names 2 places',
    )
  })

  test('a list past the cap is refused', async () => {
    const { searchIndexes, go } = await setup()
    const input = Array.from({ length: 51 }, (_, i) => `G${i}`).join(' ')
    await expect(go(input)).rejects.toThrow(/at most 50 open at once/)
    expect(searchIndexes).not.toHaveBeenCalled()
  })
})

// holds the first wait for the genome, which is the slow request's
function holdGenome({ session }: Awaited<ReturnType<typeof setup>>) {
  const { assemblyManager } = session
  const waitForAssembly = assemblyManager.waitForAssembly.bind(assemblyManager)
  let loaded = () => {}
  const loading = new Promise<void>(resolve => {
    loaded = resolve
  })
  jest
    .spyOn(assemblyManager, 'waitForAssembly')
    .mockImplementationOnce(async name => {
      await loading
      return waitForAssembly(name)
    })
  return loaded
}

test('a location in a genome still loading does not move a view sent elsewhere since', async () => {
  const env = await setup()
  const { view } = env
  const loaded = holdGenome(env)
  const slow = view.navToLocString('ctgA:1001-2000', 'volMyt1')
  expect(await view.navToLocString('ctgB:11-20', 'volMyt1')).toBe(true)
  loaded()
  expect(await slow).toBe(false)
  expect(view.displayedRegions[0]!.refName).toBe('ctgB')
})

test('a parsed location is the latest request too', async () => {
  const env = await setup()
  const { view } = env
  const loaded = holdGenome(env)
  const slow = view.navToLocString('ctgA:1001-2000', 'volMyt1')
  await view.navToLocations([{ refName: 'ctgB' }], 'volMyt1')
  loaded()
  expect(await slow).toBe(false)
  expect(view.displayedRegions[0]!.refName).toBe('ctgB')
})

test('a blank location leaves the one in flight to land', async () => {
  const env = await setup()
  const { view } = env
  const loaded = holdGenome(env)
  const slow = view.navToLocString('ctgB:11-20', 'volMyt1')
  expect(await view.navToLocString(' ', 'volMyt1')).toBe(false)
  loaded()
  expect(await slow).toBe(true)
  expect(view.displayedRegions[0]!.refName).toBe('ctgB')
})

test('a search hit outrun before the view has a width neither moves it nor says it did', async () => {
  const { session } = await setup()
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 50_000 },
    ],
  }) as LinearGenomeViewModel
  const trackLookup = jest.spyOn(session, 'getTrackById')
  const hit = navigateToSelectedOption({
    option: new BaseResult({
      label: 'gene',
      locString: 'ctgA:101..200',
      trackId: 'genes',
    }),
    model: view,
    assemblyName: 'volMyt1',
  })
  const later = view.navToLocString('ctgB:11-20', 'volMyt1')
  await Promise.resolve()
  view.setWidth(800)
  expect(await hit).toBe(false)
  expect(await later).toBe(true)
  expect(trackLookup).not.toHaveBeenCalledWith('genes')
  expect(view.displayedRegions[0]!.refName).toBe('ctgB')
})

test.each<[string, (view: LinearGenomeViewModel) => void, string[]]>([
  [
    'the whole genome',
    view => {
      view.showAllRegionsInAssembly('volMyt1')
    },
    ['ctgA', 'ctgB'],
  ],
  [
    'the import form',
    view => {
      view.clearView()
    },
    [],
  ],
  [
    'a place already shown',
    view => {
      view.navTo({ refName: 'ctgA', start: 10, end: 20 })
    },
    ['ctgA'],
  ],
])(
  'a location still loading does not take the view off %s',
  async (_name, move, refNames) => {
    const env = await setup()
    const { view } = env
    const loaded = holdGenome(env)
    const slow = view.navToLocString('ctgB:11-20', 'volMyt1')
    move(view)
    loaded()
    expect(await slow).toBe(false)
    expect(view.displayedRegions.map(r => r.refName)).toEqual(refNames)
  },
)
