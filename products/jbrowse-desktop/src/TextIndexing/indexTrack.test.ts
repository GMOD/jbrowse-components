import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { indexDirName, indexTrack } from './indexTrack.ts'

import type { Track } from '@jbrowse/text-indexing-core'

const gff3 = (name: string) =>
  `##gff-version 3\nctgA\tsrc\tgene\t100\t900\t.\t+\t.\tID=g1;Name=${name}\n`

let dir: string
let indexRoot: string
let gffPath: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-index-track-'))
  indexRoot = path.join(dir, 'nameIndices')
  gffPath = path.join(dir, 'genes.gff3')
  fs.writeFileSync(gffPath, gff3('EDEN'))
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

function track(): Track {
  return {
    trackId: 'genes',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'Gff3Adapter',
      gffLocation: { localPath: gffPath, locationType: 'LocalPathLocation' },
    },
  }
}

const policy = { attributes: ['Name', 'ID'] }

function ixOf(outDir: string) {
  return fs.readFileSync(path.join(outDir, 'trix', 'genes-index.ix'), 'utf8')
}

test('an index lands in a directory of its own under the root', async () => {
  const outDir = await indexTrack({ track: track(), indexRoot, policy })

  expect(path.dirname(outDir)).toBe(indexRoot)
  expect(path.basename(outDir)).toMatch(/^trix-[0-9a-f]{16}$/)
  expect(ixOf(outDir)).toContain('eden')
  expect(fs.readdirSync(indexRoot)).toEqual([path.basename(outDir)])
})

test('indexing an unchanged file again finds the finished index without reading it', async () => {
  const first = await indexTrack({ track: track(), indexRoot, policy })
  const statusCallback = jest.fn()
  const second = await indexTrack({
    track: track(),
    indexRoot,
    policy,
    statusCallback,
  })

  expect(second).toBe(first)
  expect(statusCallback).not.toHaveBeenCalled()
  expect(fs.readdirSync(indexRoot)).toHaveLength(1)
})

test('a changed file gets a new directory and leaves the old one for whoever points at it', async () => {
  const first = await indexTrack({ track: track(), indexRoot, policy })
  fs.writeFileSync(gffPath, gff3('ApoL1'))
  fs.utimesSync(gffPath, new Date(), new Date(Date.now() + 10_000))
  const second = await indexTrack({ track: track(), indexRoot, policy })

  expect(second).not.toBe(first)
  expect(ixOf(second)).toContain('apol1')
  expect(ixOf(first)).toContain('eden')
})

test('a different policy gets a different directory', async () => {
  const first = await indexTrack({ track: track(), indexRoot, policy })
  const second = await indexTrack({
    track: track(),
    indexRoot,
    policy: { attributes: ['ID'] },
  })

  expect(second).not.toBe(first)
})

test('a cancelled run leaves nothing a later run could take for an index', async () => {
  const controller = new AbortController()
  await expect(
    indexTrack({
      track: track(),
      indexRoot,
      policy,
      signal: controller.signal,
      statusCallback: () => {
        controller.abort()
      },
    }),
  ).rejects.toThrow()

  expect(fs.readdirSync(indexRoot)).toEqual([])
})

test('cancelling ends a download that has stalled', async () => {
  const controller = new AbortController()
  const remote: Track = {
    trackId: 'genes',
    adapter: {
      type: 'Gff3Adapter',
      gffLocation: {
        locationType: 'UriLocation',
        uri: 'https://data.example.com/genes.gff3',
      },
    },
  }
  await expect(
    indexTrack({
      track: remote,
      indexRoot,
      policy,
      signal: controller.signal,
      fetcher: (_url, init) => {
        if (init?.method === 'HEAD') {
          return Promise.resolve(new Response(null))
        }
        setTimeout(() => {
          controller.abort()
        }, 20)
        return Promise.resolve(
          new Response(
            new ReadableStream({
              start(stream) {
                init?.signal?.addEventListener('abort', () => {
                  stream.error(init.signal?.reason)
                })
              },
            }),
          ),
        )
      },
    }),
  ).rejects.toThrow('abort')

  expect(fs.readdirSync(indexRoot)).toEqual([])
})

test('a renewed sign-in token finds the same index directory', async () => {
  const remote = (token: string): Track => ({
    trackId: 'genes',
    adapter: {
      type: 'Gff3Adapter',
      gffLocation: {
        locationType: 'UriLocation',
        uri: 'https://data.example.com/genes.gff3',
        internetAccountPreAuthorization: {
          internetAccountType: 'HTTPBasicInternetAccount',
          authInfo: { token, configuration: {} },
        },
      },
    },
  })
  const fetcher = () =>
    Promise.resolve(new Response(null, { headers: { etag: '"v1"' } }))

  expect(await indexDirName(remote('old-token'), policy, fetcher)).toBe(
    await indexDirName(remote('new-token'), policy, fetcher),
  )
})

test('a HEAD that a fetcher answers with a body has that body cancelled', async () => {
  const cancel = jest.fn()
  const body = new ReadableStream({ cancel })
  const fetcher = () =>
    Promise.resolve(new Response(body, { headers: { etag: '"v1"' } }))
  const track: Track = {
    trackId: 'genes',
    adapter: {
      type: 'Gff3Adapter',
      gffLocation: {
        locationType: 'UriLocation',
        uri: 'https://www.googleapis.com/drive/v3/files/abc',
      },
    },
  }
  await indexDirName(track, policy, fetcher)

  expect(cancel).toHaveBeenCalled()
})
