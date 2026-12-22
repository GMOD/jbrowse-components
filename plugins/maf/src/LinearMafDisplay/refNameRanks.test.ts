import { autorun } from 'mobx'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

import type { LinearMafDisplayModel } from './stateModel.ts'

// Two blocks on one row, the first from chrA and the second from chrB, so the
// row has a rank order to report.
function loadTwoRefNameBlocks(display: LinearMafDisplayModel) {
  display.setSamples({
    samples: [{ name: 'sp1', label: 'sp1' }],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  stageDetailRegion(
    display,
    0,
    testWireRegionData(
      [
        {
          startBp: 100,
          refSeq: 'AAAAAAAAAA',
          rows: [{ sampleId: 'sp1', seq: 'AAAAAAAAAA', srcRefName: 'chrA' }],
        },
        {
          startBp: 200,
          refSeq: 'AAA',
          rows: [{ sampleId: 'sp1', seq: 'AAA', srcRefName: 'chrB' }],
        },
      ],
      { coverage: emptyMafCoverage(0), refSampleId: undefined },
    ),
  )
}

describe('the source-sequence key', () => {
  function keyLabels(ranks: number, scale: Record<string, unknown>) {
    const { display } = createMafTestEnvironment({
      displayConfig: {
        encoding: { color: { field: 'refNameRank', scale } },
      },
    }).createDisplay()
    display.setSamples({
      samples: [{ name: 'sp1', label: 'sp1' }],
      treeNewick: undefined,
      samplesCanonical: true,
    })
    stageDetailRegion(
      display,
      0,
      testWireRegionData(
        Array.from({ length: ranks }, (_, i) => ({
          startBp: 100 * i,
          refSeq: 'A'.repeat(50 - i),
          rows: [
            {
              sampleId: 'sp1',
              seq: 'A'.repeat(50 - i),
              srcRefName: `chr${i}`,
            },
          ],
        })),
        { coverage: emptyMafCoverage(0), refSampleId: undefined },
      ),
    )
    const [key] = display.colorScales
    return key?.kind === 'categorical' ? key.entries.map(e => e.label) : []
  }
  const colors = ['red', 'orange', 'gold', 'green', 'blue', 'navy', 'purple']

  it('names the last color for every rank it paints', () => {
    expect(keyLabels(4, { range: colors.slice(0, 2) })).toEqual([
      'Main sequence',
      'Other source',
    ])
    expect(keyLabels(6, {})).toEqual([
      'Main sequence',
      '2nd source',
      '3rd source',
      '4th source',
      'Other source',
    ])
  })

  it('numbers each rank that has a color of its own', () => {
    expect(keyLabels(2, { range: colors.slice(0, 2) })).toEqual([
      'Main sequence',
      '2nd source',
    ])
    expect(keyLabels(7, { range: colors })).toEqual([
      'Main sequence',
      '2nd source',
      '3rd source',
      '4th source',
      '5th source',
      '6th source',
      '7th source',
    ])
  })

  it('names a lone color for every source it paints', () => {
    expect(keyLabels(3, { range: ['grey'] })).toEqual(['Any source'])
    expect(keyLabels(1, { range: ['grey'] })).toEqual(['Main sequence'])
  })

  it('takes scale.names over either', () => {
    expect(
      keyLabels(4, { range: colors.slice(0, 2), names: ['Home', 'Away'] }),
    ).toEqual(['Home', 'Away'])
  })
})

describe('refNameRanks', () => {
  it('ranks a row by aligned bp, longest first', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.colorByField('refNameRank')
    loadTwoRefNameBlocks(display)

    const { ranks, maxRank } = display.refNameRanks
    expect(ranks.get(0)?.get('chrA')).toBe(0)
    expect(ranks.get(0)?.get('chrB')).toBe(1)
    expect(maxRank).toBe(1)
  })

  // The walk covers every block x row of every loaded region, which on a
  // fine-grained multiz is over a million pairs. It used to be keyed on
  // `renderBlocks`, whose `screenStartPx` moves on every pan tick, so the
  // memo missed on every frame of a pan and re-ranked all of them to produce
  // the identical map. Kept observed by the autorun, because a MobX computed
  // read outside a reaction is not cached at all and would re-run either way.
  it('does not re-rank on a pan', () => {
    const { display, view } = createMafTestEnvironment().createDisplay({
      regions: [
        { assemblyName: 'volvox', start: 0, end: 100_000, refName: 'ctgA' },
      ],
    })
    display.colorByField('refNameRank')
    loadTwoRefNameBlocks(display)

    let latest = display.refNameRanks
    const dispose = autorun(() => {
      latest = display.refNameRanks
    })
    const before = latest
    view.horizontalScroll(500)
    expect(view.offsetPx).toBeGreaterThan(0)
    expect(latest).toBe(before)
    dispose()
  })
})
