import { act, render, screen } from '@testing-library/react'

import { invokeIpc, onIpc } from '../ipc.ts'
import { useMcpRequests } from '../mcp/useMcpRequests.ts'
import Loader from './Loader.tsx'
import {
  destroyPluginManager,
  loadPluginManager,
  openSpecLink,
} from './StartScreen/util.tsx'
import { useLaunchTarget } from './useLaunchTarget.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

jest.mock('@jbrowse/render-core/gpuDevice', () => ({
  setGpuOverride: jest.fn(),
}))
jest.mock('@jbrowse/render-core/graphicsCapabilities', () => ({
  prewarmGraphics: jest.fn(),
}))
jest.mock('../ipc.ts', () => ({
  invokeIpc: jest.fn().mockResolvedValue(undefined),
  onIpc: jest.fn(() => () => {}),
}))
jest.mock('../mcp/useMcpRequests.ts', () => ({ useMcpRequests: jest.fn() }))
jest.mock('./useLaunchTarget.ts', () => ({ useLaunchTarget: jest.fn() }))
jest.mock('./LazyJBrowse.ts', () => ({
  LazyJBrowse: ({ pluginManager }: { pluginManager: { id: string } }) => (
    <div>{`session ${pluginManager.id}`}</div>
  ),
}))
jest.mock('./StartScreen/util.tsx', () => ({
  destroyPluginManager: jest.fn(),
  loadPluginManager: jest.fn(),
  openSpecLink: jest.fn(),
}))

let setPluginManager: (pm: PluginManager) => void = () => {}
jest.mock('./StartScreen/StartScreen.tsx', () => ({
  __esModule: true,
  default: (props: { setPluginManager: (pm: PluginManager) => void }) => {
    setPluginManager = props.setPluginManager
    return <div>start screen</div>
  },
}))

function fakePluginManager(id: string) {
  return {
    id,
    rootModel: {
      session: {},
      setOpenNewSessionCallback: jest.fn(),
      setOpenLinkCallback: jest.fn(),
      setReturnToStartScreenCallback: jest.fn(),
      flushSession: jest.fn(),
      sessionToSave: jest.fn(() => ({})),
    },
  } as unknown as PluginManager
}

test('a start-screen launch that lands after a session opened is dropped', async () => {
  render(<Loader />)
  await screen.findByText('start screen')
  const recent = fakePluginManager('recent')
  const hub = fakePluginManager('hub')

  act(() => {
    setPluginManager(recent)
  })
  await screen.findByText('session recent')
  act(() => {
    setPluginManager(hub)
  })

  expect(screen.getByText('session recent')).toBeTruthy()
  expect(jest.mocked(destroyPluginManager).mock.calls).toEqual([[hub]])
})

test('reopening the open file reads the edits its autosave had not written', async () => {
  const path = '/home/me/my.jbrowse'
  let disk = 'saved'
  const open = fakePluginManager('open')
  const rootModel = open.rootModel as unknown as {
    sessionPath: string
    flushSession: () => Promise<boolean>
    setOpenNewSessionCallback: jest.Mock<
      void,
      [(path: string) => Promise<void>]
    >
  }
  rootModel.sessionPath = path
  rootModel.flushSession = async () => {
    disk = 'edited'
    return true
  }
  jest
    .mocked(loadPluginManager)
    .mockImplementation(async () => fakePluginManager(disk))
  render(<Loader />)
  await screen.findByText('start screen')
  act(() => {
    setPluginManager(open)
  })

  const [openNewSession] = rootModel.setOpenNewSessionCallback.mock.calls[0]!
  await act(() => openNewSession(path))

  expect(screen.getByText('session edited')).toBeTruthy()
  jest.mocked(loadPluginManager).mockReset()
})

