import '@testing-library/jest-dom'

import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { when } from 'mobx'

import { packSyntenyFeatureData } from '../../LinearSyntenyDisplay/testUtils.ts'
import { DEFAULT_ALPHA } from '../consts.ts'
import SyntenySettingsMenu from './SyntenySettingsMenu.tsx'

import type { LinearSyntenyViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// Showing a synteny track starts a real fetch through the main-thread RPC
// driver, and there are no fixture files behind these adapters — the menu is
// what is under test, not the data, and every gate it reads answers before a
// byte lands. So each test logs one adapter error while it runs, and would
// leave that fetch in flight at teardown as well; closing the view is what the
// app does and is what stops the autorun.
type WebSession = ReturnType<typeof createTestSession>

const opened: { session: WebSession; view: LinearSyntenyViewModel }[] = []

afterEach(() => {
  for (const { session, view } of opened) {
    session.removeView(view)
  }
  opened.length = 0
})

// The shapes this suite provokes: the adapter failure above, through
// `console.error` and, from the tier-info header read, `console.warn`; and the
// `no session model found!` a fetch still in flight raises once `afterEach` has
// taken its view out — `removeView` detaches rather than destroys (ADR-069), so
// the fetch's `isCurrent` guard still reads the display as alive and reports.
// Taken here; anything else still prints, so the contract gate keeps working.
const provoked = /HTTP 404 fetching|no session model found/
function takeProvoked(method: 'error' | 'warn') {
  const print = method === 'error' ? console.error : console.warn
  return jest
    .spyOn(console, method)
    .mockImplementation((...args: unknown[]) => {
      if (!provoked.test(args.map(a => `${a}`).join(' '))) {
        print(...args)
      }
    })
}
let reported: jest.SpyInstance
let warned: jest.SpyInstance
beforeAll(() => {
  reported = takeProvoked('error')
  warned = takeProvoked('warn')
})
afterAll(() => {
  expect(reported).toHaveBeenCalled()
  reported.mockRestore()
  warned.mockRestore()
})

const assembly = (name: string) => sequenceAssembly(name, { ctgA: 16000 })

// Which adapter the pair is opened with is the whole of what gates the two
// Detail rows: `trackHasLodTiers` reads the threshold SLOT, so a plain
// PAFAdapter has no tier to switch to and the indexed one does. Neither reads
// the file, so no fixture is needed to tell them apart.
const PAF = {
  type: 'PAFAdapter',
  pafLocation: { uri: 'volvox.paf', locationType: 'UriLocation' },
  queryAssembly: 'volvox',
  targetAssembly: 'volvox2',
}

const PIF = {
  type: 'PIFAdapter',
  pifGzLocation: { uri: 'volvox.pif.gz', locationType: 'UriLocation' },
  index: {
    location: { uri: 'volvox.pif.gz.tbi', locationType: 'UriLocation' },
    indexType: 'TBI',
  },
  assemblyNames: ['volvox', 'volvox2'],
}

async function openMenu(adapter: Record<string, unknown> = PAF) {
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  session.addTrackConf({
    type: 'SyntenyTrack',
    trackId: 'pair',
    name: 'pair',
    assemblyNames: ['volvox', 'volvox2'],
    adapter,
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
    tracks: ['pair'],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(
    () => view.views.length > 0 && view.views.every(v => v.initialized),
  )
  // the CIGAR row is gated on there being a synteny display to ask, and one
  // arrives a tick after the rows do
  await when(() => view.allSyntenyDisplays.length > 0, { timeout: 5000 })

  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <SyntenySettingsMenu
        model={view}
        prefs={{
          showSearchBoxes: true,
          setShowSearchBoxes() {},
          sideBySide: true,
          setSideBySide() {},
        }}
      />
    </ThemeProvider>,
  )
  fireEvent.click(screen.getByRole('button'))
  opened.push({ session, view })
  return view
}

// Opens a radio submenu and clicks one of its options. The submenu rows carry
// the testid `CascadingMenu` slugs from their label, which is what tells two
// open-at-once "Off" rows apart.
function pick(row: string, option: string) {
  openSubMenu(row)
  fireEvent.click(screen.getByText(option))
}

function openSubMenu(row: string) {
  const slug = row.toLowerCase().replaceAll(' ', '_')
  fireEvent.click(screen.getByTestId(`cascading-submenu-${slug}`))
}

test('one menu holds every render setting', async () => {
  await openMenu(PIF)
  for (const label of [
    'Curved lines',
    'Identity fade',
    'CIGAR indels',
    'Level of detail',
    'Opacity',
  ]) {
    expect(screen.getByText(label)).toBeTruthy()
  }
  openSubMenu('Filter')
  expect(await screen.findByTestId('min-length-slider')).toBeTruthy()
  openSubMenu('Show')
  for (const label of [
    'Show gridlines',
    'Show off-screen mates',
    'Show search boxes',
  ]) {
    expect(screen.getByText(label)).toBeTruthy()
  }
})

test('every toggle under Show starts with "Show "', async () => {
  await openMenu()
  openSubMenu('Show')
  const rows = within(screen.getAllByRole('menu').at(-1)!)
    .getAllByRole('menuitemcheckbox')
    .map(row => row.textContent)
  expect(rows.length).toBeGreaterThan(3)
  expect(rows.filter(label => !label.startsWith('Show '))).toEqual([])
})

test('the scaffold row is absent where no assembly states its chromosomes', async () => {
  await openMenu()
  openSubMenu('Show')
  expect(screen.queryByText('Show unplaced scaffolds')).toBeNull()
})

// One row shape at the top level whatever the arity, so a continuous setting is
// a submenu row like the choices rather than a two-line block drawing a widget
// no other row has. The slider is a hover in, behind the lazy chunk every
// inline menu slider row loads through.
test('a continuous setting keeps its slider one hop in', async () => {
  await openMenu()
  expect(screen.queryByTestId('opacity-slider')).toBeNull()
  fireEvent.click(screen.getByTestId('cascading-submenu-opacity'))
  expect(await screen.findByTestId('opacity-slider')).toBeTruthy()
})

function rowShapes() {
  return [...screen.getByRole('menu').querySelectorAll('li')]
    .map(li =>
      li.getAttribute('role') === 'menuitemcheckbox'
        ? 'x'
        : li.dataset.testid?.startsWith('cascading-submenu')
          ? '>'
          : li.dataset.testid === 'cascading-menu-help'
            ? 'h'
            : '?',
    )
    .join('')
}

test('the checkboxes, then the submenus', async () => {
  await openMenu(PIF)
  expect(rowShapes()).toBe('xx>>>>>')
})

test('an adapter with no tiers is offered no level of detail', async () => {
  await openMenu()
  expect(screen.queryByText('Level of detail')).toBeNull()
})

test('an indexed adapter is offered the tier it can switch to', async () => {
  await openMenu(PIF)
  expect(screen.getByText('Level of detail')).toBeTruthy()
})

// `hasCigarData` is optimistic until a display has reported back, so this has
// to land a fetch that says so rather than configure it
test('a file with no CIGAR ops is offered no CIGAR row', async () => {
  const view = await openMenu(PIF)
  expect(screen.getByText('CIGAR indels')).toBeTruthy()

  act(() => {
    for (const d of view.allSyntenyDisplays) {
      d.setRpcData(
        packSyntenyFeatureData([], { hasCigar: false }),
        undefined,
        d.regionSignature,
      )
    }
  })

  expect(view.hasCigarData).toBe(false)
  expect(screen.queryByText('CIGAR indels')).toBeNull()
  expect(rowShapes()).toBe('xx>>>>')
})

test('off-screen mates is one checkbox, on by default', async () => {
  const view = await openMenu()
  expect(view.offscreenDrawn).toBe(true)
  openSubMenu('Show')
  fireEvent.click(screen.getByText('Show off-screen mates'))
  expect(view.offscreenDrawn).toBe(false)
})

test('the CIGAR row sets the mode it names', async () => {
  const view = await openMenu()
  pick('CIGAR indels', 'Transparent indels')
  expect(view.cigarMode).toBe('matches')
})

// A settings row keeps the menu open, so the reader can flip several in one
// visit — which is what `CascadingMenu` gives a checkbox row by its type.
test('a checkbox row writes its boolean and leaves the menu up', async () => {
  const view = await openMenu()
  expect(view.interpolate).toBe('linear')
  fireEvent.click(screen.getByText('Curved lines'))
  expect(view.interpolate).toBe('bump')
  expect(screen.getByText('Opacity')).toBeTruthy()
})

// The half the click test cannot see. It asserts false -> click -> true, which
// a row hardcoded to `checked: false` satisfies too, because `!false` is still
// true — so both ribbon rows could render permanently unticked with every suite
// green, while the ribbons draw curved. So read the row back with the setting
// true.
test('a checkbox row renders the value it resolved, not a constant', async () => {
  const view = await openMenu()
  act(() => {
    view.setInterpolate('bump')
  })
  expect(curvedLinesRow()).toBeChecked()
  act(() => {
    view.setInterpolate('linear')
  })
  expect(curvedLinesRow()).not.toBeChecked()
})

const curvedLinesRow = () =>
  screen.getByRole('menuitemcheckbox', { name: /Curved lines/ })

// A custom row draws its own content, so the value it reports is the model's
// rather than a menu decoration — the caption is where a reader reads it back.
test('a slider row captions the value it is set to', async () => {
  const view = await openMenu()
  fireEvent.click(screen.getByTestId('cascading-submenu-opacity'))
  expect(
    await screen.findByText(`Opacity: ${DEFAULT_ALPHA.toFixed(3)}`),
  ).toBeTruthy()
  act(() => {
    view.setOpacity(0.5)
  })
  expect(screen.getByText('Opacity: 0.500')).toBeTruthy()
})
