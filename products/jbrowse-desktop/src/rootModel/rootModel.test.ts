// The autosave loop and the flush that has to land before a session is torn
// down. Both fail invisibly — the app keeps running, the writes just stop — so
// they are worth a test rather than only a comment. The autorun has already
// regressed once this way: factoring its body into an MST action (which runs
// untracked) left it with no dependencies, so it fired exactly once and quietly
// stopped autosaving.
import PluginManager from '@jbrowse/core/PluginManager'
import { sequenceAssembly } from '@jbrowse/display-test-utils'

import corePlugins from '../corePlugins.ts'
import { invokeIpc } from '../ipc.ts'
import sessionModelFactory from '../sessionModel/sessionModel.ts'
import rootModelFactory from './rootModel.ts'

import type { FileLocation } from '@jbrowse/core/util/types'

jest.mock('../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../ipc.ts', () => ({ invokeIpc: jest.fn() }))

const mockInvokeIpc = jest.mocked(invokeIpc)
const SESSION_PATH = '/sessions/test.jbrowse'

// the autosave's own delay, so the tests read in the same units the model does
const AUTOSAVE_DELAY_MS = 1000

function saveCount() {
  return mockInvokeIpc.mock.calls.filter(
    ([channel]) => channel === 'saveSession',
  ).length
}

// The app's own order (see pluginManagers.tsx): configure() comes after the
// root model exists and has been handed to the manager, because a plugin's
// configure reads pluginManager.rootModel to add its menu items, and
// configuring first left them off entirely.
function createRootModel(config: Record<string, unknown> = {}) {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  const root = rootModelFactory({ pluginManager, sessionModelFactory }).create(
    {
      // main-thread rpc, so creating the model doesn't try to start a worker
      jbrowse: {
        configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
        ...config,
      },
    },
    { pluginManager },
  )
  pluginManager.setRootModel(root)
  pluginManager.configure()
  root.setSessionPath(SESSION_PATH)
  root.setSession({ name: 'test' })
  return root
}

beforeEach(() => {
  jest.useFakeTimers()
  mockInvokeIpc.mockReset()
  mockInvokeIpc.mockResolvedValue(undefined)
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

test('the autosave fires again on the next change, not just once', async () => {
  const root = createRootModel()

  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  expect(saveCount()).toBe(1)
  expect(mockInvokeIpc).toHaveBeenCalledWith(
    'saveSession',
    SESSION_PATH,
    expect.objectContaining({
      defaultSession: expect.objectContaining({ name: 'test' }),
    }),
    expect.objectContaining({ views: 0 }),
  )

  root.session!.setName('changed')
  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)

  // the one that regressed: an autorun whose reads moved into an action tracks
  // nothing and never reaches here
  expect(saveCount()).toBe(2)
  expect(mockInvokeIpc).toHaveBeenLastCalledWith(
    'saveSession',
    SESSION_PATH,
    expect.objectContaining({
      defaultSession: expect.objectContaining({ name: 'changed' }),
    }),
    expect.objectContaining({ views: 0 }),
  )
})

test('a save that keeps failing does not feed itself', async () => {
  // A failed save reports through session.notifyError, and the autorun observes
  // the session — so if that report landed in the session's *props* it would
  // invalidate the autorun, which would save, fail, report again, once a second
  // forever. It lands in volatile state (SnackbarModel), which the snapshot does
  // not include, so a failing save stays one failing save per change.
  mockInvokeIpc.mockRejectedValue(new Error('no space left on device'))
  createRootModel()

  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  expect(saveCount()).toBe(1)

  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 10)
  expect(saveCount()).toBe(1)
})

test('an autosave that keeps failing reports once, and once more when it works again', async () => {
  mockInvokeIpc.mockRejectedValue(new Error('EROFS: read-only file system'))
  const root = createRootModel()
  const session = root.session!
  const messages = () =>
    session.snackbarMessages.map((m: { message: string }) => m.message)

  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  session.setName('panned')
  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  expect(saveCount()).toBe(2)
  expect(messages()).toEqual(['Error: EROFS: read-only file system'])

  mockInvokeIpc.mockResolvedValue(undefined)
  session.setName('zoomed')
  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  session.setName('panned again')
  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  expect(saveCount()).toBe(4)
  expect(messages()).toEqual([
    'Error: EROFS: read-only file system',
    'Auto-saving restored',
  ])
})

