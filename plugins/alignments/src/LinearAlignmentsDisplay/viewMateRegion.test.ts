import { adapterRefName } from '@jbrowse/core/util'

import { viewMateRegionInCurrentView } from './viewMateRegion.ts'

import type { MateFields } from '../shared/mateFeature.ts'
import type { AlignmentsUnit } from './constants.ts'
import type { Region } from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

const CONTIGS = [
  { refName: 'ctgA', start: 0, end: 50_000 },
  { refName: 'ctgB', start: 0, end: 50_000 },
]

// The BAM's spelling of ctgB. A mate refName arrives in the file's namespace,
// so anything the UI says about it has to name the canonical contig instead.
const ALIASES = new Map([['B', 'ctgB']])

// A view that records what it was asked to display, plus the assembly
// `clampToContig` reads bounds from.
function makeView() {
  const displayed: Region[][] = []
  const notifications: string[] = []
  const undos: (() => void)[] = []
  const view = {
    assemblyNames: ['volvox'],
    displayedRegions: [] as Region[],
    windowWidthBp: 1000,
    windowStartBp: 0,
    setDisplayedRegions(regions: Region[]) {
      displayed.push(regions)
      view.displayedRegions = regions
    },
    showRegions(regions: Region[]) {
      view.setDisplayedRegions(regions)
    },
    fitAllRegions() {},
    setWindow() {},
    session: {
      notify(
        message: string,
        _level: string,
        action?: { onClick: () => void },
      ) {
        notifications.push(message)
        if (action) {
          undos.push(action.onClick)
        }
      },
      assemblyManager: {
        get: () => ({
          name: 'volvox',
          getCanonicalRefName2: (refName: string) =>
            ALIASES.get(refName) ?? refName,
          regions: CONTIGS,
          getRegionForRefName: (r: string) =>
            CONTIGS.find(c => c.refName === r),
        }),
      },
    },
  }
  return { view, displayed, notifications, undos }
}

function makeDisplay(unit: AlignmentsUnit = 'read') {
  const modes: AlignmentsUnit[] = []
  return {
    modes,
    display: {
      get unit() {
        return modes.at(-1) ?? unit
      },
      setUnit(next: AlignmentsUnit) {
        modes.push(next)
      },
    },
  }
}

// getSession walks up the MST tree, which a plain object has none of, so the
// harness hangs the session off the view and the module reads it back.
jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: (node: { session: unknown }) => node.session,
  viewAssemblyNameFor: () => 'volvox',
  getNotificationSink: (node: { session: unknown }) => node.session,
  getDialogHost: (node: { session: unknown }) => node.session,
}))

function mate({
  nextRef = 'ctgA',
  ...over
}: Partial<Omit<MateFields, 'nextRef'>> & { nextRef?: string } = {}) {
  return {
    uniqueId: 'read1',
    refName: 'ctgA',
    start: 1000,
    end: 1150,
    strand: 1,
    nextRef: adapterRefName(nextRef),
    nextPos: 1100,
    mateStrand: -1,
    ...over,
  }
}

function run(m: MateFields, unit: AlignmentsUnit = 'read') {
  const { view, displayed, notifications, undos } = makeView()
  const { display, modes } = makeDisplay(unit)
  viewMateRegionInCurrentView({
    view: view as unknown as LinearGenomeViewModel,
    display,
    mate: m,
  })
  return { regions: displayed[0], notifications, undos, modes, view }
}

function show(m: MateFields) {
  return run(m).regions!
}

// The commonest case by far, and the one this used to get wrong: each locus is
// padded by a read length, so for a normal insert the two windows overlap and
// the same reads were drawn twice with a region boundary through the middle of
// the pair.
test('a proper pair shows one region, not the same locus twice', () => {
  const regions = show(mate())
  expect(regions).toHaveLength(1)
  expect(regions[0]).toMatchObject({
    refName: 'ctgA',
    start: 850,
    end: 1400,
  })
})

// What the feature is actually for: far enough apart that two windows say
// something the one merged window would not.
test('a distant mate on the same contig stays two regions', () => {
  const regions = show(mate({ nextPos: 40_000 }))
  expect(regions).toHaveLength(2)
  expect(regions[0]).toMatchObject({ refName: 'ctgA', start: 850, end: 1300 })
  expect(regions[1]).toMatchObject({
    refName: 'ctgA',
    start: 39_850,
    end: 40_300,
  })
})

