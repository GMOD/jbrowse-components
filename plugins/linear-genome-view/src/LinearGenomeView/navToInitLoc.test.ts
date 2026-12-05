import { navToInitLoc } from './afterAttach.ts'

import type { LinearGenomeViewModel } from './model.ts'
import type { NotificationSink } from '@jbrowse/core/util/types/services'

function sink() {
  const notified: [string, string | undefined][] = []
  return {
    notified,
    session: {
      notify: (message: string, level?: string) => {
        notified.push([message, level])
      },
      notifyError: (message: string) => {
        notified.push([message, 'error'])
      },
    } as unknown as NotificationSink,
  }
}

// A spec's loc naming a gene that hits several places opened the picker and
// left the row where it was, with nothing saying a choice was waiting
test('a loc that opens the search picker says which places it asks between', async () => {
  const { notified, session } = sink()
  const view = {
    searchPicker: undefined as LinearGenomeViewModel['searchPicker'],
    async navToLocString() {
      view.searchPicker = {
        query: 'TNNT3',
        assemblyName: 'hg38',
        rows: [
          { id: '1', label: 'TNNT3', location: 'chr11:1..2', trackName: '' },
          {
            id: '2',
            label: 'TNNT3',
            location: 'chr11_fix:3..4',
            trackName: '',
          },
        ],
        pick: async () => {},
      }
      return false
    },
  }
  await navToInitLoc(view, session, { loc: 'TNNT3', assembly: 'hg38' })
  expect(notified).toEqual([
    [
      '"TNNT3" names 2 places in hg38 (chr11:1..2, chr11_fix:3..4), so the view stays put until one is picked; a loc naming one goes straight there',
      'warning',
    ],
  ])
})

test('a loc that lands says nothing', async () => {
  const { notified, session } = sink()
  await navToInitLoc(
    { searchPicker: undefined, navToLocString: async () => true },
    session,
    { loc: 'chr1:1-100', assembly: 'hg38' },
  )
  expect(notified).toEqual([])
})