test('Ctrl+Z stops acting on a root once the host detaches it', async () => {
  const root = createRootModel()
  const pressUndo = () => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true }),
    )
  }
  root.session!.setName('first')
  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
  root.session!.setName('second')
  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)

  pressUndo()
  expect(root.session!.name).toBe('first')

  root.detach()
  pressUndo()
  expect(root.session!.name).toBe('first')
})

test('flushSession writes without waiting out the debounce', async () => {
  const root = createRootModel()

  await root.flushSession()

  // no timer advanced: quitting and returning to the start screen both destroy
  // the tree, so a flush that only scheduled a save would land nothing
  expect(saveCount()).toBe(1)
})

test('flushSession writes a track edit the session has not saved yet', async () => {
  const root = createRootModel()
  const session = root.session!
  session.addSessionTrackConf({
    trackId: 't1',
    type: 'FeatureTrack',
    name: 'Original name',
    assemblyNames: ['volvox'],
  })
  session
    .getEditableTrackConfig(
      't1',
      root.pluginManager.pluggableConfigSchemaType('track'),
    )!
    .setSlot('name', 'Edited name')

  await root.flushSession()

  expect(mockInvokeIpc).toHaveBeenLastCalledWith(
    'saveSession',
    SESSION_PATH,
    expect.objectContaining({
      defaultSession: expect.objectContaining({
        trackConfigDeltas: {
          t1: expect.objectContaining({ name: 'Edited name' }),
        },
      }),
    }),
    expect.anything(),
  )
})

test('flushSession reports a failed save rather than rejecting', async () => {
  // it is awaited on the way out of the app; a rejection here would be an
  // unhandled one, and would strand the quit that is waiting on it
  mockInvokeIpc.mockRejectedValue(new Error('no space left on device'))
  const root = createRootModel()

  await expect(root.flushSession()).resolves.toBe(false)
  expect(root.session!.snackbarMessages.length).toBe(1)
})

test('Return to start screen stays in a session it could not save', async () => {
  const root = createRootModel()
  const goToStartScreen = jest.fn()
  root.setReturnToStartScreenCallback(goToStartScreen)
  const item = root
    .menus()
    .find(m => m.label === 'File')!
    .menuItems()
    .find(m => 'label' in m && m.label === 'Return to start screen')
  if (!item || !('onClick' in item)) {
    throw new Error('no clickable Return to start screen item')
  }

  mockInvokeIpc.mockRejectedValue(new Error('no space left on device'))
  item.onClick()
  await jest.advanceTimersByTimeAsync(0)
  expect(goToStartScreen).not.toHaveBeenCalled()

  mockInvokeIpc.mockResolvedValue(undefined)
  item.onClick()
  await jest.advanceTimersByTimeAsync(0)
  expect(goToStartScreen).toHaveBeenCalledTimes(1)
})

// The native Help menu is macOS-only, so on Windows and Linux this menu is the
// only route to the update check and the MCP setup text, which the main process
// builds from this install's own execPath and app path.
test('Help holds the app items, then two the main process acts on', () => {
  const root = createRootModel()
  const help = root.menus().filter(m => m.label === 'Help')
  expect(help.length).toBe(1)

  const items = help[0]!.menuItems()
  expect(items.map(item => ('label' in item ? item.label : item.type))).toEqual(
    ['About', 'Help', 'Check for updates...', 'Connect an AI agent...'],
  )
  for (const [index, channel] of [
    [2, 'checkForUpdates'],
    [3, 'showConnectAgent'],
  ] as const) {
    const item = items[index]
    if (!item || !('onClick' in item)) {
      throw new Error(`Help item ${index} is not clickable: ${item?.type}`)
    }
    item.onClick()
    expect(mockInvokeIpc).toHaveBeenCalledWith(channel)
  }
})

