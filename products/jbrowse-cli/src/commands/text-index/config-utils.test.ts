import { parseCommaSeparatedString } from '../../utils.ts'
import {
  getAssemblyNames,
  getTrackConfigs,
  prepareIndexDriverFlags,
} from './config-utils.ts'

import type { Assembly, Config } from '../../base.ts'

describe('parseCommaSeparatedString', () => {
  test('returns empty array for undefined', () => {
    expect(parseCommaSeparatedString(undefined)).toEqual([])
  })

  test('returns empty array for empty string', () => {
    expect(parseCommaSeparatedString('')).toEqual([])
  })

  test('parses comma-separated values', () => {
    expect(parseCommaSeparatedString('a,b,c')).toEqual(['a', 'b', 'c'])
  })

  test('trims whitespace', () => {
    expect(parseCommaSeparatedString(' a , b , c ')).toEqual(['a', 'b', 'c'])
  })
})

test('an empty --exclude excludes nothing, and an absent one is the default', () => {
  const policy = (exclude?: string) =>
    prepareIndexDriverFlags({ attributes: 'Name', exclude }).policy
  expect(policy('').exclude).toEqual([])
  expect(policy('CDS,exon').exclude).toEqual(['CDS', 'exon'])
  expect(policy().exclude).toBeUndefined()
})

jest.spyOn(console, 'log').mockImplementation(() => {})

describe('getTrackConfigs', () => {
  const mockConfig: Config = {
    assemblies: [{ name: 'test_assembly' } as Assembly],
    tracks: [
      {
        trackId: 'gff3_track',
        name: 'GFF3 Track',
        assemblyNames: ['test_assembly'],
        adapter: {
          type: 'Gff3TabixAdapter',
          gffGzLocation: { uri: 'test.gff3.gz' },
        },
      },
      {
        trackId: 'vcf_track',
        name: 'VCF Track',
        assemblyNames: ['test_assembly'],
        adapter: {
          type: 'VcfTabixAdapter',
          vcfGzLocation: { uri: 'test.vcf.gz' },
        },
      },
      {
        trackId: 'bam_track',
        name: 'BAM Track',
        assemblyNames: ['test_assembly'],
        adapter: { type: 'BamAdapter', bamLocation: { uri: 'test.bam' } },
      },
      {
        trackId: 'other_assembly_track',
        name: 'Other Assembly Track',
        assemblyNames: ['other_assembly'],
        adapter: {
          type: 'Gff3TabixAdapter',
          gffGzLocation: { uri: 'other.gff3.gz' },
        },
      },
    ],
  }

  test('returns all supported tracks when trackIds is undefined', () => {
    const tracks = getTrackConfigs(mockConfig, undefined, 'test_assembly')
    expect(tracks.map(t => t.trackId)).toEqual(['gff3_track', 'vcf_track'])
  })

  test('a track naming its assembly by an alias belongs to it', () => {
    const aliased: Config = {
      assemblies: [{ name: 'GRCh38', aliases: ['hg38'] } as Assembly],
      tracks: [{ ...mockConfig.tracks![0]!, assemblyNames: ['hg38'] }],
    }
    expect(getTrackConfigs(aliased, undefined, 'GRCh38')).toHaveLength(1)
    expect(getTrackConfigs(aliased, undefined, 'hg38')).toHaveLength(1)
  })

  test('a track with no assemblyNames is on the only assembly', () => {
    const { assemblyNames: _, ...bare } = mockConfig.tracks![0]!
    const tracks = getTrackConfigs(
      { assemblies: mockConfig.assemblies, tracks: [bare] },
      undefined,
      'test_assembly',
    )
    expect(tracks.map(t => t.assemblyNames)).toEqual([['test_assembly']])
  })

  test('a track with no assemblyNames is skipped beside two assemblies', () => {
    const { assemblyNames: _, ...bare } = mockConfig.tracks![0]!
    const twoAssemblies: Config = {
      assemblies: [{ name: 'a' } as Assembly, { name: 'b' } as Assembly],
      tracks: [bare],
    }
    expect(getTrackConfigs(twoAssemblies, undefined, 'a')).toEqual([])
  })

  test('returns all supported tracks when trackIds is empty array', () => {
    const tracks = getTrackConfigs(mockConfig, [], 'test_assembly')
    expect(tracks.map(t => t.trackId)).toEqual(['gff3_track', 'vcf_track'])
  })

  test('returns specific tracks when trackIds provided', () => {
    const tracks = getTrackConfigs(mockConfig, ['gff3_track'], 'test_assembly')
    expect(tracks.map(t => t.trackId)).toEqual(['gff3_track'])
  })

  test('filters by assembly name', () => {
    const tracks = getTrackConfigs(mockConfig, undefined, 'other_assembly')
    expect(tracks.map(t => t.trackId)).toEqual(['other_assembly_track'])
  })

  test('excludes tracks via excludeTrackIds', () => {
    const tracks = getTrackConfigs(mockConfig, undefined, 'test_assembly', [
      'gff3_track',
    ])
    expect(tracks.map(t => t.trackId)).toEqual(['vcf_track'])
  })

  test('skips tracks with metadata.skipTextIndex', () => {
    const config: Config = {
      assemblies: [{ name: 'test_assembly' } as Assembly],
      tracks: [
        ...mockConfig.tracks!,
        {
          trackId: 'skipped_gff3_track',
          name: 'Skipped GFF3 Track',
          assemblyNames: ['test_assembly'],
          metadata: { skipTextIndex: true },
          adapter: {
            type: 'Gff3TabixAdapter',
            gffGzLocation: { uri: 'skipped.gff3.gz' },
          },
        },
      ],
    }
    const tracks = getTrackConfigs(config, undefined, 'test_assembly')
    expect(tracks.map(t => t.trackId)).toEqual(['gff3_track', 'vcf_track'])
  })

  test('returns empty array when no tracks in config', () => {
    const emptyConfig: Config = { assemblies: [] }
    const tracks = getTrackConfigs(emptyConfig, undefined, 'test_assembly')
    expect(tracks).toEqual([])
  })

  test('filters out unsupported adapter types', () => {
    const tracks = getTrackConfigs(mockConfig, undefined, 'test_assembly')
    expect(tracks.every(t => t.adapter?.type !== 'BamAdapter')).toBe(true)
  })
})

