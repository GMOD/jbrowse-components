import PluginManager from '../PluginManager.ts'
import { adapterConfigCacheKey } from '../data_adapters/dataAdapterCache.ts'
import { noteFileHandleId } from '../util/fileHandleFiles.ts'
import { clearFileFromCache, setFileInCache } from '../util/tracks.ts'
import RpcMethodType, { convertFileHandleLocations } from './RpcMethodType.ts'
import { InternetAccount } from './models/InternetAccountModel.ts'

const pluginManager = new PluginManager()

class MockRpcMethodType extends RpcMethodType {
  async execute() {}
}

// Stub of AppRootModel that satisfies isAppRootModel and exposes a controllable
// internetAccounts list. The augment walk skips entirely when length === 0.
function withMockRootModel(internetAccountsCount: number) {
  const original = pluginManager.rootModel
  ;(pluginManager as { rootModel: unknown }).rootModel = {
    findAppropriateInternetAccount: () => undefined,
    internetAccounts: Array.from({ length: internetAccountsCount }, () => ({
      internetAccountId: 'mock',
    })),
  }
  return () => {
    ;(pluginManager as { rootModel: unknown }).rootModel = original
  }
}

test('augmentLocationObject walks and serializes URIs when internet accounts exist', async () => {
  const restore = withMockRootModel(1)
  try {
    const mockRpc = new MockRpcMethodType(pluginManager)
    mockRpc.serializeNewAuthArguments = jest.fn().mockReturnValue({
      locationType: 'UriLocation',
      uri: 'test',
      internetAccountId: 'HTTPBasicInternetAccount-test',
    })
    const locationInAdapter = {
      locationType: 'UriLocation',
      uri: 'test',
      internetAccountId: 'HTTPBasicInternetAccount-test',
    }
    const deeplyNestedLocation = {
      locationType: 'UriLocation',
      uri: 'test2',
      internetAccountId: 'HTTPBasicInternetAccount-test2',
    }

    await mockRpc.serializeArguments({
      adapter: {
        testLocation: locationInAdapter,
      },
      filters: [],
      signal: new AbortController().signal,
      randomProperty: 'randomstring',
      parentObject: {
        nestedObject: {
          arrayInNestedObject: [deeplyNestedLocation],
        },
      },
    })
    expect(mockRpc.serializeNewAuthArguments).toHaveBeenCalledTimes(2)
    expect(mockRpc.serializeNewAuthArguments).toHaveBeenCalledWith(
      locationInAdapter,
    )
    expect(mockRpc.serializeNewAuthArguments).toHaveBeenCalledWith(
      deeplyNestedLocation,
    )
  } finally {
    restore()
  }
})

test('a call sends no request of its own for the tokens it attaches', async () => {
  const account = InternetAccount.create({
    type: 'InternetAccount',
    configuration: { type: 'InternetAccount', internetAccountId: 'lab' },
  })
  account.storeToken('T')
  const fetchMock = jest.fn()
  globalThis.fetch = fetchMock
  const location = (uri: string) => ({ locationType: 'UriLocation', uri })
  const sent = await new MockRpcMethodType({
    rootModel: {
      internetAccounts: [account],
      findAppropriateInternetAccount: () => account,
    },
  } as unknown as PluginManager).serializeArguments({
    adapterConfig: {
      bamLocation: location('https://data.example.com/a.bam'),
      index: { location: location('https://data.example.com/a.bam.bai') },
    },
  })

  // jbrowse-plugin-apollo's worker reads the token from here
  const attached = {
    internetAccountPreAuthorization: { authInfo: { token: 'T' } },
  }
  expect(sent.adapterConfig).toMatchObject({
    bamLocation: attached,
    index: { location: attached },
  })
  expect(fetchMock).not.toHaveBeenCalled()
})

test('augmentLocationObject skips walk when no internet accounts and no file handles', async () => {
  // No rootModel set up → no internet accounts; no FileHandles in cache either
  const mockRpc = new MockRpcMethodType(pluginManager)
  mockRpc.serializeNewAuthArguments = jest.fn()
  await mockRpc.serializeArguments({
    adapter: {
      location: {
        locationType: 'UriLocation',
        uri: 'test',
      },
    },
  })
  expect(mockRpc.serializeNewAuthArguments).not.toHaveBeenCalled()
})

