import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

const base = 'https://jbrowse.org/code/jb2/main/test_data/volvox'

export default function TrackShorthand() {
  return (
    <LinearGenomeView
      assembly={{
        name: 'volvox',
        uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
      }}
      tracks={[
        { trackId: 'genes', uri: `${base}/volvox.sort.gff3.gz` },
        {
          trackId: 'microarray',
          uri: `${base}/volvox_microarray.bw`,
          displayDefaults: {
            encoding: { y: { scale: { domainMin: 0, domainMax: 1000 } } },
          },
        },
        {
          trackId: 'breakends',
          uri: `${base}/volvox.dup.vcf.gz`,
          name: 'Breakends',
          displayDefaults: { encoding: { color: { value: 'purple' } } },
        },
        {
          type: 'FeatureTrack',
          trackId: 'gtf_genes',
          name: 'Genes (GTF)',
          assemblyNames: ['volvox'],
          adapter: {
            type: 'GtfAdapter',
            uri: `${base}/volvox_genes.gtf`,
            aggregateField: 'gene_name',
          },
        },
      ]}
      view={{
        loc: 'ctgA:1..50,000',
        tracks: ['genes', 'microarray', 'breakends', 'gtf_genes'],
      }}
    />
  )
}