describe('getAssemblyNames', () => {
  test('extracts assembly names from config.assemblies', () => {
    const config: Config = {
      assemblies: [{ name: 'asm1' } as Assembly, { name: 'asm2' } as Assembly],
    }
    expect(getAssemblyNames(config)).toEqual(['asm1', 'asm2'])
  })

  test('extracts assembly name from config.assembly (single)', () => {
    const config: Config = {
      assembly: { name: 'single_asm' } as Config['assembly'],
    }
    expect(getAssemblyNames(config)).toEqual(['single_asm'])
  })

  test('uses the provided assemblies over the config list', () => {
    const config: Config = {
      assemblies: [{ name: 'asm1' } as Assembly, { name: 'asm2' } as Assembly],
    }
    expect(getAssemblyNames(config, 'asm2')).toEqual(['asm2'])
  })

  test('maps an alias to its assembly name, once however many names reach it', () => {
    const config: Config = {
      assemblies: [{ name: 'GRCh38', aliases: ['hg38'] } as Assembly],
    }
    expect(getAssemblyNames(config, 'hg38,GRCh38')).toEqual(['GRCh38'])
  })

  test('throws on an assembly the config does not have', () => {
    const config: Config = {
      assemblies: [{ name: 'asm1' } as Assembly],
    }
    expect(() => getAssemblyNames(config, 'asm1,custom1')).toThrow(
      'Assembly "custom1" is not in the config (asm1)',
    )
  })

  test('throws when no assemblies found', () => {
    const config: Config = {}
    expect(() => getAssemblyNames(config)).toThrow('No assemblies found')
  })
})