// Installing a second plugin while the first one's reload fetches it, say
test('reopening the open file reads it again after an edit made meanwhile', async () => {
  const path = '/home/me/my.jbrowse'
  let live = 'one plugin'
  let disk = ''
  const open = fakePluginManager('open')
  const rootModel = open.rootModel as unknown as {
    setOpenNewSessionCallback: jest.Mock<
      void,
      [(path: string) => Promise<void>]
    >
  }
  Object.assign(open.rootModel!, {
    sessionPath: path,
    sessionToSave: () => ({ live }),
    flushSession: async () => {
      disk = live
      return true
    },
  })
  jest.mocked(destroyPluginManager).mockClear()
  jest.mocked(loadPluginManager).mockImplementation(async () => {
    const loaded = fakePluginManager(disk)
    live = 'two plugins'
    return loaded
  })
  render(<Loader />)
  await screen.findByText('start screen')
  act(() => {
    setPluginManager(open)
  })

  const [openNewSession] = rootModel.setOpenNewSessionCallback.mock.calls[0]!
  await act(() => openNewSession(path))

  expect(screen.getByText('session two plugins')).toBeTruthy()
  expect(jest.mocked(destroyPluginManager).mock.calls).toEqual([
    [expect.objectContaining({ id: 'one plugin' })],
    [open],
  ])
  jest.mocked(loadPluginManager).mockReset()
})

test('a link still loading does not open over what is picked after returning to the start screen', async () => {
  const open = fakePluginManager('open')
  const { setOpenLinkCallback, setReturnToStartScreenCallback } =
    open.rootModel as unknown as {
      setOpenLinkCallback: jest.Mock<void, [(link: string) => Promise<void>]>
      setReturnToStartScreenCallback: jest.Mock<void, [() => void]>
    }
  let landed: (pm: PluginManager) => void = () => {}
  jest.mocked(openSpecLink).mockReturnValue(
    new Promise(resolve => {
      landed = resolve
    }),
  )
  render(<Loader />)
  await screen.findByText('start screen')
  act(() => {
    setPluginManager(open)
  })
  const opening = setOpenLinkCallback.mock.calls[0]![0]('https://x.org')
  act(() => {
    setReturnToStartScreenCallback.mock.calls[0]![0]()
  })
  act(() => {
    setPluginManager(fakePluginManager('picked'))
  })
  await act(async () => {
    landed(fakePluginManager('link'))
    await opening
  })

  expect(screen.getByText('session picked')).toBeTruthy()
})

test('reopening the open file keeps the session when its save fails', async () => {
  const path = '/home/me/my.jbrowse'
  const open = fakePluginManager('open')
  const rootModel = open.rootModel as unknown as {
    sessionPath: string
    flushSession: () => Promise<boolean>
    setOpenNewSessionCallback: jest.Mock<
      void,
      [(path: string) => Promise<void>]
    >
  }
  rootModel.sessionPath = path
  rootModel.flushSession = async () => false
  jest
    .mocked(loadPluginManager)
    .mockImplementation(async () => fakePluginManager('stale'))
  render(<Loader />)
  await screen.findByText('start screen')
  act(() => {
    setPluginManager(open)
  })

  const [openNewSession] = rootModel.setOpenNewSessionCallback.mock.calls[0]!
  await act(() => expect(openNewSession(path)).rejects.toThrow('not reopened'))

  expect(screen.getByText('session open')).toBeTruthy()
  jest.mocked(loadPluginManager).mockReset()
})

