import { matchFormat } from './formats.ts'

test('summary statistics in a .txt.gz or .txt.bgz open as GWASAdapter', () => {
  for (const name of ['sumstats.txt.gz', 'sumstats.txt.bgz']) {
    expect(matchFormat(name)?.spec).toMatchObject({
      adapterType: 'GWASAdapter',
    })
  }
})