test('augmentLocationObject still walks when only file handles are present', async () => {
  const mockFile = new File(['x'], 'a.bam')
  setFileInCache('augment-walk-test', mockFile)
  try {
    const mockRpc = new MockRpcMethodType(pluginManager)
    mockRpc.serializeNewAuthArguments = jest.fn()
    const args: Record<string, unknown> = {
      adapter: {
        location: {
          locationType: 'FileHandleLocation',
          handleId: 'augment-walk-test',
          name: 'a.bam',
        },
      },
    }
    const result = await mockRpc.serializeArguments(args)
    // serialization owns its output (config snapshots that flow in are
    // read-only) — the conversion lands on the returned args, not the input
    expect(
      (
        (result.adapter as Record<string, unknown>).location as Record<
          string,
          unknown
        >
      ).locationType,
    ).toBe('BlobLocation')
    expect(
      (
        (args.adapter as Record<string, unknown>).location as Record<
          string,
          unknown
        >
      ).locationType,
    ).toBe('FileHandleLocation')
    expect(mockRpc.serializeNewAuthArguments).not.toHaveBeenCalled()
  } finally {
    clearFileFromCache('augment-walk-test')
  }
})

// Owning the arg tree must not throw on a function, and this is the test that
// says swapping in `structuredClone` is not available: the args reaching
// serialization still carry the `signal` and `statusCallback` (BaseRpcDriver
// strips them from the output, not the input, so the refName-map download can
// stop and report), and a real structuredClone throws DataCloneError on both.
// They pass through by reference; a value that is non-cloneable by mistake is still caught
// at the worker postMessage boundary.
test('augmentLocationObject tolerates non-cloneable args (functions) while owning the tree', async () => {
  const mockFile = new File(['x'], 'a.bam')
  setFileInCache('augment-fn-test', mockFile)
  try {
    const mockRpc = new MockRpcMethodType(pluginManager)
    const themeFn = (key: string) => `@media (min-width:${key})`
    const args: Record<string, unknown> = {
      adapter: {
        location: {
          locationType: 'FileHandleLocation',
          handleId: 'augment-fn-test',
          name: 'a.bam',
        },
      },
      theme: { breakpoints: { up: themeFn } },
      signal: new AbortController().signal,
    }

    const result = await mockRpc.serializeArguments(args)

    // file handle still converted on the owned output
    expect(
      (
        (result.adapter as Record<string, unknown>).location as Record<
          string,
          unknown
        >
      ).locationType,
    ).toBe('BlobLocation')
    // function passed through by reference (a real bug would surface at the
    // worker postMessage boundary; here we just verify owning doesn't throw)
    const theme = result.theme as { breakpoints: { up: unknown } }
    expect(theme.breakpoints.up).toBe(themeFn)
    expect(result.signal).toBe(args.signal)
    // input args untouched (config snapshots are read-only)
    expect(
      (
        (args.adapter as Record<string, unknown>).location as Record<
          string,
          unknown
        >
      ).locationType,
    ).toBe('FileHandleLocation')
  } finally {
    clearFileFromCache('augment-fn-test')
  }
})

// Structured-clone natives (typed arrays, a SharedArrayBuffer...)
// must survive owning by reference, not collapse to {} (Object.entries yields []).
test('augmentLocationObject passes structured-clone-native values through by reference', async () => {
  const mockFile = new File(['x'], 'a.bam')
  setFileInCache('augment-sab-test', mockFile)
  try {
    const mockRpc = new MockRpcMethodType(pluginManager)
    const bytes = new Uint8Array([1, 2, 3])
    const args: Record<string, unknown> = {
      adapter: {
        location: {
          locationType: 'FileHandleLocation',
          handleId: 'augment-sab-test',
          name: 'a.bam',
        },
      },
      bytes,
    }

    const result = await mockRpc.serializeArguments(args)

    expect(result.bytes).toBe(bytes)
  } finally {
    clearFileFromCache('augment-sab-test')
  }
})

