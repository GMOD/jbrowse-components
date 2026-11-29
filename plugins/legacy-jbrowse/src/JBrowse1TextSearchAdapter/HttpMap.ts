import { openLocation } from '@jbrowse/core/util/io'

import { atPath, locationPath, resolveDir } from '../location.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { FileLocation } from '@jbrowse/core/util/types'

/**
 * Helper class allows reading names index generated in JBrowse1
 * Adapted from https://github.com/GMOD/jbrowse/blob/master/src/JBrowse/Store/Hash.js
 */

const crcTable = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let j = 0; j < 8; j++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  crcTable[i] = c
}

function crc32(str: string) {
  let crc = 0xffffffff
  for (let i = 0; i < str.length; i++) {
    crc = crcTable[(crc ^ str.charCodeAt(i)) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

interface Meta {
  hashHexCharacters: number
  compress: number
  tracks: string[]
}

interface MetaFile {
  hash_bits: number
  compress: number
  track_names: string[]
}

export interface SearchResults {
  prefix: ({ name: string } | string)[]
  // generate-names.pl record: [name, trackIndex, ?, refName, start, end], start
  // 0-based and, in some records, a string
  exact: [string, number, string, string, number | string, number | string][]
}

export type IndexFile = Record<string, SearchResults | undefined>

function isMissingFile(error: unknown) {
  return /HTTP 404|ENOENT/.test(`${error}`)
}

export default class HttpMap {
  dir: FileLocation

  private pluginManager?: PluginManager

  private metaPromise: Promise<Meta> | undefined

  constructor(args: { location: FileLocation; pluginManager?: PluginManager }) {
    this.dir = resolveDir(args.location)
    this.pluginManager = args.pluginManager
  }

  /**
   * loads meta.json file from names directory and reads number of hash_bits used
   */
  async readMeta(): Promise<Meta> {
    this.metaPromise ??= this.loadFile<MetaFile>('meta.json')
      .then(meta => ({
        hashHexCharacters: Math.ceil(meta.hash_bits / 4),
        compress: meta.compress,
        tracks: meta.track_names,
      }))
      .catch((e: unknown) => {
        this.metaPromise = undefined
        throw e
      })
    return this.metaPromise
  }

  async getHashHexCharacters() {
    return (await this.readMeta()).hashHexCharacters
  }

  async getCompress() {
    return (await this.readMeta()).compress
  }

  async getTrackNames() {
    return (await this.readMeta()).tracks
  }

  /**
   * Returns contents of a bucket given a key
   * @param key - string
   */
  async get(key: string) {
    const bucket = await this.getBucket(key)
    return bucket[key]
  }

  /**
   * Returns a bucket given a key
   * @param key - string
   */
  async getBucket(key: string): Promise<IndexFile> {
    const bucketIdent = this.hash(key)
    const hexToDirPath = await this.hexToDirPath(bucketIdent)
    // generate-names.pl writes only the buckets that hold a name, so a missing
    // one is an empty bucket, as JBrowse 1's own Store/Hash reads it
    return this.loadFile<IndexFile>(hexToDirPath, {})
  }

  /**
   * Loads a file of the names directory by its path in it.
   * Returns response object with contents of the file
   * @param id - string
   * @param ifMissing - the contents a 404 stands for, if it is not an error
   */
  async loadFile<T>(id: string, ifMissing?: T): Promise<T> {
    const file = atPath(this.dir, `${locationPath(this.dir)}/${id}`)
    try {
      return JSON.parse(
        await openLocation(file, this.pluginManager).readFile('utf8'),
      ) as T
    } catch (error) {
      if (ifMissing !== undefined && isMissingFile(error)) {
        return ifMissing
      } else {
        throw error
      }
    }
  }

  /**
   * Returns the corresponding path of the file given a hex string
   * @param hex - hex string
   */
  async hexToDirPath(hex: string) {
    const { hashHexCharacters, compress } = await this.readMeta()
    if (!hashHexCharacters) {
      return ''
    }
    while (hex.length < 8) {
      hex = `0${hex}`
    }
    hex = hex.slice(8 - hashHexCharacters)
    const dirpath = []
    for (let i = 0; i < hex.length; i += 3) {
      dirpath.push(hex.slice(i, i + 3))
    }
    return `${dirpath.join('/')}.json${compress ? 'z' : ''}`
  }

  hash(data: string) {
    return crc32(data).toString(16).toLowerCase()
  }
}
