import { convertTrackConfig } from './jb1ToJb2.ts'

import type { Track } from './types.ts'

const dataRoot = {
  uri: 'https://example.com/data',
  locationType: 'UriLocation',
} as const

const at = (uri: string) => ({ uri, locationType: 'UriLocation' })

function track(overrides: Partial<Track> & { label: string }): Track {
  return overrides
}

describe('convertTrackConfig', () => {
  it('converts BAM track with default index', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        urlTemplate: 'reads.bam',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      dataRoot,
    )
    expect(result.type).toBe('AlignmentsTrack')
    expect(result.adapter?.type).toBe('BamAdapter')
    expect(result.adapter?.bamLocation).toEqual(
      at('https://example.com/data/reads.bam'),
    )
    expect(result.adapter?.index?.location).toEqual(
      at('https://example.com/data/reads.bam.bai'),
    )
    expect(result.adapter?.index?.indexType).toBeUndefined()
  })

  it('lists a track on this computer as unsupported unless the data directory is too', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const local = track({
      label: 'my_bam',
      urlTemplate: 'file://host/share/reads.bam',
      storeClass: 'JBrowse/Store/SeqFeature/BAM',
    })
    expect(convertTrackConfig(local, dataRoot)).toMatchObject({
      name: 'my_bam (Unsupported)',
      description: expect.stringContaining('//host/share/reads.bam'),
    })
    expect(
      convertTrackConfig(local, {
        uri: 'file:///data',
        locationType: 'UriLocation',
      }).adapter?.type,
    ).toBe('BamAdapter')
  })

  it('reads no file in the text of a track', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        key: 'T:/A ratio',
        metadata: { description: 'File: GSM123.bam' },
        urlTemplate: 'reads.bam',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      dataRoot,
    )
    expect(result.adapter?.type).toBe('BamAdapter')
  })

  it('names the index of a signed URL before its query', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        urlTemplate: 'https://x.test/reads.bam?sig=a',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      dataRoot,
    )
    expect(result.adapter?.index?.location).toEqual(
      at('https://x.test/reads.bam.bai?sig=a'),
    )
  })

  it('converts BAM track with explicit baiUrlTemplate', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        urlTemplate: 'reads.bam',
        baiUrlTemplate: 'reads.bam.custom.bai',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      dataRoot,
    )
    expect(result.adapter?.index?.location).toEqual(
      at('https://example.com/data/reads.bam.custom.bai'),
    )
    expect(result.adapter?.index?.indexType).toBeUndefined()
  })

  it('converts BAM track with CSI index', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        urlTemplate: 'reads.bam',
        csiUrlTemplate: 'reads.bam.csi',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      dataRoot,
    )
    expect(result.adapter?.index?.indexType).toBe('CSI')
    expect(result.adapter?.index?.location).toEqual(
      at('https://example.com/data/reads.bam.csi'),
    )
  })

  it('converts VCFTabix track with default tbi index', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_vcf',
        urlTemplate: 'variants.vcf.gz',
        storeClass: 'JBrowse/Store/SeqFeature/VCFTabix',
      }),
      dataRoot,
    )
    expect(result.type).toBe('VariantTrack')
    expect(result.adapter?.type).toBe('VcfTabixAdapter')
    expect(result.adapter?.vcfGzLocation).toEqual(
      at('https://example.com/data/variants.vcf.gz'),
    )
    expect(result.adapter?.index?.location).toEqual(
      at('https://example.com/data/variants.vcf.gz.tbi'),
    )
  })

  it('converts GFF3Tabix track', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_gff',
        urlTemplate: 'genes.gff.gz',
        storeClass: 'JBrowse/Store/SeqFeature/GFF3Tabix',
      }),
      dataRoot,
    )
    expect(result.type).toBe('FeatureTrack')
    expect(result.adapter?.type).toBe('Gff3TabixAdapter')
    expect(result.adapter?.index?.location).toEqual(
      at('https://example.com/data/genes.gff.gz.tbi'),
    )
  })

  it('converts BEDTabix track', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bed',
        urlTemplate: 'features.bed.gz',
        storeClass: 'JBrowse/Store/SeqFeature/BEDTabix',
      }),
      dataRoot,
    )
    expect(result.type).toBe('FeatureTrack')
    expect(result.adapter?.type).toBe('BedTabixAdapter')
    expect(result.adapter?.index?.location).toEqual(
      at('https://example.com/data/features.bed.gz.tbi'),
    )
  })

  it('converts NCList track', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_nclist',
        urlTemplate: 'features/{refseq}/trackData.json',
        storeClass: 'JBrowse/Store/SeqFeature/NCList',
      }),
      dataRoot,
    )
    expect(result.type).toBe('FeatureTrack')
    expect(result.adapter?.type).toBe('NCListAdapter')
  })

  it('converts BigWig XYPlot track', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bw',
        urlTemplate: 'signal.bw',
        type: 'JBrowse/View/Track/Wiggle/XYPlot',
        storeClass: 'JBrowse/Store/SeqFeature/BigWig',
      }),
      dataRoot,
    )
    expect(result.type).toBe('QuantitativeTrack')
    // on the display, not the track — a track-level slot is ignored
    expect(result.displays).toEqual([
      {
        type: 'LinearWiggleDisplay',
        displayId: `${result.trackId}-LinearWiggleDisplay`,
        mark: 'bar',
      },
    ])
  })

  it('converts BigWig Density track', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bw',
        urlTemplate: 'signal.bw',
        type: 'JBrowse/View/Track/Wiggle/Density',
        storeClass: 'JBrowse/Store/SeqFeature/BigWig',
      }),
      dataRoot,
    )
    expect(result.displays?.[0]?.mark).toBe('rect')
  })

  it('returns unsupported conf for VCFTribble', () => {
    const result = convertTrackConfig(
      track({
        label: 'old_vcf',
        urlTemplate: 'variants.vcf',
        storeClass: 'JBrowse/Store/SeqFeature/VCFTribble',
      }),
      dataRoot,
    )
    expect(result.name).toContain('old_vcf')
  })

  it.each([
    ['IndexedFasta', 'IndexedFastaAdapter'],
    ['BgzipIndexedFasta', 'BgzipFastaAdapter'],
    ['TwoBit', 'TwoBitAdapter'],
    ['UnindexedFasta', 'UnindexedFastaAdapter'],
  ])('converts a %s track to a ReferenceSequenceTrack', (store, adapter) => {
    const result = convertTrackConfig(
      track({
        label: 'seq',
        urlTemplate: 'genome.fa',
        storeClass: `JBrowse/Store/SeqFeature/${store}`,
      }),
      dataRoot,
    )
    expect(result.adapter?.type).toBe(adapter)
    expect(result.type).toBe('ReferenceSequenceTrack')
  })

  it('converts a plain BED track', () => {
    const result = convertTrackConfig(
      track({
        label: 'features',
        urlTemplate: 'features.bed',
        storeClass: 'JBrowse/Store/SeqFeature/BED',
      }),
      dataRoot,
    )
    expect(result.adapter?.type).toBe('BedAdapter')
    expect(result.type).toBe('FeatureTrack')
  })

  it('gives a track with no storeClass the type its guessed adapter draws', () => {
    const result = convertTrackConfig(
      track({ label: 'signal', urlTemplate: 'signal.bw' }),
      dataRoot,
    )
    expect(result.adapter?.type).toBe('BigWigAdapter')
    expect(result.type).toBe('QuantitativeTrack')
  })

  it('leaves a track whose filename says nothing as an unknown conf', () => {
    const result = convertTrackConfig(
      track({ label: 'mystery', urlTemplate: 'data.xyz' }),
      dataRoot,
    )
    expect(result.adapter?.type).toBeUndefined()
    expect(result.name).toContain('mystery')
  })

  it('converts FromConfig track without urlTemplate', () => {
    const result = convertTrackConfig(
      track({
        label: 'static',
        storeClass: 'JBrowse/Store/SeqFeature/FromConfig',
        features: [
          {
            seq_id: 'chr1',
            start: 0,
            end: 100,
            name: 'f1',
            strand: -1,
            type: 'gene',
          },
        ],
      }),
      dataRoot,
    )
    expect(result.type).toBe('FeatureTrack')
    expect(result.adapter?.type).toBe('FromConfigAdapter')
    expect(result.adapter?.features).toEqual([
      {
        refName: 'chr1',
        uniqueId: 'chr1:0-100:f1',
        start: 0,
        end: 100,
        name: 'f1',
        strand: -1,
        type: 'gene',
      },
    ])
  })

  it('uses key as track name when available', () => {
    const result = convertTrackConfig(
      track({
        label: 'internal_id',
        key: 'Display Name',
        urlTemplate: 'reads.bam',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      dataRoot,
    )
    expect(result.name).toBe('Display Name')
  })

  it('splits category on slash', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        urlTemplate: 'reads.bam',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
        category: 'Reads / Alignments',
      }),
      dataRoot,
    )
    expect(result.category).toEqual(['Reads', 'Alignments'])
  })

  it('gives a local data directory local files', () => {
    const result = convertTrackConfig(
      track({
        label: 'my_bam',
        urlTemplate: 'tracks/reads.bam',
        baiUrlTemplate: '/elsewhere/reads.bai',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
      }),
      { localPath: '/home/me/jb1/data', locationType: 'LocalPathLocation' },
    )
    expect(result.adapter?.bamLocation).toEqual({
      localPath: '/home/me/jb1/data/tracks/reads.bam',
      locationType: 'LocalPathLocation',
    })
    expect(result.adapter?.index?.location).toEqual({
      localPath: '/elsewhere/reads.bai',
      locationType: 'LocalPathLocation',
    })
  })

  it('keeps the data directory internet account on each file', () => {
    const result = convertTrackConfig(
      track({
        label: 'genes',
        urlTemplate: 'tracks/genes/{refseq}/trackData.json',
        storeClass: 'JBrowse/Store/SeqFeature/NCList',
      }),
      { ...dataRoot, internetAccountId: 'hubAccount' },
    )
    expect(result.adapter?.rootUrlTemplate).toEqual({
      uri: 'https://example.com/data/tracks/genes/{refseq}/trackData.json',
      internetAccountId: 'hubAccount',
      locationType: 'UriLocation',
    })
  })
})
