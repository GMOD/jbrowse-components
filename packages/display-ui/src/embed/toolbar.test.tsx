import { SearchResultsNotFoundError } from '@jbrowse/core/util/locString'
import { types } from '@jbrowse/mobx-state-tree'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { NavButton, Toolbar } from './toolbar.tsx'

const FakeView = types
  .model({})
  .volatile(() => ({
    visited: [] as string[],
    marked: [] as unknown[],
    slow: Promise.resolve(),
  }))
  .actions(self => ({
    holdSlow(slow: Promise<void>) {
      self.slow = slow
    },
    setHighlights(highlights: readonly unknown[]) {
      if (highlights.includes('nowhere')) {
        throw new Error('not a region to highlight')
      }
      self.marked = [...highlights]
    },
    navToLocString(input: string) {
      if (input === 'nowhere') {
        return Promise.reject(new Error('Unknown feature or sequence'))
      }
      if (input === 'zzzznotagene') {
        return Promise.reject(
          new SearchResultsNotFoundError(`No results found for "${input}"`),
        )
      }
      self.visited = [...self.visited, input]
      return input === 'slow' ? self.slow : Promise.resolve()
    },
  }))

const FakeSession = types
  .model({ views: types.array(FakeView) })
  .volatile(() => ({
    rpcManager: {},
    configuration: {},
    errors: [] as string[],
    warnings: [] as string[],
  }))
  .actions(self => ({
    notify(message: string, level?: string) {
      if (level === 'warning') {
        self.warnings = [...self.warnings, message]
      }
    },
    notifyError(message: string) {
      self.errors = [...self.errors, message]
    },
  }))

function fakeSession() {
  return FakeSession.create({ views: [{}] })
}

test('a nav button runs its own handler, then moves the view', async () => {
  const session = fakeSession()
  const view = session.views[0]!
  const onClick = jest.fn()
  render(
    <Toolbar>
      <NavButton view={view} loc="chr17:1..100" onClick={onClick}>
        BRCA1
      </NavButton>
    </Toolbar>,
  )
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'BRCA1' }))
  })
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(view.visited).toEqual(['chr17:1..100'])
  expect(session.errors).toEqual([])
})

test('a location the view cannot resolve reaches the session as an error', async () => {
  const session = fakeSession()
  render(<NavButton view={session.views[0]!} loc="nowhere" />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'nowhere' }))
  })
  expect(session.errors).toEqual(['Error: Unknown feature or sequence'])
})

test('a name that matches nothing is a warning naming it, not an error', async () => {
  const session = fakeSession()
  render(<NavButton view={session.views[0]!} loc="zzzznotagene" />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'zzzznotagene' }))
  })
  expect(session.warnings).toEqual(['No results found for "zzzznotagene"'])
  expect(session.errors).toEqual([])
})

test('a nav button with a highlight marks the place and moves there', async () => {
  const session = fakeSession()
  const view = session.views[0]!
  render(
    <NavButton view={view} loc="chr17:1..300" highlight={['chr17:100..200']}>
      BRCA1
    </NavButton>,
  )
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'BRCA1' }))
  })
  expect(view.marked).toEqual(['chr17:100..200'])
  expect(view.visited).toEqual(['chr17:1..300'])
})

test('a highlight waits for the move, which loads the assembly', async () => {
  const session = fakeSession()
  const view = session.views[0]!
  render(
    <NavButton view={view} loc="chr17:1..300" highlight={['chr17:100..200']} />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'chr17:1..300' }))
  expect(view.marked).toEqual([])
  await act(async () => {})
  expect(view.marked).toEqual(['chr17:100..200'])
})

test('a click overtaken by a newer one leaves the newer highlight', async () => {
  const session = fakeSession()
  const view = session.views[0]!
  let land = () => {}
  view.holdSlow(
    new Promise(resolve => {
      land = resolve
    }),
  )
  render(
    <Toolbar>
      <NavButton view={view} loc="slow" highlight={['first']} />
      <NavButton view={view} loc="chr1:1..10" highlight={['second']} />
    </Toolbar>,
  )
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'slow' }))
    fireEvent.click(screen.getByRole('button', { name: 'chr1:1..10' }))
  })
  await act(async () => {
    land()
  })
  expect(view.marked).toEqual(['second'])
})

test('a highlight the view refuses is reported, and the view still moves', async () => {
  const session = fakeSession()
  const view = session.views[0]!
  render(<NavButton view={view} loc="chr17:1..300" highlight={['nowhere']} />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'chr17:1..300' }))
  })
  expect(session.errors).toEqual(['Error: not a region to highlight'])
  expect(view.visited).toEqual(['chr17:1..300'])
})
