import { initAuthWindow } from './initAuthWindow.ts'

const posted: { channel: string; message: unknown }[] = []

beforeEach(() => {
  posted.length = 0
  window.name = ''
  window.close = jest.fn()
  Object.defineProperty(window, 'opener', { value: null, configurable: true })
  Object.assign(globalThis, {
    BroadcastChannel: class {
      channel: string
      constructor(channel: string) {
        this.channel = channel
      }
      postMessage(message: unknown) {
        posted.push({ channel: this.channel, message })
      }
    },
  })
})

test.each(['?code=c&state=', '#access_token=t&state='])(
  'a login window with no name or opener left reports on its channel (%s)',
  returned => {
    const state = 'JBrowseAuthWindow-abc'
    window.history.replaceState({}, '', `/${returned}${state}`)
    initAuthWindow()
    expect(posted).toEqual([
      {
        channel: state,
        message: { name: '', redirectUri: window.location.href },
      },
    ])
    expect(window.close).toHaveBeenCalled()
  },
)

// jbrowse-plugin-apollo listens for this, and sends no state
test('a named login window posts to its opener', () => {
  const postMessage = jest.fn()
  Object.defineProperty(window, 'opener', {
    value: { postMessage },
    configurable: true,
  })
  window.name = 'JBrowseAuthWindow-apollo'
  window.history.replaceState({}, '', '/?access_token=t')
  initAuthWindow()
  expect(postMessage).toHaveBeenCalledWith({
    name: 'JBrowseAuthWindow-apollo',
    redirectUri: window.location.href,
  })
  expect(posted).toEqual([])
})

test("a page with a host's own state is left open", () => {
  window.history.replaceState({}, '', '/?state=theirs&code=c')
  initAuthWindow()
  expect(posted).toEqual([])
  expect(window.close).not.toHaveBeenCalled()
})
