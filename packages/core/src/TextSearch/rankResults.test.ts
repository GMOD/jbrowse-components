import BaseResult from './BaseResults.ts'
import { rankResults } from './rankResults.ts'

// each hit is its names, its own first, as the trix adapter hands them over
function ranked(query: string, hits: string[][]) {
  return rankResults(
    hits.map(names => new BaseResult({ label: names[0]!, names })),
    query,
  ).map(r => r.getLabel())
}

function labelled(query: string, labels: string[]) {
  return rankResults(
    labels.map(label => new BaseResult({ label })),
    query,
  ).map(r => r.getLabel())
}

describe('rankResults', () => {
  it('puts the gene a query names over genes with a longer such name', () => {
    expect(
      ranked('p53', [
        ['LYN', 'JTK8', 'p53Lyn', 'p56Lyn'],
        ['TP63', 'AIS', 'p53CP', 'TP53CP'],
        ['TP53', 'BCC7', 'LFS1', 'P53'],
      ]),
    ).toEqual(['TP53', 'LYN', 'TP63'])
  })

  it("puts a gene's own name over another gene's synonym for it", () => {
    expect(
      ranked('kras', [
        ['NRAS', 'ALPS4', 'CMNS', 'KRAS', 'N-ras'],
        ['KRAS', 'K-RAS2B'],
      ]),
    ).toEqual(['KRAS', 'NRAS'])
  })

  it('leads with the gene known by more names when a synonym is shared', () => {
    expect(
      ranked('p16', [
        ['H3P10', 'p16'],
        ['CDKN2A', 'ARF', 'INK4', 'MTS1', 'P16'],
      ]),
    ).toEqual(['CDKN2A', 'H3P10'])
  })

  it('reads a name through its punctuation, case and spaces', () => {
    const genes = [
      ['HLA-DMB', 'D6S221E'],
      ['HLA-B', 'AS'],
      ['HMHB1', 'HB-1'],
    ]
    expect(ranked('hla b', genes)[0]).toBe('HLA-B')
    expect(ranked('hlab', genes)[0]).toBe('HLA-B')
    expect(ranked('HLA-B', genes)[0]).toBe('HLA-B')
  })

  it('tells apart two genes that differ in punctuation alone', () => {
    const genes = [['TRAV1-1', 'TCRAV1S1', 'TCRAV7S1'], ['TRAV11']]
    expect(ranked('trav11', genes)).toEqual(['TRAV11', 'TRAV1-1'])
    expect(ranked('TRAV1-1', genes)).toEqual(['TRAV1-1', 'TRAV11'])
  })

  it('does not take a word of a full name for a name', () => {
    expect(
      ranked('wrky', [
        ['RRS1', 'SLH1', 'ARABIDOPSIS THALIANA WRKY DOMAIN PROTEIN 52'],
        ['WRKY1', 'ZAP1'],
      ]),
    ).toEqual(['WRKY1', 'RRS1'])
  })

  it('reads the display string of a hit that lists no names', () => {
    const results = rankResults(
      [
        new BaseResult({ label: 'ENSG1' }),
        new BaseResult({ label: 'ENSG00000141510', displayString: 'TP53' }),
      ],
      'tp53',
    )
    expect(results[0]!.getLabel()).toBe('ENSG00000141510')
  })

  it('puts a whole word of a name over a name it begins', () => {
    expect(
      ranked('ras', [
        ['RASA1', 'GAP'],
        ['RASA2'],
        ['KRAS', 'C-K-RAS', 'K-Ras'],
      ]),
    ).toEqual(['KRAS', 'RASA1', 'RASA2'])
  })

  it('lists a family it begins shortest first, then in number order', () => {
    expect(
      ranked('hoxa', [
        ['Hoxa10', 'Hox-1.8', 'Hoxa-10'],
        ['Hoxa2'],
        ['Hoxa1', 'ERA1'],
        ['Hoxa9'],
      ]),
    ).toEqual(['Hoxa1', 'Hoxa2', 'Hoxa9', 'Hoxa10'])
  })

  it('drops nothing, a hit matching on text it does not carry included', () => {
    expect(labelled('eden splice', ['EDEN.1', 'EDEN.2'])).toEqual([
      'EDEN.1',
      'EDEN.2',
    ])
    expect(labelled('BRCA1', ['other', 'BRCA1', 'BRCA1 pseudogene'])).toEqual([
      'BRCA1',
      'BRCA1 pseudogene',
      'other',
    ])
  })

  it('believes an adapter that calls a hit exact without saying why', () => {
    const results = rankResults(
      [
        new BaseResult({ label: 'ENST00000380152' }),
        new BaseResult({ label: 'BRCA2', exact: true }),
      ],
      'fancd1',
    )
    expect(results[0]!.getLabel()).toBe('BRCA2')
  })

  it("keeps the adapter's order for ties and for a query with no letters", () => {
    const twice = [
      new BaseResult({ label: 'EDEN', trackId: 'b' }),
      new BaseResult({ label: 'EDEN', trackId: 'a' }),
    ]
    expect(rankResults(twice, 'eden').map(r => r.getTrackId())).toEqual([
      'b',
      'a',
    ])
    expect(labelled('...', ['bb', 'a'])).toEqual(['bb', 'a'])
    expect(labelled('anything', [])).toEqual([])
  })

  it('ranks a name written in another script', () => {
    expect(labelled('遺伝子', ['x遺伝子', '遺伝子2', '遺伝子'])).toEqual([
      '遺伝子',
      '遺伝子2',
      'x遺伝子',
    ])
  })
})
