import { getSnapshot } from '@jbrowse/mobx-state-tree'

import {
  buildCollapsedViewSnapshot,
  collapsedRegionsFor,
  seedSoloInTracks,
} from './CollapseIntronsDialog/util.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { Feature } from '@jbrowse/core/util'

function feat(fields: Record<string, unknown>): Feature {
  return { get: (k: string) => fields[k] } as unknown as Feature
}

interface PersistenceSnapshot {
  soloFeatureIds?: string[]
  soloApplied?: boolean
  hiddenFeatureIds?: string[]
  pinnedFeatureIds?: string[]
}

const transcripts = [
  feat({
    refName: 'ctgA',
    name: 'myGene',
    subfeatures: [
      feat({ type: 'exon', start: 0, end: 100 }),
      feat({ type: 'exon', start: 5000, end: 5100 }),
    ],
  }),
]

const CONTIGS = [{ refName: 'ctgA', start: 0, end: 50_000 }]

const assembly = {
  name: 'volvox',
  getCanonicalRefName2: (r: string) => r,
  regions: CONTIGS,
  getRegionForRefName: (r: string) => CONTIGS.find(c => c.refName === r),
} as unknown as Assembly

describe('solo/hidden declarative persistence', () => {
  it('a snapshot-seeded display hydrates already isolated', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({
      soloFeatureIds: ['gene1'],
      soloApplied: true,
    })

    expect(display.soloApplied).toBe(true)
    expect([...display.soloFeatureIdSet]).toEqual(['gene1'])
    expect(display.rpcProps().soloFeatureIds).toEqual(['gene1'])
  })

  it('collected-but-unapplied solo does not isolate (soloApplied gate)', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ soloFeatureIds: ['gene1'] })

    expect(display.soloApplied).toBe(false)
    expect(display.rpcProps().soloFeatureIds).toBeUndefined()
  })

  it('a snapshot-seeded hidden set reaches the worker immediately', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ hiddenFeatureIds: ['gene2'] })

    expect([...display.hiddenFeatureIds]).toEqual(['gene2'])
    expect(display.rpcProps().hiddenFeatureIds).toEqual(['gene2'])
  })

  it('stripDefault omits the feature-id props from an at-default snapshot', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const snap = getSnapshot<PersistenceSnapshot>(display)

    expect(snap.soloFeatureIds).toBeUndefined()
    expect(snap.soloApplied).toBeUndefined()
    expect(snap.hiddenFeatureIds).toBeUndefined()
    expect(snap.pinnedFeatureIds).toBeUndefined()
  })

  it('stripDefault preserves seeded values through a snapshot round-trip', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({
      soloFeatureIds: ['gene1'],
      soloApplied: true,
      hiddenFeatureIds: ['gene2'],
    })
    const snap = getSnapshot<PersistenceSnapshot>(display)

    expect(snap.soloFeatureIds).toEqual(['gene1'])
    expect(snap.soloApplied).toBe(true)
    expect(snap.hiddenFeatureIds).toEqual(['gene2'])
  })

  it('a persisted snapshot re-hydrates into a fresh display (refresh survival)', () => {
    const { display } = createTestEnvironment().createDisplay({
      soloFeatureIds: ['gene1'],
      soloApplied: true,
      hiddenFeatureIds: ['gene2'],
      pinnedFeatureIds: ['gene3'],
    })
    const snap = getSnapshot<PersistenceSnapshot>(display)

    const { display: reloaded } = createTestEnvironment().createDisplay({
      soloFeatureIds: snap.soloFeatureIds,
      soloApplied: snap.soloApplied,
      hiddenFeatureIds: snap.hiddenFeatureIds,
      pinnedFeatureIds: snap.pinnedFeatureIds,
    })

    expect(reloaded.rpcProps().soloFeatureIds).toEqual(['gene1'])
    expect(reloaded.rpcProps().hiddenFeatureIds).toEqual(['gene2'])
    expect([...reloaded.pinnedFeatureIdSet]).toEqual(['gene3'])
  })

  // 5.0.0-rc.2 stored the id of whichever piece of a gene cut at a circular
  // origin was clicked.
  describe.each([
    ['soloFeatureIds', 'toggleSoloFeature'],
    ['expandedGeneIds', 'toggleExpandedGene'],
  ] as const)('a stored %s naming the piece past an origin', (list, toggle) => {
    it.each([[['g-origin']], [['g', 'g-origin']]])(
      '%j loads as the gene, and toggles off and on',
      ids => {
        const { createDisplay } = createTestEnvironment()
        const { display } = createDisplay({ [list]: ids })
        expect([...display[list]]).toEqual(['g'])
        display[toggle]('g-origin')
        expect([...display[list]]).toEqual([])
        display[toggle]('g-origin')
        expect([...display[list]]).toEqual(['g'])
      },
    )
  })

  it('a stored hidden piece past an origin loads as the gene', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({
      hiddenFeatureIds: ['g', 'g-origin', 'h'],
    })
    expect(display.rpcProps().hiddenFeatureIds).toEqual(['g', 'h'])
    expect(display.hiddenFeatureCount).toBe(2)
  })

  it('a stored expansion of the piece past an origin reaches the worker as the gene', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay({ expandedGeneIds: ['g-origin'] })
    display.setTranscriptMode('representative')
    expect(display.zoomFetchArgs().expandedGeneIds).toEqual(['g'])
    expect([...display.expandedGeneIdSet]).toEqual(['g', 'g-origin'])
  })

  it('runtime actions still drive the persistent props', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    display.soloFeature('gene3')
    expect(display.soloApplied).toBe(true)
    expect(display.rpcProps().soloFeatureIds).toEqual(['gene3'])

    display.clearSolo()
    expect(display.soloApplied).toBe(false)
    expect(display.rpcProps().soloFeatureIds).toBeUndefined()
  })
})

