import { types } from '@jbrowse/mobx-state-tree'

import KeyedFetchMixin from './KeyedFetchMixin.ts'

import type { FetchKey } from './KeyedFetchMixin.ts'

const Display = types
  .compose('TestKeyedDisplay', KeyedFetchMixin(), types.model({}))
  .volatile(() => ({
    region: 'chr1',
    drawn: undefined as string | undefined,
  }))
  .views(self => ({
    get viewSignature() {
      return self.region
    },
  }))
  .actions(self => ({
    show(region: string) {
      self.region = region
    },
    land(key: FetchKey) {
      self.commitFetchResult(() => {
        self.drawn = key.view
      }, key)
    },
  }))

function holding(region: string) {
  const display = Display.create({})
  display.show(region)
  display.land(display.currentFetchKey!)
  return display
}

test('a fetch the view came back from does not replace what it holds', () => {
  const display = holding('chr1')
  display.show('chr2')
  const elsewhere = display.currentFetchKey!
  display.show('chr1')
  display.land(elsewhere)
  expect(display.drawn).toBe('chr1')
  expect(display.dataCurrent).toBe(true)
})

test('a fetch still lands where the view holds nothing for where it is', () => {
  const display = holding('chr1')
  display.show('chr2')
  const passed = display.currentFetchKey!
  display.show('chr3')
  display.land(passed)
  expect(display.drawn).toBe('chr2')
  expect(display.dataCurrent).toBe(false)
})

test('a reload takes the answer to its own key', () => {
  const display = holding('chr1')
  display.reload()
  display.land({ ...display.currentFetchKey!, view: 'chr1' })
  expect(display.dataCurrent).toBe(true)
})