test('an inter-chromosomal mate stays two regions', () => {
  const regions = show(mate({ nextRef: 'ctgB', nextPos: 1100 }))
  expect(regions).toHaveLength(2)
  expect(regions.map(r => r.refName)).toEqual(['ctgA', 'ctgB'])
})

// Two regions show two lone reads unless the layout joins them, which is the
// same switch the split-alignment action makes.
test('enters chain layout so the pair arrives joined, and Undo leaves it again', () => {
  const { modes, undos, view } = run(mate({ nextRef: 'ctgB', nextPos: 1100 }))
  expect(modes).toEqual(['chain'])
  undos[0]!()
  expect(modes).toEqual(['chain', 'read'])
  expect(view.displayedRegions).toEqual([])
})

test('leaves chain layout alone when it was already on', () => {
  const { modes, undos } = run(mate(), 'chain')
  expect(modes).toEqual([])
  undos[0]!()
  expect(modes).toEqual([])
})

// Abutting rather than overlapping still merges: a boundary drawn exactly
// between two touching windows is the same visual seam for no reason.
test('windows that merely touch merge too', () => {
  const regions = show(mate({ start: 1000, end: 1100, nextPos: 1300 }))
  expect(regions).toHaveLength(1)
  expect(regions[0]).toMatchObject({ start: 900, end: 1500 })
})

// The clamp is what keeps a padded window inside the contig; merging must not
// reintroduce coordinates outside it.
test('the merged region stays inside the assembly bounds', () => {
  const regions = show(mate({ start: 10, end: 60, nextPos: 30 }))
  expect(regions).toHaveLength(1)
  expect(regions[0]!.start).toBe(0)
})

// The reason this routes through clampToContig at all. A BAM aligned against a
// longer assembly than the FASTA in use puts a mate past the end of its contig,
// and the one-sided clamp this used to write returned end < start there — which
// setDisplayedRegions accepts and every sum of region lengths then subtracts.
test('a mate past the end of its contig is dropped, not inverted', () => {
  const { regions } = run(mate({ nextPos: 80_000 }))

  expect(regions).toHaveLength(1)
  expect(regions![0]).toMatchObject({ refName: 'ctgA', start: 850, end: 1300 })
  expect(regions!.every(r => r.end > r.start)).toBe(true)
})

// One region is also what a proper pair merges to, so the view cannot show that
// the mate went missing and the message has to.
test('says so when the mate is the half that was dropped', () => {
  const { notifications } = run(mate({ nextRef: 'ctgB', nextPos: 80_000 }))

  expect(notifications).toEqual([
    'Showing this read only — its mate lies past the end of ctgB',
  ])
})

// An hs38DH BAM against an assembly listing only the primary contigs. The
// assembly cannot render the mate's contig at all, and clampToContig hands an
// unknown refName straight back — so nothing but this check stops
// setDisplayedRegions being given a region the view has no bounds for.
test('does not navigate to a mate on a contig the assembly does not list', () => {
  const { regions, notifications } = run(
    mate({ nextRef: 'chrUn_KI270302v1', nextPos: 1100 }),
  )

  expect(regions).toHaveLength(1)
  expect(regions![0]).toMatchObject({ refName: 'ctgA' })
  expect(notifications).toEqual([
    'Showing this read only — its mate is on chrUn_KI270302v1, which volvox does not have',
  ])
})

test('an aliased mate refName navigates to the canonical contig', () => {
  const regions = show(mate({ nextRef: 'B', nextPos: 1100 }))

  expect(regions.map(r => r.refName)).toEqual(['ctgA', 'ctgB'])
})

test('the dropped-mate message names the canonical contig, not the file’s', () => {
  const { notifications } = run(mate({ nextRef: 'B', nextPos: 80_000 }))

  expect(notifications).toEqual([
    'Showing this read only — its mate lies past the end of ctgB',
  ])
})

test('warns and displays nothing when neither locus lands on a contig', () => {
  const { regions, notifications } = run(
    mate({ start: 80_000, end: 80_150, nextPos: 90_000 }),
  )

  expect(regions).toBeUndefined()
  expect(notifications).toEqual([
    'Neither this read nor its mate lands inside a contig of volvox',
  ])
})
