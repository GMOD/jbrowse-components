// Help, Connect an AI agent... goes to the page whose dialog host has said it
// is listening. Until one has, the request is held for the next host to mount,
// and only for as long as the window it opened lives.
export function createConnectAgentRequests<
  Page extends { isDestroyed(): boolean },
>({
  ensureWindow,
  push,
}: {
  ensureWindow: () => Promise<
    { once(event: 'closed', listener: () => void): unknown } | undefined
  >
  push: (page: Page) => void
}) {
  let host: Page | undefined
  let held = false

  async function request() {
    if (host && !host.isDestroyed()) {
      push(host)
    } else {
      held = true
      const win = await ensureWindow()
      if (win) {
        win.once('closed', () => {
          held = false
        })
      } else {
        held = false
      }
    }
  }

  function take(page: Page) {
    host = page
    const wasHeld = held
    held = false
    return wasHeld
  }

  return { request, take }
}
