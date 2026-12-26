import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import { ScoreScaleMixin } from './ScoreScaleMixin.ts'
import { autoscalePeers, autoscaleWith } from './autoscaleGroup.ts'
import { TEST_Y_PATHS, TestYConfig } from './yScaleDisplay.fixture.ts'

const Display = types
  .compose(
    ScoreScaleMixin(TEST_Y_PATHS),
    types.model({
      own: types.frozen<[number, number] | undefined>(),
      configuration: types.optional(TestYConfig, {}),
    }),
  )
  .views(self => ({
    get autoscaleRange() {
      return self.own
    },
  }))

const View = types
  .model({
    tracks: types.array(types.model({ displays: types.array(Display) })),
  })
  .views(() => ({
    get width() {
      return 800
    },
  }))
  .actions(() => ({ setWidth() {} }))

function view(
  ...displays: {
    own?: [number, number]
    group?: string
    max?: number
  }[]
) {
  return View.create({
    tracks: displays.map(({ own, group, max }) => ({
      displays: [
        {
          own,
          configuration: {
            encoding: { y: { scale: { share: group, domainMax: max } } },
          },
        },
      ],
    })),
  }).tracks.map(t => t.displays[0]!)
}

test('tracks naming one group autoscale to the span of all their data', () => {
  const [a, b, c] = view(
    { own: [0, 10], group: 'depth' },
    { own: [5, 40], group: 'depth' },
    { own: [0, 100] },
  )
  expect(a!.autoscaledDomain).toEqual([0, 40])
  expect(b!.autoscaledDomain).toEqual([0, 40])
  expect(c!.autoscaledDomain).toEqual([0, 100])
})

test("a pinned end stays the pinning track's, and the group unions ranges, not domains", () => {
  const [a, b] = view(
    { own: [0, 10], group: 'depth', max: 20 },
    { own: [5, 40], group: 'depth' },
  )
  expect(a!.autoscaledDomain).toEqual([0, 20])
  expect(b!.autoscaledDomain).toEqual([0, 40])
})

test('a track with nothing of its own to scale takes no domain from its group', () => {
  const [a, b] = view({ group: 'depth' }, { own: [5, 40], group: 'depth' })
  expect(a!.autoscaledDomain).toBeUndefined()
  expect(b!.autoscaledDomain).toEqual([0, 40])
})

test('two groups stay apart', () => {
  const [a, b] = view(
    { own: [0, 10], group: 'depth' },
    { own: [5, 40], group: 'signal' },
  )
  expect(a!.autoscaledDomain).toEqual([0, 10])
  expect(b!.autoscaledDomain).toEqual([0, 40])
})

function peer(autoscaleGroup?: string) {
  const p = {
    autoscaleGroup,
    autoscaleRange: undefined,
    setAutoscaleGroup(group?: string) {
      p.autoscaleGroup = group
    },
  }
  return p
}

test('ticking tracks with no group names one no track in the view holds', () => {
  const self = peer()
  const [a, b, c] = [peer(), peer('group1'), peer()]
  autoscaleWith(self, [a, b, c], new Set([a]))
  expect([self, a, b, c].map(p => p.autoscaleGroup)).toEqual([
    'group2',
    'group2',
    'group1',
    undefined,
  ])
})

test('re-ticking keeps the group, and an unticked member leaves it', () => {
  const self = peer('depth')
  const [a, b] = [peer('depth'), peer('depth')]
  autoscaleWith(self, [a, b], new Set([a]))
  expect([self, a, b].map(p => p.autoscaleGroup)).toEqual([
    'depth',
    'depth',
    undefined,
  ])
})

test('ticking nobody takes this track out and leaves the rest together', () => {
  const self = peer('depth')
  const [a, b] = [peer('depth'), peer('depth')]
  autoscaleWith(self, [a, b], new Set())
  expect([self, a, b].map(p => p.autoscaleGroup)).toEqual([
    undefined,
    'depth',
    'depth',
  ])
})

test("a track joins a ticked track's group where it has none", () => {
  const self = peer()
  const [a, b] = [peer('depth'), peer('depth')]
  autoscaleWith(self, [a, b], new Set([a]))
  expect([self, a, b].map(p => p.autoscaleGroup)).toEqual([
    'depth',
    'depth',
    'depth',
  ])
})

test('a display that plots no value is not offered to share an axis with', () => {
  const Peer = types
    .model({ valued: types.maybe(types.boolean) })
    .views(self => ({
      get autoscaleGroup() {
        return undefined
      },
      get autoscaleRange() {
        return undefined
      },
      get hasValueAxis() {
        return self.valued
      },
    }))
    .actions(() => ({ setAutoscaleGroup() {} }))
  const Track = types.model({
    id: types.string,
    configuration: ConfigurationSchema('Track', {
      trackId: { type: 'string', defaultValue: 'x' },
      name: { type: 'string', defaultValue: '' },
    }),
    displays: types.array(Peer),
  })
  const { tracks } = types
    .model({ tracks: types.array(Track) })
    .views(() => ({
      get width() {
        return 800
      },
    }))
    .actions(() => ({ setWidth() {} }))
    .create({
      tracks: [
        { id: 'a', displays: [{ valued: true }] },
        { id: 'painting', displays: [{ valued: false }] },
        { id: 'wiggle', displays: [{}] },
      ],
    })
  expect(autoscalePeers(tracks[0]!.displays[0]!).map(p => p.key)).toEqual([
    'wiggle',
  ])
})

test('a new group skips the name of one held by a display left off the list', () => {
  const [self, peer, hidden] = view({}, {}, { group: 'group1' })
  autoscaleWith(self!, [peer!], new Set([peer!]))
  expect([self, peer, hidden].map(d => d!.autoscaleGroup)).toEqual([
    'group2',
    'group2',
    'group1',
  ])
})