describe('seedSoloInTracks', () => {
  it('injects solo onto the solo-capable display of the matching track', () => {
    const { createDisplay } = createTestEnvironment()
    const { view } = createDisplay()
    const snap = getSnapshot<{
      tracks: { id: string; displays: { id: string }[] }[]
    }>(view)

    const seeded = seedSoloInTracks(snap.tracks, view, 'test_track', 'gene1')

    const display = seeded[0]!.displays[0]! as Record<string, unknown>
    expect(display.soloFeatureIds).toEqual(['gene1'])
    expect(display.soloApplied).toBe(true)
  })

  it('returns tracks unchanged when the trackId does not match', () => {
    const { createDisplay } = createTestEnvironment()
    const { view } = createDisplay()
    const snap = getSnapshot<{
      tracks: { id: string; displays: { id: string }[] }[]
    }>(view)

    const seeded = seedSoloInTracks(snap.tracks, view, 'no_such_track', 'gene1')

    const display = seeded[0]!.displays[0]! as Record<string, unknown>
    expect(display.soloFeatureIds).toBeUndefined()
    expect(display.soloApplied).toBeUndefined()
  })
})

describe('buildCollapsedViewSnapshot', () => {
  function args(soloFeatureId?: string) {
    const { view } = createTestEnvironment().createDisplay()
    const result = collapsedRegionsFor({
      transcripts,
      assembly,
      padding: 20,
      flip: false,
    })
    if ('error' in result) {
      throw new Error(result.error)
    }
    return {
      view,
      regions: result.regions,
      trackId: 'test_track',
      soloFeatureId,
      expandFeatureId: undefined,
      label: 'myGene',
    }
  }

  it('builds merged regions and the window framing them', () => {
    const snap = buildCollapsedViewSnapshot(args())

    expect(snap.displayedRegions).toHaveLength(2)
    expect(snap.displayedRegions[0]).toMatchObject({ refName: 'ctgA' })
    expect(snap.windowWidthBp).toBeGreaterThan(0)
    expect(snap.displayName).toBe('myGene (introns collapsed)')
  })

  it('strips track/display ids so the snapshot re-adds without collision', () => {
    const snap = buildCollapsedViewSnapshot(args()) as unknown as {
      tracks: { id?: string; displays: { id?: string }[] }[]
    }

    expect(snap.tracks[0]!.id).toBeUndefined()
    expect(snap.tracks[0]!.displays[0]!.id).toBeUndefined()
  })

  it('seeds the display solo when a feature is requested', () => {
    const snap = buildCollapsedViewSnapshot(args('geneX')) as unknown as {
      tracks: { displays: Record<string, unknown>[] }[]
    }

    expect(snap.tracks[0]!.displays[0]!.soloFeatureIds).toEqual(['geneX'])
    expect(snap.tracks[0]!.displays[0]!.soloApplied).toBe(true)
  })

  it('leaves the display un-soloed when no feature is requested', () => {
    const snap = buildCollapsedViewSnapshot(args()) as unknown as {
      tracks: { displays: Record<string, unknown>[] }[]
    }

    expect(snap.tracks[0]!.displays[0]!.soloFeatureIds).toBeUndefined()
    expect(snap.tracks[0]!.displays[0]!.soloApplied).toBeUndefined()
  })
})
