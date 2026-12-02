import { resolveTrackId, trackCandidates } from './trackIds.ts'

import type { Track } from './fileInput.ts'

const tracks: Track[] = [
  { trackId: 'hg19-ncbiRefSeqCurated', name: 'NCBI RefSeq Curated' },
  { trackId: 'hg19-clinvarMain', name: 'ClinVar Main' },
  { trackId: 'hg19-phyloP100way', name: 'phyloP 100way' },
]

test('exact trackId resolves as-is', () => {
  expect(resolveTrackId(tracks, 'hg19-clinvarMain', 'hg19')).toBe(
    'hg19-clinvarMain',
  )
})

test('assembly-name prefix is filled in automatically', () => {
  expect(resolveTrackId(tracks, 'ncbiRefSeqCurated', 'hg19')).toBe(
    'hg19-ncbiRefSeqCurated',
  )
})

test('case-insensitive id and display-name matching', () => {
  expect(resolveTrackId(tracks, 'NCBIREFSEQCURATED', 'hg19')).toBe(
    'hg19-ncbiRefSeqCurated',
  )
  expect(resolveTrackId(tracks, 'clinvar main', 'hg19')).toBe(
    'hg19-clinvarMain',
  )
})

test('an id a track lists in aliases resolves to that track', () => {
  const renamed: Track[] = [
    ...tracks,
    { trackId: 'hg19-genes', name: 'Genes', aliases: ['hg19-oldGenes'] },
  ]
  expect(resolveTrackId(renamed, 'hg19-oldGenes', 'hg19')).toBe('hg19-genes')
  expect(resolveTrackId(renamed, 'oldGenes', 'hg19')).toBe('hg19-genes')
})

test('a miss throws with substring suggestions', () => {
  expect(() => resolveTrackId(tracks, 'clinvar', 'hg19')).toThrow(
    /Did you mean: hg19-clinvarMain/,
  )
})

test('a modifier glued onto the id names the separate-argument spelling', () => {
  expect(() =>
    resolveTrackId(tracks, 'hg19-clinvarMain:height:60', 'hg19'),
  ).toThrow(
    '--track "hg19-clinvarMain:height:60" not found in the config; modifiers follow the trackId as separate arguments: --track hg19-clinvarMain height:60',
  )
})

test('an unrelated miss throws without suggestions', () => {
  expect(() => resolveTrackId(tracks, 'nonexistent-xyz', 'hg19')).toThrow(
    /not found in the config$/,
  )
})

test("the sequence track answers to its own id and aliases, the app's default and the default unprefixed", () => {
  const candidates = trackCandidates(tracks, {
    name: 'hg19',
    sequence: { trackId: 'refseq', aliases: ['dna'] },
  })
  for (const token of [
    'refseq',
    'dna',
    'hg19-ReferenceSequenceTrack',
    'ReferenceSequenceTrack',
  ]) {
    expect(resolveTrackId(candidates, token, 'hg19')).toBe('refseq')
  }
  expect(
    resolveTrackId(
      trackCandidates(tracks, { name: 'hg19', sequence: {} }),
      'ReferenceSequenceTrack',
      'hg19',
    ),
  ).toBe('hg19-ReferenceSequenceTrack')
})
