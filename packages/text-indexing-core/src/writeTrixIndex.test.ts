/**
 * @jest-environment node
 */

import { once } from 'node:events'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

import { writeTrixIndex } from './writeTrixIndex.ts'

import type { AddressInfo } from 'node:net'

function gene(name: string, start: number) {
  return `ctgA\tsrc\tgene\t${start}\t${start + 100}\t.\t+\t.\tID=${name}\n`
}

function genes(count: number) {
  return Array.from({ length: count }, (_, i) =>
    gene(`gene${i}x${(i * 7919) % 10007}`, i * 10 + 1),
  ).join('')
}

const small = gene('brca1', 100) + gene('apol1', 500)
const large = genes(20_000)

// one gzip member per block, as bgzip writes them
const bgzipped = Buffer.concat([
  gzipSync(small),
  gzipSync(gene('eden', 900)),
  gzipSync(''),
])

type Respond = (res: http.ServerResponse) => void

function send(
  body: Buffer | string,
  headers: http.OutgoingHttpHeaders = {},
): Respond {
  return res => {
    res.writeHead(200, {
      'Content-Length': Buffer.byteLength(body),
      ...headers,
    })
    res.end(body)
  }
}

function sendHalf(body: Buffer | string, then: Respond): Respond {
  return res => {
    const bytes = Buffer.from(body)
    res.writeHead(200, { 'Content-Length': bytes.length })
    res.write(bytes.subarray(0, bytes.length / 2), () => {
      then(res)
    })
  }
}

let dir: string
let server: http.Server
let respond: Respond
let lastResponse: http.ServerResponse | undefined

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-write-trix-'))
  lastResponse = undefined
  server = http.createServer((_req, res) => {
    lastResponse = res
    respond(res)
  })
  server.listen(0)
  await once(server, 'listening')
})

afterEach(async () => {
  server.closeAllConnections()
  server.close()
  await once(server, 'close')
  fs.rmSync(dir, { recursive: true, force: true })
})

function url(pathname: string) {
  return `http://localhost:${(server.address() as AddressInfo).port}/${pathname}`
}

function write(uri: string, checkAbort?: () => void) {
  return writeTrixIndex({
    tracks: [{ trackId: 'genes', adapter: { type: 'Gff3TabixAdapter', uri } }],
    outDir: dir,
    name: 'genes',
    policy: { attributes: ['ID'] },
    checkAbort,
  })
}

function files() {
  const trix = path.join(dir, 'trix')
  return Object.fromEntries(
    fs
      .readdirSync(trix)
      .map(name => [name, fs.readFileSync(path.join(trix, name), 'utf8')]),
  )
}

function indexedNames() {
  return files()
    ['genes.ix']!.split('\n')
    .filter(Boolean)
    .map(line => line.split(' ')[0])
}

it("reads a uri relative to its baseUri, as a hosted config's track has", async () => {
  respond = send(small)
  await writeTrixIndex({
    tracks: [
      {
        trackId: 'genes',
        adapter: {
          type: 'Gff3Adapter',
          gffLocation: {
            uri: 'genes.gff3',
            baseUri: url('data/config.json'),
            locationType: 'UriLocation',
          },
        },
      },
    ],
    outDir: dir,
    name: 'genes',
    policy: { attributes: ['ID'] },
  })
  expect(lastResponse?.req.url).toBe('/data/genes.gff3')
  expect(files()['genes.ix']).toContain('brca1')
})

describe('the bytes, not the name, say whether a file is gzipped', () => {
  it.each<[string, string, Respond]>([
    ['gzipped at an extensionless URL', 'files/1234', send(gzipSync(small))],
    ['gzipped behind a query', 'get?file=x.gff3.gz', send(gzipSync(small))],
    ['plain under a .gz name', 'x.gff3.gz', send(small)],
    [
      'already decoded by fetch',
      'x.gff3.gz',
      send(gzipSync(small), { 'Content-Encoding': 'gzip' }),
    ],
    [
      'gzipped, its first byte arriving alone',
      'files/1234',
      res => {
        const bytes = gzipSync(small)
        res.write(bytes.subarray(0, 1))
        setTimeout(() => {
          res.end(bytes.subarray(1))
        }, 50)
      },
    ],
  ])('%s', async (_, pathname, response) => {
    respond = response
    await write(url(pathname))
    expect(indexedNames()).toEqual(['apol1', 'brca1'])
  })

  it('reads every member of a bgzipped file', async () => {
    respond = send(bgzipped)
    await write(url('files/1234'))
    expect(indexedNames()).toEqual(['apol1', 'brca1', 'eden'])
  })

  it('reads a local gzipped file under any name', async () => {
    fs.writeFileSync(path.join(dir, 'genes'), bgzipped)
    await write('genes')
    expect(indexedNames()).toEqual(['apol1', 'brca1', 'eden'])
  })

  it.each(['', '#', '\u001F'])('indexes nothing in %j', async text => {
    fs.writeFileSync(path.join(dir, 'x.gff3.gz'), text)
    await write('x.gff3.gz')
    expect(indexedNames()).toEqual([])
  })
})

describe('a run that does not finish', () => {
  let before: Record<string, string>

  beforeEach(async () => {
    respond = send(small)
    await write(url('x.gff3'))
    before = files()
    expect(Object.keys(before).sort()).toEqual([
      'genes.ix',
      'genes.ixx',
      'genes_meta.json',
    ])
    lastResponse = undefined
  })

  afterEach(() => {
    expect(files()).toEqual(before)
  })

  it.each([
    ['plain', 'x.gff3', large],
    ['gzipped', 'x.gff3.gz', gzipSync(large)],
  ])(
    'rejects when a %s download drops, leaving the old index',
    async (_, name, body) => {
      respond = sendHalf(body, res => {
        setTimeout(() => {
          res.destroy()
        }, 20)
      })
      await expect(write(url(name))).rejects.toThrow()
    },
  )

  it('rejects on a truncated gzip, leaving the old index', async () => {
    const whole = gzipSync(large)
    respond = send(whole.subarray(0, whole.length / 2))
    await expect(write(url('x.gff3.gz'))).rejects.toThrow()
  })

  it.each([
    ['plain', 'x.gff3', large],
    ['gzipped', 'x.gff3.gz', gzipSync(large)],
  ])(
    'closes a stalled %s download when cancelled, leaving the old index',
    async (_, name, body) => {
      respond = sendHalf(body, () => {})
      await expect(
        write(url(name), () => {
          if (lastResponse) {
            throw new Error('cancelled')
          }
        }),
      ).rejects.toThrow('cancelled')
      const res = lastResponse!
      if (!res.closed) {
        await once(res, 'close', { signal: AbortSignal.timeout(2000) })
      }
    },
  )
})
