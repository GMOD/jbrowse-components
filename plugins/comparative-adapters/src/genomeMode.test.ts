import configSchema from './PAFAdapter/configSchema.ts'
import { genomeMode } from './genomeMode.ts'

const conf = (slots: Record<string, unknown>) => configSchema.create(slots)

const panSN = ['grape#1#chr1', 'peach#1#G1', 'cacao#1#I']

test('a file holding every configured prefix reads by name', () => {
  expect(
    genomeMode(conf({ assemblyNames: ['grape', 'peach', 'cacao'] }), panSN),
  ).toBe('name')
})

test('a file holding one configured prefix of several reads by name, leaving the rest to each query', () => {
  expect(
    genomeMode(conf({ assemblyNames: ['grape', 'peach', 'mistyped'] }), panSN),
  ).toBe('name')
})

test('two assemblies with no mapping read by column, PanSN names or not', () => {
  expect(genomeMode(conf({ assemblyNames: ['grape', 'peach'] }), panSN)).toBe(
    'column',
  )
  expect(
    genomeMode(
      conf({ queryAssembly: 'peach', targetAssembly: 'grape' }),
      panSN,
    ),
  ).toBe('column')
})

test('a mapping reads two assemblies by name', () => {
  expect(
    genomeMode(
      conf({
        assemblyNames: ['grape', 'peach'],
        assemblyNameToPanSN: { grape: 'grape' },
      }),
      panSN,
    ),
  ).toBe('name')
})

test('a mapped haplotype prefix is held by its own names', () => {
  expect(
    genomeMode(
      conf({
        assemblyNames: ['grapeHap1', 'peach'],
        assemblyNameToPanSN: { grapeHap1: 'grape#1' },
      }),
      panSN,
    ),
  ).toBe('name')
})

test('a two-genome file whose contigs carry a separator reads by column', () => {
  expect(
    genomeMode(conf({ assemblyNames: ['hg19', 'hg38'] }), [
      'scaffold#12',
      'chr1',
    ]),
  ).toBe('column')
})

test('a bare contig named like an assembly does not hold its prefix', () => {
  expect(
    genomeMode(conf({ assemblyNames: ['grape', 'grape'] }), ['grape', 'chr1']),
  ).toBe('column')
})

test('one listed assembly with no prefix held reads by column, its side the query', () => {
  expect(genomeMode(conf({ assemblyNames: ['grape'] }), ['chr1'])).toBe(
    'column',
  )
})

test('a config naming no assembly reads by name, since no column faces one', () => {
  expect(genomeMode(conf({}), panSN)).toBe('name')
})

test('three assemblies none of which the file holds throw rather than read columns', () => {
  expect(() =>
    genomeMode(conf({ assemblyNames: ['a', 'b', 'c'] }), panSN),
  ).toThrow(/No sequences in this file belong to assembly "a"/)
})

test('a PanSN mapping none of whose prefixes the file holds throws', () => {
  expect(() =>
    genomeMode(
      conf({
        assemblyNames: ['grape', 'peach'],
        assemblyNameToPanSN: { grape: 'Vitis' },
      }),
      ['chr1', 'G1'],
    ),
  ).toThrow(/carry no PanSN sample prefix/)
})