test.each([
  { discard: false, shown: 'session open', destroyed: 'link' },
  { discard: true, shown: 'session link', destroyed: 'open' },
])(
  'a link opens over a session that could not be saved only if told to discard it: $discard',
  async ({ discard, shown, destroyed }) => {
    const open = fakePluginManager('open')
    Object.assign(open.rootModel!, { flushSession: async () => false })
    const { setOpenLinkCallback } = open.rootModel as unknown as {
      setOpenLinkCallback: jest.Mock<void, [(link: string) => Promise<void>]>
    }
    jest.mocked(openSpecLink).mockResolvedValue(fakePluginManager('link'))
    jest.mocked(invokeIpc).mockResolvedValue(discard)
    jest.mocked(destroyPluginManager).mockClear()
    render(<Loader />)
    await screen.findByText('start screen')
    act(() => {
      setPluginManager(open)
    })

    // keeping it open is the user's choice, so it is no error
    await act(() => setOpenLinkCallback.mock.calls[0]![0]('https://x.org'))

    expect(screen.getByText(shown)).toBeTruthy()
    expect(jest.mocked(destroyPluginManager).mock.calls).toEqual([
      [expect.objectContaining({ id: destroyed })],
    ])
    jest.mocked(invokeIpc).mockResolvedValue(undefined)
  },
)

test('a file an agent opens over a session that could not be saved is refused without asking', async () => {
  const open = fakePluginManager('open')
  const notifyError = jest.fn()
  Object.assign(open.rootModel!, {
    flushSession: async () => false,
    session: { notifyError },
  })
  jest.mocked(invokeIpc).mockClear()
  render(<Loader />)
  await screen.findByText('start screen')
  act(() => {
    setPluginManager(open)
  })

  const { swap, onError } = jest.mocked(useLaunchTarget).mock.calls.at(-1)![0]
  const target = { type: 'file' as const, path: '/a', request: 'mcp-open-1' }
  await act(async () => {
    await swap(async () => fakePluginManager('file'), target.request).catch(
      (e: unknown) => {
        onError(e, target)
      },
    )
  })

  expect(screen.getByText('session open')).toBeTruthy()
  expect(invokeIpc).not.toHaveBeenCalledWith('confirmDiscard')
  expect(jest.mocked(useMcpRequests).mock.calls.at(-1)![2]).toEqual({
    request: 'mcp-open-1',
    message: expect.stringContaining('could not be saved'),
  })
  // among the session's own messages, which it would otherwise cover, and with
  // no offer to forget the file, which is good
  expect(notifyError.mock.calls).toEqual([
    [
      expect.stringContaining('could not be saved'),
      expect.any(Error),
      undefined,
      undefined,
    ],
  ])
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each([true, false])(
  'a close is told whether the session was saved: %s',
  async saved => {
    const open = fakePluginManager('open')
    Object.assign(open.rootModel!, { flushSession: async () => saved })
    render(<Loader />)
    await screen.findByText('start screen')
    act(() => {
      setPluginManager(open)
    })
    const flush = jest
      .mocked(onIpc)
      .mock.calls.findLast(([channel]) => channel === 'flushSessionForClose')

    await act(async () => {
      flush![1]()
    })

    expect(jest.mocked(invokeIpc)).toHaveBeenCalledWith('sessionFlushed', saved)
  },
)

describe('what the MCP bridge is told about an open it asked for', () => {
  function lastAnnouncement() {
    const [, phase, , request] =
      jest.mocked(useMcpRequests).mock.calls.at(-1) ?? []
    return { phase, request }
  }

  beforeEach(() => {
    window.history.replaceState(
      null,
      '',
      '/?config=%2Fhome%2Fme%2Fmy.jbrowse&request=mcp-open-1',
    )
  })

  afterEach(() => {
    jest.mocked(loadPluginManager).mockReset()
    jest.restoreAllMocks()
  })

  test('the session it loaded answers with its request', async () => {
    jest
      .mocked(loadPluginManager)
      .mockResolvedValue(fakePluginManager('opened'))
    render(<Loader />)
    await screen.findByText('session opened')

    expect(lastAnnouncement()).toEqual({
      phase: 'session',
      request: 'mcp-open-1',
    })
  })

  test('the start screen it fell back to answers with its request', async () => {
    jest.mocked(loadPluginManager).mockRejectedValue(new Error('no such file'))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    render(<Loader />)
    await screen.findByText('start screen')

    expect(lastAnnouncement()).toEqual({
      phase: 'startScreen',
      request: 'mcp-open-1',
    })
  })
})