test('an Exit the main process refuses is reported on the session', async () => {
  const root = createRootModel()
  mockInvokeIpc.mockImplementation(async (...args) => {
    if (args[0] === 'quit') {
      throw new Error('quit refused')
    }
    return undefined
  })
  const exit = root
    .menus()
    .find(m => m.label === 'File')!
    .menuItems()
    .find(m => 'label' in m && m.label === 'Exit')
  if (!exit || !('onClick' in exit)) {
    throw new Error('no clickable Exit item')
  }

  exit.onClick()
  await jest.advanceTimersByTimeAsync(0)

  expect(root.session!.snackbarMessages.length).toBe(1)
})

test('nothing is written for a session with no path to write to', async () => {
  const root = createRootModel()
  root.setSessionPath('')

  await jest.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)

  expect(saveCount()).toBe(0)
})

function clickSaveSessionAs(root: ReturnType<typeof createRootModel>) {
  const item = root
    .menus()
    .find(m => m.label === 'File')!
    .menuItems()
    .flatMap(m =>
      'subMenu' in m && Array.isArray(m.subMenu) ? m.subMenu : [m],
    )
    .find(m => 'label' in m && m.label === 'Save session as...')
  if (!item || !('onClick' in item)) {
    throw new Error('no clickable Save session as item')
  }
  item.onClick()
}

test('a Save session as that fails keeps the path that works', async () => {
  const root = createRootModel()
  mockInvokeIpc.mockImplementation(async (channel, ...args) => {
    if (channel === 'promptSessionSaveAs') {
      return '/read-only/new.jbrowse'
    }
    if (channel === 'saveSession' && args[0] === '/read-only/new.jbrowse') {
      throw new Error('EACCES')
    }
    return undefined
  })

  clickSaveSessionAs(root)
  await jest.advanceTimersByTimeAsync(0)

  expect(root.sessionPath).toBe(SESSION_PATH)
  expect(root.session!.snackbarMessages.length).toBe(1)
})

// those edits autosave to the old path, which the session has just left
test('an edit made while Save session as writes reaches the new file', async () => {
  const root = createRootModel()
  let landWrite = () => {}
  mockInvokeIpc.mockImplementation(async (channel, ...args) => {
    if (channel === 'promptSessionSaveAs') {
      return '/new.jbrowse'
    }
    if (
      channel === 'saveSession' &&
      args[0] === '/new.jbrowse' &&
      !root.session!.name.startsWith('renamed')
    ) {
      await new Promise<void>(resolve => {
        landWrite = resolve
      })
    }
    return undefined
  })

  clickSaveSessionAs(root)
  await jest.advanceTimersByTimeAsync(0)
  root.session!.setName('renamed')
  landWrite()
  await jest.advanceTimersByTimeAsync(0)

  const lastToNew = mockInvokeIpc.mock.calls
    .filter(
      ([channel, path]) => channel === 'saveSession' && path === '/new.jbrowse',
    )
    .at(-1)!
  expect(lastToNew[2]).toMatchObject({
    defaultSession: expect.objectContaining({ name: 'renamed' }),
  })
})

function openGenomeDialog(root: ReturnType<typeof createRootModel>) {
  const item = root
    .menus()
    .find(m => m.label === 'File')!
    .menuItems()
    .find(m => 'label' in m && m.label === 'Open genome...')
  if (!item || !('onClick' in item)) {
    throw new Error('no clickable Open genome item')
  }
  item.onClick()
  return root.session!.DialogProps as {
    existingAssemblyNames: string[]
    onClose: (confs?: { name: string }[]) => Promise<void>
  }
}

// OpenSequenceDialog's Cancel calls onClose() and chains .catch on the result,
// so a synchronous onClose here made every Cancel throw a TypeError
test('Open genome cancels through a promise and closes the dialog', async () => {
  const root = createRootModel()
  const { onClose } = openGenomeDialog(root)
  await expect(onClose()).resolves.toBeUndefined()
  expect(root.session!.DialogComponent).toBeUndefined()
})