describe('convertFileHandleLocations', () => {
  afterEach(() => {
    clearFileFromCache('test-handle-1')
    clearFileFromCache('test-handle-2')
    clearFileFromCache('test-handle-nested')
  })

  test('converts FileHandleLocation to BlobLocation in object property', () => {
    const mockFile = new File(['test content'], 'test.bam', {
      type: 'application/octet-stream',
    })
    setFileInCache('test-handle-1', mockFile)

    const obj = {
      adapter: {
        fileLocation: {
          locationType: 'FileHandleLocation',
          handleId: 'test-handle-1',
          name: 'test.bam',
        },
      },
    }
    const blobMap: Record<string, File> = {}

    convertFileHandleLocations(obj, blobMap)

    const converted = obj.adapter.fileLocation as any
    expect(converted.locationType).toBe('BlobLocation')
    expect(converted.name).toBe('test.bam')
    expect(converted.blobId).toBe(
      `fh-blob-test-handle-1@${mockFile.lastModified}:${mockFile.size}`,
    )
    expect(blobMap[converted.blobId]).toBe(mockFile)
  })

  test('converts FileHandleLocation in array', () => {
    const mockFile = new File(['test'], 'array-file.vcf')
    setFileInCache('test-handle-1', mockFile)

    const obj = {
      locations: [
        {
          locationType: 'FileHandleLocation',
          handleId: 'test-handle-1',
          name: 'array-file.vcf',
        },
      ],
    }
    const blobMap: Record<string, File> = {}

    convertFileHandleLocations(obj, blobMap)

    const converted = obj.locations[0] as any
    expect(converted.locationType).toBe('BlobLocation')
    expect(converted.name).toBe('array-file.vcf')
    expect(blobMap[converted.blobId]).toBe(mockFile)
  })

  test('converts multiple FileHandleLocations', () => {
    const mockFile1 = new File(['content1'], 'file1.bam')
    const mockFile2 = new File(['content2'], 'file2.bam.bai')
    setFileInCache('test-handle-1', mockFile1)
    setFileInCache('test-handle-2', mockFile2)

    const obj = {
      bamLocation: {
        locationType: 'FileHandleLocation',
        handleId: 'test-handle-1',
        name: 'file1.bam',
      },
      indexLocation: {
        locationType: 'FileHandleLocation',
        handleId: 'test-handle-2',
        name: 'file2.bam.bai',
      },
    }
    const blobMap: Record<string, File> = {}

    convertFileHandleLocations(obj, blobMap)

    expect((obj.bamLocation as any).locationType).toBe('BlobLocation')
    expect((obj.indexLocation as any).locationType).toBe('BlobLocation')
    expect(Object.keys(blobMap).length).toBe(2)
  })

  test('handles deeply nested FileHandleLocation', () => {
    const mockFile = new File(['nested'], 'nested.gff')
    setFileInCache('test-handle-nested', mockFile)

    const obj = {
      level1: {
        level2: {
          level3: {
            location: {
              locationType: 'FileHandleLocation',
              handleId: 'test-handle-nested',
              name: 'nested.gff',
            },
          },
        },
      },
    }
    const blobMap: Record<string, File> = {}

    convertFileHandleLocations(obj, blobMap)

    const converted = obj.level1.level2.level3.location as any
    expect(converted.locationType).toBe('BlobLocation')
    expect(blobMap[converted.blobId]).toBe(mockFile)
  })

  test('leaves non-FileHandleLocation objects unchanged', () => {
    const obj = {
      uriLocation: {
        locationType: 'UriLocation',
        uri: 'https://example.com/file.bam',
      },
      blobLocation: {
        locationType: 'BlobLocation',
        blobId: 'existing-blob',
        name: 'existing.bam',
      },
    }
    const blobMap: Record<string, File> = {}

    convertFileHandleLocations(obj, blobMap)

    expect(obj.uriLocation.locationType).toBe('UriLocation')
    expect(obj.blobLocation.locationType).toBe('BlobLocation')
    expect(obj.blobLocation.blobId).toBe('existing-blob')
    expect(Object.keys(blobMap).length).toBe(0)
  })

  test('throws error when file not in cache', () => {
    const obj = {
      location: {
        locationType: 'FileHandleLocation',
        handleId: 'nonexistent-handle',
        name: 'missing.bam',
      },
    }
    const blobMap: Record<string, File> = {}

    expect(() => {
      convertFileHandleLocations(obj, blobMap)
    }).toThrow('file ("missing.bam") was opened from a local disk')
  })

  test('handles circular references without infinite loop', () => {
    const mockFile = new File(['circular'], 'circular.bam')
    setFileInCache('test-handle-1', mockFile)

    const obj: Record<string, unknown> = {
      location: {
        locationType: 'FileHandleLocation',
        handleId: 'test-handle-1',
        name: 'circular.bam',
      },
    }
    obj.self = obj

    const blobMap: Record<string, File> = {}

    convertFileHandleLocations(obj, blobMap)

    const converted = obj.location as any
    expect(converted.locationType).toBe('BlobLocation')
    expect(Object.keys(blobMap).length).toBe(1)
  })
})

test('a file-handle track keys the same adapter on the main thread and in the worker', async () => {
  setFileInCache('keyed-test', new File(['x'], 'a.bed', { lastModified: 7 }))
  try {
    const adapter = {
      type: 'BedAdapter',
      bedLocation: {
        locationType: 'FileHandleLocation',
        handleId: 'keyed-test',
        name: 'a.bed',
      },
    }
    const sent = await new MockRpcMethodType(pluginManager).serializeArguments({
      adapter,
    })
    expect(adapterConfigCacheKey(sent.adapter as Record<string, unknown>)).toBe(
      adapterConfigCacheKey(adapter),
    )
  } finally {
    clearFileFromCache('keyed-test')
  }
})

test('a file handle this page cannot read is refused before it reaches the worker', async () => {
  noteFileHandleId('never-granted')
  await expect(
    new MockRpcMethodType(pluginManager).serializeArguments({
      adapter: {
        bedLocation: {
          locationType: 'FileHandleLocation',
          handleId: 'never-granted',
          name: 'b.bed',
        },
      },
    }),
  ).rejects.toThrow('b.bed')
})
