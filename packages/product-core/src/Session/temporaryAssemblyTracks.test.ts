import { trackActionItems } from './TrackMenu.ts'
import { assertTrackConfOutlivesItsAssemblies } from './temporaryAssemblyTracks.ts'

import type { TrackConfigEntry } from '@jbrowse/core/configuration'
import type { BaseTrackConfig } from '@jbrowse/core/pluggableElementTypes'

// The predicate this check asks is `@jbrowse/core/util`'s, and its own cases are
// pinned beside it in `core/util/temporaryAssembly.test.ts`. What is here is the
// two things built on top: the report, and the menu.
const SESSION = {
  temporaryAssemblies: [{ name: 'der_chr3_1' }],
  assemblyManager: { getCanonicalAssemblyName: (name: string) => name },
}

function actionSession(overridden = false) {
  return {
    ...SESSION,
    editConfiguration: () => {},
    publishTrackConf: () => undefined,
    notify: () => {},
    deleteTrackConfWithUndo: () => {},
    isTrackOverride: () => overridden,
    resetTrackConfiguration: () => {},
    trackBasesById: new Map([[HG38.trackId, HG38]]),
    trackBaseById: (id: string) =>
      [HG38, HUB].find(({ trackId }) => trackId === id),
  }
}

const SEGMENTS = {
  trackId: 'derivative-segments-1',
  type: 'FeatureTrack',
  assemblyNames: ['der_chr3_1'],
}
const HG38 = {
  trackId: 'my-genes',
  type: 'FeatureTrack',
  assemblyNames: ['hg38'],
}

const HUB = { ...HG38, trackId: 'hub-genes' }

test('the contract check names the destination and the fix', () => {
  assertTrackConfOutlivesItsAssemblies(SESSION, SEGMENTS, 'jbrowse.tracks')
  const [report, ...rest] = takeContractReports()
  expect(rest).toEqual([])
  expect(report).toContain('[jbrowse session contract]')
  expect(report).toContain('jbrowse.tracks')
  expect(report).toContain('derivative-segments-1')
  expect(report).toContain('inlineConf')
  expect(report).toContain('ADR-084')
})

test('the contract check stays quiet on a permanent assembly', () => {
  assertTrackConfOutlivesItsAssemblies(SESSION, HG38, 'jbrowse.tracks')
  expect(takeContractReports()).toEqual([])
})

// The bug the check found. "Copy track" stamps a fresh trackId onto a snapshot
// and hands it to `publishTrackConf`, which for an admin writes into the
// config.json every visitor is served — so a copy of a track on a synthetic
// assembly published one dead entry per click, naming an assembly that never
// existed outside the one session.
describe('the copy actions on a temporary-assembly track', () => {
  function items(config: object) {
    return trackActionItems({
      session: actionSession(),
      config: config as BaseTrackConfig,
      view: { showTrack: () => {}, launchTrack: async () => {} },
      canEdit: true,
      makeCopy: () => ({ trackId: 'copy' }),
    })
  }
  const labelled = (config: object, label: string) =>
    items(config).find(i => 'label' in i && i.label === label)

  test('are offered on a permanent assembly', () => {
    expect(labelled(HG38, 'Copy track')).toHaveProperty('disabled', false)
    expect(labelled(HG38, 'Copy and open track')).toHaveProperty(
      'disabled',
      false,
    )
  })

  test('are refused on a temporary one', () => {
    expect(labelled(SEGMENTS, 'Copy track')).toHaveProperty('disabled', true)
    expect(labelled(SEGMENTS, 'Copy and open track')).toHaveProperty(
      'disabled',
      true,
    )
  })

  // Greying a row tells nobody anything, and a synteny band looks like any other
  // track — so the refusal has to be readable, not merely enforced.
  test('say why, in a tooltip a disabled row can show', () => {
    for (const label of ['Copy track', 'Copy and open track']) {
      expect(labelled(SEGMENTS, label)).toHaveProperty(
        'disabledHelpText',
        expect.stringContaining('synthesized'),
      )
    }
  })

  test('carry no tooltip when they are offered', () => {
    for (const label of ['Copy track', 'Copy and open track']) {
      expect(labelled(HG38, label)).toHaveProperty(
        'disabledHelpText',
        undefined,
      )
    }
  })

  test('leave Settings and Delete alone', () => {
    expect(labelled(SEGMENTS, 'Settings')).toBeTruthy()
    expect(labelled(SEGMENTS, 'Delete track')).toHaveProperty('disabled', false)
  })
})

describe('Delete track', () => {
  function deleteRow(config: TrackConfigEntry, canEdit: boolean) {
    return trackActionItems({
      session: actionSession(),
      config,
      canEdit,
      makeCopy: () => ({ trackId: 'copy' }),
    }).find(i => 'label' in i && i.label === 'Delete track')
  }

  test('says why it is refused on a reference sequence track', () => {
    expect(
      deleteRow({ ...HG38, type: 'ReferenceSequenceTrack' }, true),
    ).toMatchObject({
      disabled: true,
      disabledHelpText: expect.stringContaining('reference sequence'),
    })
  })

  test('says why it is refused without edit rights', () => {
    expect(deleteRow(HG38, false)).toMatchObject({
      disabled: true,
      disabledHelpText: expect.stringContaining('admin'),
    })
  })

  test('is not offered on a hub track, which the hub goes on listing', () => {
    expect(deleteRow(HUB, true)).toBeUndefined()
  })

  test('carries no tooltip when it is offered', () => {
    expect(deleteRow(HG38, true)).toHaveProperty('disabledHelpText', undefined)
  })
})

describe('a track with session edits over its base', () => {
  function labels(canEdit: boolean) {
    return trackActionItems({
      session: actionSession(true),
      config: HG38,
      canEdit,
      makeCopy: () => ({ trackId: 'copy' }),
    }).map(i => ('label' in i ? i.label : undefined))
  }

  test('offers a reset beside Delete to an editor', () => {
    expect(labels(true)).toContain('Reset track settings')
    expect(labels(true)).toContain('Delete track')
  })

  test('offers the reset in place of Delete to anyone else', () => {
    expect(labels(false)).toContain('Reset track settings')
    expect(labels(false)).not.toContain('Delete track')
  })

  test('resets that track', () => {
    const resetTrackConfiguration = jest.fn()
    const reset = trackActionItems({
      session: { ...actionSession(true), resetTrackConfiguration },
      config: HG38,
      canEdit: false,
      makeCopy: () => ({ trackId: 'copy' }),
    }).find(i => 'label' in i && i.label === 'Reset track settings')
    if (reset && 'onClick' in reset) {
      reset.onClick()
    }
    expect(resetTrackConfiguration).toHaveBeenCalledWith('my-genes')
  })
})

test('Copy track says where the copy went, and only when it was made', () => {
  const copy = (published: unknown) => {
    const notify = jest.fn()
    const item = trackActionItems({
      session: {
        ...actionSession(),
        publishTrackConf: () => published,
        notify,
      },
      config: HG38,
      canEdit: true,
      makeCopy: () => ({ trackId: 'copy', name: 'Genes (copy)' }),
    }).find(i => 'label' in i && i.label === 'Copy track')
    if (item && 'onClick' in item) {
      item.onClick()
    }
    return notify.mock.calls
  }
  expect(copy({})).toEqual([
    ['Copied to "Genes (copy)" in the track selector', 'info'],
  ])
  expect(copy(undefined)).toEqual([])
})
