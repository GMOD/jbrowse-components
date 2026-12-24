// The site answers a missing page with a 301 to its 404 page, so only a 200 on
// the url itself says the page is there.
export async function waitForPage(
  url: string,
  { timeoutMs, intervalMs }: { timeoutMs: number; intervalMs: number },
) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    let answer: string
    try {
      const { status } = await fetch(url, { redirect: 'manual' })
      if (status === 200) {
        return
      }
      answer = `answered ${status}`
    } catch (e) {
      answer = `failed (${e instanceof Error ? e.message : e})`
    }
    if (Date.now() + intervalMs > deadline) {
      throw new Error(
        `${url} is not up after ${timeoutMs / 60_000} minutes; it last ${answer}`,
      )
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs))
  }
}
