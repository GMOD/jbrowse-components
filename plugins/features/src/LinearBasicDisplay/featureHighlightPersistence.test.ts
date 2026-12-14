import { clickMenuItem, hasMenuItem } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import {
  makeFeatureData,
  makeFlatbushItem,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { resetUnresolvedHighlightWarnings } from './featureHighlight.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { FeatureHighlight } from './featureHighlight.ts'

const brca1: FeatureHighlight = {
  refName: 'ctgA',
  start: 1000,
  end: 2000,
  name: 'BRCA1',
}

const ctgA = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10_000 }

type Display = ReturnType<
  ReturnType<typeof createTestEnvironment>['createDisplay']
>['display']

function loadFeature(
  display: Display,
  item: { featureId: string; startBp: number; endBp: number; name?: string },
) {
  display.setRpcData(
    0,
    makeFeatureData({ flatbushItems: [makeFlatbushItem(item)] }),
    ctgA,
  )
}

function loadGeneWithTranscript(display: Display) {
  display.setRpcData(
    0,
    makeFeatureData({
      flatbushItems: [
        makeFlatbushItem({ featureId: 'gene-1', startBp: 0, endBp: 3000 }),
      ],
      subfeatureInfos: [
        {
          kind: 'subfeature',
          featureId: 'transcript-1',
          type: 'mRNA',
          startBp: 1000,
          endBp: 2000,
          topPx: 0,
          bottomPx: 10,
          parentFeatureId: 'gene-1',
          displayLabel: 'BRCA1',
        },
      ],
    }),
    ctgA,
  )
}

