import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import PluginManager from '@jbrowse/core/PluginManager'
import Authentication from '@jbrowse/plugin-authentication'

import { TextIndexRpcMethod } from './TextIndexRpcMethod.ts'

const TOKEN = 'dXNlcjpwYXNz'
const GFF_URL = 'https://data.example.com/private/genes.gff3'
const gff =
  '##gff-version 3\nctgA\tsrc\tgene\t100\t900\t.\t+\t.\tID=g1;Name=EDEN\n'

let indexRoot: string

beforeEach(() => {
  indexRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-index-rpc-'))
  // what a worker is to `isWebWorker`, so the account reads its token off the
  // location's pre-authorization rather than prompting
  Object.defineProperty(globalThis, 'WorkerGlobalScope', {
    value: class {},
    configurable: true,
  })
})

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'WorkerGlobalScope')
  fs.rmSync(indexRoot, { recursive: true, force: true })
  jest.restoreAllMocks()
})

// The location as it reaches the worker: RpcMethodType.serializeArguments has
// attached the sign-in on the main thread, as it does for every UriLocation an
// RPC carries
function signedInTrack() {
  return {
    trackId: 'private_genes',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'Gff3Adapter',
      gffLocation: {
        locationType: 'UriLocation' as const,
        uri: GFF_URL,
        internetAccountPreAuthorization: {
          internetAccountType: 'HTTPBasicInternetAccount',
          authInfo: {
            token: TOKEN,
            configuration: {
              type: 'HTTPBasicInternetAccount',
              internetAccountId: 'lab',
              name: 'Lab server',
              domains: ['data.example.com'],
              validateWithHEAD: false,
            },
          },
        },
      },
    },
  }
}

test('a file behind an HTTP Basic sign-in is indexed with the signed-in request', async () => {
  const sent: (string | null)[] = []
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_input, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization')
      sent.push(auth)
      return auth === `Basic ${TOKEN}`
        ? new Response(init?.method === 'HEAD' ? null : gff, {
            headers: { etag: '"v1"' },
          })
        : new Response('sign in first', { status: 401 })
    })

  // a worker's plugin manager: the account types, and no root model to find
  // an account on
  const pluginManager = new PluginManager([new Authentication()])
  pluginManager.createPluggableElements()

  const outDir = await new TextIndexRpcMethod(pluginManager).execute({
    sessionId: 'indexTracksSessionId',
    track: signedInTrack(),
    indexRoot,
    policy: { attributes: ['Name', 'ID'] },
  })

  expect(sent.length).toBeGreaterThan(0)
  expect(sent.every(auth => auth === `Basic ${TOKEN}`)).toBe(true)
  expect(
    fs.readFileSync(
      path.join(outDir, 'trix', 'private_genes-index.ix'),
      'utf8',
    ),
  ).toContain('eden')
})
