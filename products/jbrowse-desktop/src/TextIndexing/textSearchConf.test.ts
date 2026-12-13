import path from 'node:path'

import {
  createTextSearchConf,
  findTrackConfigToIndex,
} from './textSearchConf.ts'

describe('createTextSearchConf', () => {
  const outDir = '/some/dir'
  const trixBase = path.join(outDir, 'trix')

  it('generates correct file paths for a simple name', () => {
    const conf = createTextSearchConf('volvox-index', ['volvox'], outDir)
    expect(conf.ixFilePath).toEqual({
      localPath: path.join(trixBase, 'volvox-index.ix'),
      locationType: 'LocalPathLocation',
    })
    expect(conf.ixxFilePath).toEqual({
      localPath: path.join(trixBase, 'volvox-index.ixx'),
      locationType: 'LocalPathLocation',
    })
  })

  it('replaces slashes in name with underscores (original bug: track named "test A/B")', () => {
    // The trackId for a track named "test A/B" would contain a slash.
    // Previously createTextSearchConf used sanitize-filename which stripped
    // slashes, while runIxIxx used sanitizeForFilename which replaced with _.
    // This caused ENOENT when looking up the index file.
    const conf = createTextSearchConf('test_a/b-1234-index', ['volvox'], outDir)
    expect(conf.ixFilePath).toEqual({
      localPath: path.join(trixBase, 'test_a_b-1234-index.ix'),
      locationType: 'LocalPathLocation',
    })
    expect(conf.ixxFilePath).toEqual({
      localPath: path.join(trixBase, 'test_a_b-1234-index.ixx'),
      locationType: 'LocalPathLocation',
    })
  })

  it('replaces all Windows-invalid characters with underscores', () => {
    const conf = createTextSearchConf(
      String.raw`track\:*?"<>|name-index`,
      [],
      outDir,
    )
    expect(conf.ixFilePath).toEqual({
      localPath: path.join(trixBase, 'track________name-index.ix'),
      locationType: 'LocalPathLocation',
    })
  })
})

describe('findTrackConfigToIndex', () => {
  const tracks = [
    {
      trackId: 'gff-track',
      name: 'GFF Track',
      assemblyNames: ['hg19', 'hg38'],
      adapter: { type: 'Gff3Adapter' },
    },
    {
      trackId: 'unsupported-track',
      name: 'Other Track',
      assemblyNames: ['hg19'],
      adapter: { type: 'SomeOtherAdapter' },
    },
  ]

  it('throws when the trackId is not in the track list', () => {
    expect(() => findTrackConfigToIndex(tracks, 'nonexistent')).toThrow(
      'Track not found in session for trackId nonexistent',
    )
  })

  it('returns a supported track', () => {
    expect(findTrackConfigToIndex(tracks, 'gff-track').trackId).toBe(
      'gff-track',
    )
  })

  it('throws for a track whose adapter cannot be indexed', () => {
    expect(() => findTrackConfigToIndex(tracks, 'unsupported-track')).toThrow(
      'cannot be text-indexed',
    )
  })
})