describe('feature highlight declarative persistence', () => {
  it('setFeatureHighlights stores the request', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    display.setFeatureHighlights([brca1])
    expect(getSnapshot(display.featureHighlights)).toEqual([brca1])
  })

  it('a snapshot-seeded display hydrates with the highlight', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    expect(getSnapshot(display.featureHighlights)).toEqual([brca1])
  })

  it('setFeatureHighlights replaces rather than accumulates', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    const tp53: FeatureHighlight = {
      refName: 'ctgA',
      start: 5000,
      end: 6000,
      name: 'TP53',
    }
    display.setFeatureHighlights([tp53])
    expect(getSnapshot(display.featureHighlights)).toEqual([tp53])
  })

  it('clearFeatureHighlights empties the set', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    display.clearFeatureHighlights()
    expect(display.featureHighlights.length).toBe(0)
  })

  it('offers a track-menu clear only while something is highlighted', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const labels = () =>
      display.trackMenuItems().map(m => ('label' in m ? String(m.label) : ''))

    expect(labels()).not.toContain('Clear 1 highlight')

    display.setFeatureHighlights([brca1])
    expect(hasMenuItem(display.trackMenuItems(), 'Clear 1 highlight')).toBe(
      true,
    )

    clickMenuItem(display.trackMenuItems(), 'Clear 1 highlight')
    expect(display.featureHighlights.length).toBe(0)
    expect(labels().some(l => l.startsWith('Clear'))).toBe(false)
  })

  it('stripDefault omits featureHighlights from an at-default snapshot', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const snap = getSnapshot(display)

    expect(snap).not.toHaveProperty('featureHighlights')
  })

  it('with no rendered features, nothing resolves as highlighted', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    expect([...display.highlightedFeatureIdSet]).toEqual([])
  })

  it('resolves the highlight against raw data and pins it for layout', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    loadFeature(display, {
      featureId: 'feat-xyz',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })

    expect([...display.highlightedFeatureIdSet]).toEqual(['feat-xyz'])
    expect([...display.layoutPinnedFeatureIdSet]).toContain('feat-xyz')
  })

  it('resolves a spec highlight written with an aliased refName', () => {
    const { createDisplay } = createTestEnvironment()
    // 'chrA' is the testEnv assembly's alias for the canonical 'ctgA'.
    const { display } = createDisplay({
      featureHighlights: [{ ...brca1, refName: 'chrA' }],
    })

    loadFeature(display, {
      featureId: 'feat-xyz',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })

    expect([...display.highlightedFeatureIdSet]).toEqual(['feat-xyz'])
    expect([...display.layoutPinnedFeatureIdSet]).toContain('feat-xyz')
  })

  it('resolves an aliased name-only spec highlight', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({
      featureHighlights: [{ refName: 'chrA', name: 'BRCA1' }],
    })

    loadFeature(display, {
      featureId: 'feat-xyz',
      startBp: 4321,
      endBp: 5678,
      name: 'BRCA1',
    })

    expect([...display.highlightedFeatureIdSet]).toEqual(['feat-xyz'])
  })

  it('a non-matching rendered feature is neither highlighted nor pinned', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    loadFeature(display, {
      featureId: 'other',
      startBp: 5000,
      endBp: 6000,
      name: 'TP53',
    })

    expect(display.highlightedFeatureIdSet.size).toBe(0)
    expect(display.layoutPinnedFeatureIdSet).toBe(display.pinnedFeatureIdSet)
  })

  it('clearFeatureHighlights drops the pin so layout un-pins the feature', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })
    loadFeature(display, {
      featureId: 'feat-xyz',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })
    expect([...display.layoutPinnedFeatureIdSet]).toContain('feat-xyz')

    display.clearFeatureHighlights()
    expect(display.highlightedFeatureIdSet.size).toBe(0)
    expect(display.layoutPinnedFeatureIdSet).toBe(display.pinnedFeatureIdSet)
  })

  it('boxes a searched subfeature and pins its parent for layout', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    loadGeneWithTranscript(display)

    expect([...display.highlightedFeatureIdSet]).toEqual(['transcript-1'])
    expect([...display.layoutPinnedFeatureIdSet]).toEqual(['gene-1'])
  })

  it('boxes only the matched gene, not its subfeatures, on a gene search', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    display.setRpcData(
      0,
      makeFeatureData({
        flatbushItems: [
          makeFlatbushItem({
            featureId: 'gene-1',
            startBp: 1000,
            endBp: 2000,
            name: 'BRCA1',
          }),
        ],
        subfeatureInfos: [
          {
            kind: 'subfeature',
            featureId: 'transcript-1',
            type: 'mRNA',
            startBp: 1000,
            endBp: 2000,
            topPx: 0,
            bottomPx: 10,
            parentFeatureId: 'gene-1',
            displayLabel: 'BRCA1',
          },
        ],
      }),
      ctgA,
    )

    expect([...display.highlightedFeatureIdSet]).toEqual(['gene-1'])
  })

  it('addFeatureHighlightForItem accumulates rather than replacing', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })

    display.addFeatureHighlightForItem(
      { startBp: 5000, endBp: 6000, name: 'TP53', featureId: 'tp53-1' },
      'ctgA',
    )
    expect(getSnapshot(display.featureHighlights)).toEqual([
      brca1,
      {
        refName: 'ctgA',
        start: 5000,
        end: 6000,
        name: 'TP53',
        featureId: 'tp53-1',
      },
    ])
  })

  it('addFeatureHighlightForItem is idempotent for the same featureId', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    const target = {
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
      featureId: 'feat-1',
    }
    display.addFeatureHighlightForItem(target, 'ctgA')
    display.addFeatureHighlightForItem(target, 'ctgA')
    expect(display.featureHighlights.length).toBe(1)
  })

  it('boxes only the right-clicked feature, not a same-named overlapping one', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    display.setRpcData(
      0,
      makeFeatureData({
        flatbushItems: [
          makeFlatbushItem({
            featureId: 'copy-a',
            startBp: 1000,
            endBp: 2000,
            name: 'BRCA1',
          }),
          makeFlatbushItem({
            featureId: 'copy-b',
            startBp: 1000,
            endBp: 2000,
            name: 'BRCA1',
          }),
        ],
      }),
      ctgA,
    )

    display.addFeatureHighlightForItem(
      { startBp: 1000, endBp: 2000, name: 'BRCA1', featureId: 'copy-b' },
      'ctgA',
    )
    expect([...display.highlightedFeatureIdSet]).toEqual(['copy-b'])
  })

  it('right-click on a subfeature boxes the subfeature and moves nothing', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    loadGeneWithTranscript(display)

    display.addFeatureHighlightForItem(
      {
        startBp: 1000,
        endBp: 2000,
        name: 'BRCA1',
        featureId: 'transcript-1',
      },
      'ctgA',
    )
    expect([...display.highlightedFeatureIdSet]).toEqual(['transcript-1'])
    expect([...display.layoutPinnedFeatureIdSet]).toEqual([])
  })

  it('removeFeatureHighlightsForId drops a right-click highlight by its id', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    loadFeature(display, {
      featureId: 'feat-1',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })
    display.addFeatureHighlightForItem(
      { startBp: 1000, endBp: 2000, name: 'BRCA1', featureId: 'feat-1' },
      'ctgA',
    )
    expect([...display.highlightedFeatureIdSet]).toEqual(['feat-1'])

    display.removeFeatureHighlightsForId('feat-1')
    expect(display.featureHighlights.length).toBe(0)
  })

  it('removeFeatureHighlightsForId drops an exact manual highlight', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })
    loadFeature(display, {
      featureId: 'feat-1',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })

    display.removeFeatureHighlightsForId('feat-1')
    expect(display.featureHighlights.length).toBe(0)
  })

  it('removeFeatureHighlightsForId clears a search-drifted highlight by span', () => {
    const { createDisplay } = createTestEnvironment()
    const searchDrift: FeatureHighlight = {
      refName: 'ctgA',
      start: 1000,
      end: 2000,
      name: 'protein kinase',
    }
    const { display } = createDisplay({ featureHighlights: [searchDrift] })
    loadFeature(display, {
      featureId: 'feat-1',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })

    display.removeFeatureHighlightsForId('feat-1')
    expect(display.featureHighlights.length).toBe(0)
  })

  it('removeFeatureHighlightsForId leaves a highlight that boxes something else', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ featureHighlights: [brca1] })
    loadFeature(display, {
      featureId: 'feat-1',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })

    display.removeFeatureHighlightsForId('unrelated-feat')
    expect(getSnapshot(display.featureHighlights)).toEqual([brca1])
  })

  describe('unresolved-highlight warning', () => {
    beforeEach(() => {
      resetUnresolvedHighlightWarnings()
    })

    it('warns when data covering the highlight has nothing that matches', () => {
      const { createDisplay } = createTestEnvironment()
      const { display } = createDisplay({
        featureHighlights: [
          { refName: 'ctgA', start: 1000, end: 2007, name: 'NOT_A_GENE' },
        ],
      })
      loadFeature(display, {
        featureId: 'feat-1',
        startBp: 1000,
        endBp: 2000,
        name: 'BRCA1',
      })

      expect(display.highlightedFeatureIdSet.size).toBe(0)
      expect(console.warn).toHaveBeenCalledTimes(1)
    })

    it('stays silent for a right-click highlight whose feature stopped drawing', () => {
      const { createDisplay } = createTestEnvironment()
      const { display } = createDisplay()
      loadGeneWithTranscript(display)
      display.addFeatureHighlightForItem(
        {
          startBp: 1000,
          endBp: 2000,
          name: 'BRCA1',
          featureId: 'transcript-1',
        },
        'ctgA',
      )
      expect([...display.highlightedFeatureIdSet]).toEqual(['transcript-1'])

      loadFeature(display, {
        featureId: 'gene-1',
        startBp: 0,
        endBp: 3000,
      })

      expect(display.highlightedFeatureIdSet.size).toBe(0)
      expect(console.warn).not.toHaveBeenCalled()
    })

    it('stays silent once the view has navigated off the highlight', () => {
      const { createDisplay } = createTestEnvironment()
      const { display } = createDisplay({ featureHighlights: [brca1] })
      const elsewhere = { ...ctgA, start: 40_000, end: 45_000 }
      display.setRpcData(
        0,
        makeFeatureData({
          flatbushItems: [
            makeFlatbushItem({
              featureId: 'far-away',
              startBp: 41_000,
              endBp: 42_000,
            }),
          ],
        }),
        elsewhere,
      )

      expect(display.highlightedFeatureIdSet.size).toBe(0)
      expect(console.warn).not.toHaveBeenCalled()
    })
  })

  it('merges the highlight with existing user pins', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({
      featureHighlights: [brca1],
      pinnedFeatureIds: ['pinned-1'],
    })

    loadFeature(display, {
      featureId: 'feat-xyz',
      startBp: 1000,
      endBp: 2000,
      name: 'BRCA1',
    })

    expect([...display.layoutPinnedFeatureIdSet].sort()).toEqual([
      'feat-xyz',
      'pinned-1',
    ])
  })
})