test('Open genome refuses a name a session assembly already has', async () => {
  const root = createRootModel()
  root.session!.addSessionAssembly({
    ...sequenceAssembly('volvox', {}),
    aliases: ['vvx'],
  })
  const { existingAssemblyNames, onClose } = openGenomeDialog(root)

  // the alias too: the dialog checks before it indexes the whole FASTA
  expect(existingAssemblyNames).toEqual(['volvox', 'vvx'])
  await expect(onClose([{ name: 'volvox' }])).rejects.toThrow(
    'already open under this name: volvox',
  )
  expect(root.jbrowse.assemblies.length).toBe(0)
})

// the shared add form writes an UnindexedFastaAdapter for a plain FASTA,
// holding the whole file in memory; Open genome indexes it
test("the Assembly manager's Add new assembly opens Open genome, then the manager again", async () => {
  const root = createRootModel()
  const item = root
    .menus()
    .find(m => m.label === 'Tools')!
    .menuItems()
    .find(m => 'label' in m && m.label === 'Assembly manager')
  if (!item || !('onClick' in item)) {
    throw new Error('no clickable Assembly manager item')
  }
  item.onClick(root.session)
  const session = root.session!
  const manager = session.DialogComponent
  const { onAddAssembly } = session.DialogProps as {
    onAddAssembly?: () => void
  }
  onAddAssembly!()

  const { existingAssemblyNames, onClose } = session.DialogProps as {
    existingAssemblyNames: string[]
    onClose: (confs?: Record<string, unknown>[]) => Promise<void>
  }
  expect(existingAssemblyNames).toEqual([])
  await onClose([sequenceAssembly('volvox', {})])

  expect(root.jbrowse.assemblies.map(a => a.name)).toEqual(['volvox'])
  expect(session.DialogComponent).toBe(manager)
  expect(session.queueOfDialogs).toHaveLength(1)
})

test('a plugin reload that fails is reported on the session it left open', async () => {
  const root = createRootModel()
  root.setOpenNewSessionCallback(async () => {
    throw new Error('plugin reload failed')
  })

  await root.reloadPlugins()

  expect(
    root.session!.snackbarMessages.map((m: { message: string }) => m.message),
  ).toEqual(['Error: plugin reload failed'])
})

// the plugin store's update is a remove and an add in two actions; reloading
// on the first would save, and reopen, a session holding neither version
test('a plugin-set change reloads once, after both halves of an update', async () => {
  const root = createRootModel()
  const pluginsAtReload: (string | undefined)[][] = []
  root.setOpenNewSessionCallback(async () => {
    pluginsAtReload.push(root.jbrowse.plugins.map(p => p.name))
  })

  root.jbrowse.addPlugin({ name: 'Some', url: 'https://example.com/a.js' })
  root.jbrowse.addPlugin({ name: 'Other', url: 'https://example.com/b.js' })
  expect(pluginsAtReload).toEqual([])
  await jest.runAllTimersAsync()

  expect(pluginsAtReload).toEqual([['Some', 'Other']])
})

test('the genome dialog opens with dropped files staged, and with none otherwise', () => {
  const root = createRootModel()
  const initialFiles: FileLocation[] = [
    { localPath: '/data/hg38.2bit', locationType: 'LocalPathLocation' },
  ]
  root.openGenomeDialog(initialFiles)
  expect(root.session!.DialogProps).toMatchObject({ initialFiles })
  root.session!.removeActiveDialog()
  root.openGenomeDialog()
  expect(root.session!.DialogProps).toMatchObject({ initialFiles: undefined })
})

// v4 Desktop saved these two into every session it opened
test('a session v4 Desktop saved opens without its Drive and Dropbox accounts', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const root = createRootModel({
    internetAccounts: [
      {
        type: 'DropboxOAuthInternetAccount',
        internetAccountId: 'dropboxOAuth',
        name: 'Dropbox',
        clientId: 'ykjqg1kr23pl1i7',
      },
      {
        type: 'GoogleDriveOAuthInternetAccount',
        internetAccountId: 'googleOAuth',
        name: 'Google Drive',
        clientId: 'abc.apps.googleusercontent.com',
      },
      {
        type: 'HTTPBasicInternetAccount',
        internetAccountId: 'lab',
        name: 'Lab',
        domains: ['data.mylab.org'],
      },
    ],
  })
  expect(root.internetAccounts.map(a => a.internetAccountId)).toEqual(['lab'])
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('Google Drive'))
})
