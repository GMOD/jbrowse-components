import { crc32, deflateRawSync } from 'node:zlib'

export const BGZF_EOF = Buffer.from(
  '1f8b08040000000000ff0600424302001b0003000000000000000000',
  'hex',
)

export function bgzfBlock(chunk: Buffer) {
  const body = deflateRawSync(chunk, { level: 0 })
  const header = Buffer.from('1f8b08040000000000ff0600424302000000', 'hex')
  header.writeUInt16LE(header.length + body.length + 8 - 1, 16)
  const trailer = Buffer.alloc(8)
  trailer.writeUInt32LE(crc32(chunk), 0)
  trailer.writeUInt32LE(chunk.length, 4)
  return Buffer.concat([header, body, trailer])
}
