import { deriveAddAssemblyArgs } from './derive-add-assembly.ts'

test.each([
  'https://x.test/genome.fa.bgz',
  'https://x.test/genome.fas',
  'https://x.test/genome.fa?sig=abc',
])('the CLI guesses %s the way the format table does, so no --type', uri => {
  expect(deriveAddAssemblyArgs({ name: 'genome', uri })).toEqual([
    'add-assembly',
    uri,
    '--name',
    'genome',
  ])
})
