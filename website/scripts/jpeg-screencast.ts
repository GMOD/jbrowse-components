import { spawn } from 'node:child_process'

import type { Page } from 'puppeteer'

// A screencast of `page` into `file`, held on a constant `fps` grid.
//
// JPEG rather than `page.screencast`'s PNG, and measured rather than assumed:
// on the T2T apes multi-way tour, headed on an Intel iGPU, a PNG screencast at
// 1920x870 dragged the app's own frame rate from ~45 fps to ~20 (Chrome
// encodes each PNG on the compositor's time) and delivered 11-16 frames a
// second during a pan, so every filmed pan stuttered though the app did not.
// JPEG at quality 92 left the app at 43-48 fps and delivered 31-48
// (`probe-apes-fps.ts`).
//
// The segment is near-lossless h264 in mkv, re-encoded once more when the
// segments are stitched, so a quality-92 JPEG is the only lossy step that
// matters.
export async function startJpegScreencast(
  page: Page,
  file: string,
  fps: number,
) {
  const client = await page.createCDPSession()
  const ffmpeg = spawn(
    'ffmpeg',
    [
      ['-y', '-loglevel', 'error'],
      ['-framerate', `${fps}`, '-f', 'image2pipe', '-vcodec', 'mjpeg'],
      ['-i', 'pipe:0'],
      ['-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '8'],
      ['-pix_fmt', 'yuv444p', file],
    ].flat(),
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const closed = new Promise<void>((resolve, reject) => {
    ffmpeg.on('close', code => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`ffmpeg exited ${code} writing ${file}`))
      }
    })
  })

  // Each frame is written once it is superseded, as many times as grid slots
  // it covered, the scheme `page.screencast` uses: a frame shown for 100 ms is
  // three frames of a 30 fps clip.
  let start: number | undefined
  let written = 0
  let previous: { data: Buffer; at: number } | undefined
  const flush = (until: number) => {
    if (!previous || start === undefined) {
      return
    }
    const slots = Math.round((until - start) * fps) - written
    for (let i = 0; i < slots; i++) {
      ffmpeg.stdin.write(previous.data)
    }
    written += Math.max(0, slots)
  }
  client.on('Page.screencastFrame', event => {
    void client
      .send('Page.screencastFrameAck', { sessionId: event.sessionId })
      .catch(() => {})
    const at = event.metadata.timestamp
    if (at === undefined) {
      return
    }
    start ??= at
    flush(at)
    previous = { data: Buffer.from(event.data, 'base64'), at }
  })
  const firstFrame = new Promise<void>(resolve => {
    client.once('Page.screencastFrame', () => {
      resolve()
    })
  })
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 92 })
  await firstFrame

  return {
    async stop() {
      await client.send('Page.stopScreencast').catch(() => {})
      // the last frame stands until now
      flush(Date.now() / 1000)
      if (previous && written === 0) {
        ffmpeg.stdin.write(previous.data)
      }
      ffmpeg.stdin.end()
      await closed
      await client.detach().catch(() => {})
    },
  }
}
