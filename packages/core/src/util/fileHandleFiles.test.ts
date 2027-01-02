import {
  fileForHandleLocation,
  fileHandleBlobId,
  getFileFromCache,
  refreshFileHandleFiles,
  setFileInCache,
} from './fileHandleFiles.ts'

function handleYielding(getFile: () => Promise<File>) {
  return { getFile } as unknown as FileSystemFileHandle
}

test('a file edited on disk is read again when the page asks its handle', async () => {
  let onDisk = new File(['AAAA'], 'a.bed', { lastModified: 1 })
  setFileInCache(
    'edited',
    onDisk,
    handleYielding(async () => onDisk),
  )
  const before = fileHandleBlobId('edited')

  onDisk = new File(['BBBBBB'], 'a.bed', { lastModified: 2 })
  await refreshFileHandleFiles()

  expect(getFileFromCache('edited')).toBe(onDisk)
  expect(fileHandleBlobId('edited')).not.toBe(before)
})

test('an unchanged file keeps its snapshot', async () => {
  const held = new File(['AAAA'], 'a.bed', { lastModified: 1 })
  setFileInCache(
    'unchanged',
    held,
    handleYielding(
      async () => new File(['AAAA'], 'a.bed', { lastModified: 1 }),
    ),
  )
  await refreshFileHandleFiles()
  expect(getFileFromCache('unchanged')).toBe(held)
})

test('a file deleted and written again is read once it is back', async () => {
  const location = {
    locationType: 'FileHandleLocation' as const,
    name: 'a.bed',
    handleId: 'rewritten',
  }
  let onDisk: File | undefined = new File(['AAAA'], 'a.bed')
  setFileInCache(
    'rewritten',
    onDisk,
    handleYielding(async () => {
      if (!onDisk) {
        throw new Error('NotFoundError')
      }
      return onDisk
    }),
  )

  onDisk = undefined
  await refreshFileHandleFiles()
  expect(getFileFromCache('rewritten')).toBeUndefined()
  expect(() => fileForHandleLocation(location)).toThrow(
    'file ("a.bed") on this computer could not be read',
  )

  onDisk = new File(['BBBBBB'], 'a.bed')
  await refreshFileHandleFiles()
  expect(fileForHandleLocation(location)).toBe(onDisk)
})