describe('a highlight under the incremental layout', () => {
  const ctgB = { ...ctgA, refName: 'ctgB' }

  function regionOf(prefix: string) {
    return makeFeatureData({
      flatbushItems: Array.from({ length: 20 }, (_, i) =>
        makeFlatbushItem({
          featureId: `${prefix}${i}`,
          startBp: i * 100,
          endBp: i * 100 + 80,
          bottomPx: 10,
          featureHeightPx: 10,
        }),
      ),
    })
  }

  function setup() {
    const { createDisplay } = createTestEnvironment()
    const { display, view } = createDisplay({
      featureHighlights: [{ refName: 'ctgA', start: 300, end: 380 }],
    })
    view.setDisplayedRegions([ctgA, ctgB])
    const held = autorun(() => void display.laidOutDataMap)
    display.setRpcData(0, regionOf('a'), ctgA)
    return { display, held }
  }

  it('leaves the highlighted region laid out as it was when another arrives', () => {
    const { display, held } = setup()
    const pinned = display.layoutPinnedFeatureIdSet
    const laid = display.laidOutDataMap.get(0)
    expect([...pinned]).toEqual(['a3'])

    display.setRpcData(1, regionOf('b'), ctgB)

    expect(display.laidOutDataMap.size).toBe(2)
    expect(display.layoutPinnedFeatureIdSet).toBe(pinned)
    expect(display.laidOutDataMap.get(0)).toBe(laid)
    held()
  })

  it('re-lays out once the highlight pins another feature', () => {
    const { display, held } = setup()
    const laid = display.laidOutDataMap.get(0)

    display.setFeatureHighlights([{ refName: 'ctgA', start: 500, end: 580 }])

    expect([...display.layoutPinnedFeatureIdSet]).toEqual(['a5'])
    expect(display.laidOutDataMap.get(0)).not.toBe(laid)
    held()
  })
})
