import { LocalFile } from 'generic-filehandle2'

import { CachedFilehandle } from './RemoteFileWithRangeCache.ts'

import type {
  FilehandleOptions,
  GenericFilehandle,
  ReadFileOptions,
  ReadFileTextOptions,
  Stats,
} from 'generic-filehandle2'

/**
 * A file on this machine behind the range cache, keyed on the version of it on
 * disk when this handle first reads, as `fileHandleBlobId` keys a picked file:
 * a rewritten file opened again shares no ranges with the copy before it.
 */
export class LocalFileWithRangeCache implements GenericFilehandle {
  private file: LocalFile
  private opening: Promise<CachedFilehandle> | undefined

  constructor(localPath: string) {
    this.file = new LocalFile(localPath)
  }

  get source() {
    return this.file.source
  }

  private async open() {
    // eslint-disable-next-line no-restricted-syntax -- a file on disk
    const { ino, mtimeMs, size } = await this.file.stat()
    return new CachedFilehandle(
      this.file,
      `file://${this.source}@${ino}:${mtimeMs}:${size}`,
    )
  }

  private cached() {
    this.opening ??= this.open().catch((e: unknown) => {
      // a file that was missing may be there for the next read
      this.opening = undefined
      throw e
    })
    return this.opening
  }

  async read(length: number, position: number, opts?: FilehandleOptions) {
    const cached = await this.cached()
    return cached.read(length, position, opts)
  }

  readFile(options?: ReadFileOptions): Promise<Uint8Array<ArrayBuffer>>
  readFile(options: ReadFileTextOptions): Promise<string>
  async readFile(
    options?: ReadFileOptions | ReadFileTextOptions,
  ): Promise<Uint8Array<ArrayBuffer> | string> {
    const cached = await this.cached()
    return typeof options === 'string'
      ? cached.readFile(options)
      : cached.readFile(options)
  }

  async stat(): Promise<Stats> {
    const cached = await this.cached()
    // eslint-disable-next-line no-restricted-syntax -- a file on disk
    return cached.stat()
  }

  close() {
    return this.file.close()
  }
}
