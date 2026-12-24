import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { types } from '@jbrowse/mobx-state-tree'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import ClusterManualTab from './ClusterManualTab.tsx'

import type { ClusterMatrix } from '../clusterMatrix.ts'
import type { ClusterDialogProps } from './types.ts'

// the stand-in display sits under no track
jest.mock('@jbrowse/display-kit/foundationView', () => ({
  ...jest.requireActual('@jbrowse/display-kit/foundationView'),
  onTrackAssembly: () => () => true,
}))

// `isViewModel` duck-types on `width` + `setWidth`, so a containing view this
// small is enough for `getContainingView` — the tab reads only the region key
// off it.
const View = types
  .model('MockView', { id: types.optional(types.identifier, 'view1') })
  .volatile(() => ({ width: 800, bpPerPx: 1, initialized: true }))
  .views(() => ({
    get dynamicBlocks() {
      return { contentBlocks: [{ refName: 'ctgA', start: 0.6, end: 99.5 }] }
    },
  }))
  .actions(self => ({
    setWidth(n: number) {
      self.width = n
    },
  }))

const rowsAB = [{ name: 'a' }, { name: 'b' }]

const Display = types.model('Display', {}).volatile(() => ({
  shownRows: rowsAB,
  arrangedRows: rowsAB,
  setRowOrder: jest.fn<undefined, [{ name: string }[]]>(),
}))

// The root stands in for the session: `resolveClusterRunArgs` reaches the RPC
// host through `isSessionServices`, which duck-types on `rpcManager` and
// `configuration`, and the session id through the `rpcSessionId` walk.
const Root = types
  .model('Root', {
    view: types.optional(
      types.compose(
        'ViewWithDisplay',
        View,
        types.model({
          display: types.optional(Display, {}),
        }),
      ),
      {},
    ),
  })
  .volatile(() => ({
    rpcManager: {},
    configuration: {},
    rpcSessionId: 'session',
  }))

function setup(
  fetchMatrix: ClusterDialogProps<{ name: string }>['fetchMatrix'],
) {
  const root = Root.create({})
  const display = root.view.display
  const rendered = render(
    <ClusterManualTab
      model={display}
      handleClose={() => {}}
      title="Cluster"
      canRun
      run={async () => {}}
      matrixLabel="genotype matrix"
      tsvFilename="genotypes.tsv"
      matrixKey={['genotypeMatrix']}
      fetchMatrix={fetchMatrix}
    >
      {null}
    </ClusterManualTab>,
  )
  return { ...rendered, display }
}

// The manual tab does the SAME work as the auto tab — fetch the region, build
// the matrix — and only the clustering step differs. A `fetchMatrix` declared
// `() => Promise<ClusterMatrix>` still satisfies `useFetch` (its trailing
// `signal`/`statusCallback` are positional, so a zero-parameter fetcher is
// assignable and never sees them), and loses cancel and progress on this tab
// alone.
describe('ClusterManualTab forwards the fetch handles it is given', () => {
  // Closing the dialog is the cancel — `useFetch` aborts the signal it created on
  // unmount, so the assertion is on the signal going aborted rather than merely
  // being handed over. A placeholder signal forwarded from the tab (or none at
  // all) leaves the worker building a matrix nobody is waiting for.
  it('gives the fetch a signal the dialog closing actually stops', async () => {
    let seen: AbortSignal | undefined
    const { unmount } = setup(({ signal }) => {
      seen = signal
      // never settles, so the signal is still live at unmount
      return new Promise<ClusterMatrix>(() => {})
    })

    await waitFor(() => {
      expect(seen).toBeDefined()
    })
    expect(() => {
      checkAbortSignal(seen)
    }).not.toThrow()

    unmount()
    expect(() => {
      checkAbortSignal(seen)
    }).toThrow()
  })

  it('asks for whole bases where the view cuts one', async () => {
    let seen: { start: number; end: number }[] | undefined
    setup(({ regions }) => {
      seen = regions
      return new Promise<ClusterMatrix>(() => {})
    })
    await waitFor(() => {
      expect(seen).toMatchObject([{ start: 0, end: 100 }])
    })
  })

  it('renders the reported phase and percentage rather than a bare spinner', async () => {
    setup(({ statusCallback }) => {
      statusCallback({
        message: 'Downloading variants',
        current: 42,
        total: 100,
      })
      // never settles, so the loading branch is what is on screen
      return new Promise<ClusterMatrix>(() => {})
    })

    await waitFor(() => {
      expect(screen.getByText('Downloading variants 42%')).toBeTruthy()
    })
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '42',
    )
  })

  it('falls back to the matrix label until a phase is reported', async () => {
    setup(() => new Promise<ClusterMatrix>(() => {}))

    await waitFor(() => {
      expect(screen.getByText('Generating genotype matrix')).toBeTruthy()
    })
  })
})

// The pasted ranks are indexed against the matrix, so the row list that matrix
// was built over has to travel with them: the rows on screen move while the user
// is in R (a region finishes loading, a filter changes), and a count check
// cannot see one row swapped for another.
async function pasteOrder(matrixRows: string[], paste: string) {
  const { display, getByLabelText, getByRole, getByText } = setup(() =>
    Promise.resolve<ClusterMatrix>(
      new Map(matrixRows.map(name => [name, [1]])),
    ),
  )
  await waitFor(() => {
    expect(
      (getByRole('button', { name: 'Download Rscript' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false)
  })
  await userEvent.type(getByLabelText(/Paste result/), paste)
  await userEvent.click(getByText('Apply clustering'))
  return { display, getByText }
}

test('a pasted order lands on the rows the matrix was built over', async () => {
  const { display } = await pasteOrder(['a', 'b'], '2\n1')
  expect(display.setRowOrder).toHaveBeenCalledWith([
    { name: 'b' },
    { name: 'a' },
  ])
})

test('a pasted order over rows that have since moved is rejected', async () => {
  const reported = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { display, getByText } = await pasteOrder(['a', 'c'], '2\n1')
  expect(display.setRowOrder).not.toHaveBeenCalled()
  expect(
    getByText(/the rows changed since the matrix was generated/),
  ).toBeTruthy()
  reported.mockRestore()
})
