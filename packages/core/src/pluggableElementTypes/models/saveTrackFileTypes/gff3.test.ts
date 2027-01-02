import SimpleFeature from '../../../util/simpleFeature.ts'
import { formatMultiLevelFeat, stringifyGFF3 } from './gff3.ts'

import type { Feature } from '../../../util/simpleFeature.ts'

// Helper function to create a feature, ensuring a unique ID is set
// for the SimpleFeature instance while using data.id for GFF3 attributes.
function createFeature(data: Record<string, any>): SimpleFeature {
  if (!data.id) {
    throw new Error('Test feature data must have an id')
  }
  return new SimpleFeature({ id: `${data.id}-unique`, data })
}

const noCircular = { circularLengths: new Map<string, number>() }

// Helper function to check GFF3 output using snapshot testing.
function expectGff3Snapshot(features: Feature[]) {
  expect(stringifyGFF3({ ...noCircular, features })).toMatchSnapshot()
}

describe('GFF3 export', () => {
  it('can export a simple feature', () => {
    const f = createFeature({
      id: 'test',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
      name: 'gene1',
      source: 'test',
    })
    expectGff3Snapshot([f])
  })

  it('can export a feature with score and strand', () => {
    const f = createFeature({
      id: 'test2',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
      score: 100,
      strand: -1,
    })
    expectGff3Snapshot([f])
  })

  it('can export a feature with a subfeature', () => {
    const f = createFeature({
      id: 'gene1',
      refName: 'chr1',
      start: 100,
      end: 900,
      type: 'gene',
      subfeatures: [
        {
          id: 'exon1',
          start: 100,
          end: 200,
          type: 'exon',
        },
        {
          id: 'exon2',
          start: 800,
          end: 900,
          type: 'exon',
        },
      ],
    })
    expectGff3Snapshot([f])
  })

  it('can export a feature with multiple levels of subfeatures', () => {
    const f = createFeature({
      id: 'gene1',
      refName: 'chr1',
      start: 100,
      end: 900,
      type: 'gene',
      subfeatures: [
        {
          id: 'mrna1',
          start: 100,
          end: 900,
          type: 'mRNA',
          subfeatures: [
            {
              id: 'exon1',
              start: 100,
              end: 200,
              type: 'exon',
            },
            {
              id: 'exon2',
              start: 800,
              end: 900,
              type: 'exon',
            },
          ],
        },
      ],
    })
    expectGff3Snapshot([f])
  })

  it('handles various attribute types', () => {
    const f = createFeature({
      id: 'test3',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'tf_binding_site',
      note: 'some note',
      alias: ['a', 'b'],
      custom: { foo: 'bar' },
      empty_array: [],
      undef: undefined,
      null_val: null,
    })
    expectGff3Snapshot([f])
  })

  it('URL encodes special characters in attribute values', () => {
    const f = createFeature({
      id: 'test4',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
      note: 'contains;semicolon=equals,comma&ampersand%percent',
      description: 'has\ttab\nnewline\rcarriage',
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    // Check that special characters are encoded
    expect(result).toContain('%3B') // semicolon
    expect(result).toContain('%3D') // equals
    expect(result).toContain('%2C') // comma
    expect(result).toContain('%26') // ampersand
    expect(result).toContain('%25') // percent
    expect(result).toContain('%09') // tab
    expect(result).toContain('%0A') // newline
    expect(result).toContain('%0D') // carriage return
    expect(result).toMatchSnapshot()
  })

  it('outputs ID before Parent in attributes', () => {
    const f = createFeature({
      id: 'child1',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'exon',
    })
    const result = formatMultiLevelFeat({ feature: f, parentId: 'parent1' })
    // ID should come before Parent
    const idIndex = result.indexOf('ID=child1')
    const parentIndex = result.indexOf('Parent=parent1')
    expect(idIndex).toBeLessThan(parentIndex)
    expect(result).toContain('ID=child1;Parent=parent1')
  })

  it("writes no Name for a name its Target's accession derives", () => {
    const f = createFeature({
      id: 'aln1',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'match',
      name: 'NG_1.1',
      target: 'NG_1.1 1 100 +',
    })
    expect(stringifyGFF3({ ...noCircular, features: [f] })).not.toContain(
      'Name=',
    )
  })

  it('writes a Name that differs from the Target accession', () => {
    const f = createFeature({
      id: 'aln2',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'match',
      name: 'aln2',
      target: 'NG_1.1 1 100 +',
    })
    expect(stringifyGFF3({ ...noCircular, features: [f] })).toContain(
      'Name=aln2',
    )
  })

  it('returns just header for empty features array', () => {
    const result = stringifyGFF3({ ...noCircular, features: [] })
    expect(result).toBe('##gff-version 3')
  })

  it('handles phase attribute correctly', () => {
    const f = createFeature({
      id: 'cds1',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'CDS',
      phase: 0,
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    // Phase of 0 should be output, not replaced with '.'
    expect(result).toContain('\t0\t')
  })

  it('handles score of 0 correctly', () => {
    const f = createFeature({
      id: 'feat1',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'match',
      score: 0,
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    // Score of 0 should be output, not replaced with '.'
    const fields = result.split('\n', 2)[1]!.split('\t')
    expect(fields[5]).toBe('0')
  })

  it('handles both note and description without collision', () => {
    const f = createFeature({
      id: 'test_collision',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
      note: 'this is the note',
      description: 'this is the description',
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    // description becomes Note, note becomes note2 to avoid collision
    expect(result).toContain('Note=this is the description')
    expect(result).toContain('note2=this is the note')
    expect(result).not.toMatch(/Note=.*Note=/)
  })

  it('filters out null and undefined attribute values', () => {
    const f = createFeature({
      id: 'test5',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
      valid_attr: 'valid',
      null_attr: null,
      undefined_attr: undefined,
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    expect(result).toContain('valid_attr=valid')
    expect(result).not.toContain('null_attr')
    expect(result).not.toContain('undefined_attr')
  })

  it('manufactures an ID for a parent lacking one so children can reference it', () => {
    // mimics non-GFF3 sources like BigBed aggregated genes: the parent has a
    // uniqueId but no `id` attribute in its data
    const f = new SimpleFeature({
      id: 'synth-parent',
      data: {
        refName: 'chr1',
        start: 100,
        end: 900,
        type: 'gene',
        name: 'gene1',
        subfeatures: [
          {
            id: 'exon1',
            start: 100,
            end: 200,
            type: 'exon',
          },
        ],
      },
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    // parent gets ID from its uniqueId, child references the same value
    expect(result).toContain('ID=synth-parent')
    expect(result).toContain('Parent=synth-parent')
  })

  it('does not manufacture an ID for a childless feature lacking one', () => {
    const f = new SimpleFeature({
      id: 'leaf-unique',
      data: {
        refName: 'chr1',
        start: 100,
        end: 200,
        type: 'gene',
        name: 'gene1',
      },
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    expect(result).not.toContain('ID=')
    expect(result).toContain('Name=gene1')
  })

  it('computes missing CDS phase from cumulative length (+ strand)', () => {
    const f = createFeature({
      id: 'mrna1',
      refName: 'chr1',
      start: 0,
      end: 300,
      type: 'mRNA',
      strand: 1,
      subfeatures: [
        // 100bp CDS → phase 0
        { id: 'cds1', start: 0, end: 100, type: 'CDS' },
        // cumulative 100, (3 - 100%3)%3 = 2
        { id: 'cds2', start: 200, end: 280, type: 'CDS' },
      ],
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    const cdsLines = result.split('\n').filter(l => l.includes('\tCDS\t'))
    expect(cdsLines[0]).toContain('\t0\tID=cds1')
    expect(cdsLines[1]).toContain('\t2\tID=cds2')
  })

  it('computes missing phase for a CDS spelled in lowercase', () => {
    const f = createFeature({
      id: 'mrna1',
      refName: 'chr1',
      start: 0,
      end: 300,
      strand: 1,
      type: 'mRNA',
      subfeatures: [
        { id: 'cds1', start: 0, end: 100, type: 'cds' },
        { id: 'cds2', start: 200, end: 300, type: 'cds' },
      ],
    })
    const phases = stringifyGFF3({ ...noCircular, features: [f] })
      .split('\n')
      .map(line => line.split('\t'))
      .filter(cols => cols[2] === 'cds')
      .map(cols => cols[7])
    expect(phases).toEqual(['0', '2'])
  })

  it('computes missing CDS phase in translation order (- strand)', () => {
    const f = createFeature({
      id: 'mrna1',
      refName: 'chr1',
      start: 0,
      end: 300,
      type: 'mRNA',
      strand: -1,
      subfeatures: [
        // on - strand the 3'-most (rightmost) CDS translates first → phase 0
        { id: 'cds1', start: 0, end: 80, type: 'CDS' },
        { id: 'cds2', start: 200, end: 300, type: 'CDS' },
      ],
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    const byId = (id: string) =>
      result.split('\n').find(l => l.includes(`ID=${id}`))!
    // cds2 (100bp) translates first → phase 0; cds1 → (3 - 100%3)%3 = 2
    expect(byId('cds2')).toContain('\t0\tID=cds2')
    expect(byId('cds1')).toContain('\t2\tID=cds1')
  })

  it('does not override a CDS phase that is already present', () => {
    const f = createFeature({
      id: 'mrna1',
      refName: 'chr1',
      start: 0,
      end: 300,
      type: 'mRNA',
      strand: 1,
      subfeatures: [
        { id: 'cds1', start: 0, end: 100, type: 'CDS', phase: 1 },
        { id: 'cds2', start: 200, end: 280, type: 'CDS' },
      ],
    })
    const result = stringifyGFF3({ ...noCircular, features: [f] })
    const byId = (id: string) =>
      result.split('\n').find(l => l.includes(`ID=${id}`))!
    // present phase preserved, missing one still filled
    expect(byId('cds1')).toContain('\t1\tID=cds1')
    expect(byId('cds2')).toContain('\t2\tID=cds2')
  })

  it('handles deeply nested subfeatures', () => {
    const f = createFeature({
      id: 'gene1',
      refName: 'chr1',
      start: 0,
      end: 10000,
      type: 'gene',
      subfeatures: [
        {
          id: 'mrna1',
          start: 0,
          end: 10000,
          type: 'mRNA',
          subfeatures: [
            {
              id: 'exon1',
              start: 0,
              end: 500,
              type: 'exon',
            },
            {
              id: 'cds1',
              start: 100,
              end: 400,
              type: 'CDS',
              phase: 0,
            },
            {
              id: 'exon2',
              start: 9500,
              end: 10000,
              type: 'exon',
            },
            {
              id: 'cds2',
              start: 9500,
              end: 9800,
              type: 'CDS',
              phase: 2,
            },
          ],
        },
      ],
    })
    expectGff3Snapshot([f])
  })
})

describe('GFF3 export across a circular origin', () => {
  const onChrM = { circularLengths: new Map([['chrM', 16569]]) }

  const gene = () =>
    createFeature({
      id: 'gene1',
      refName: 'chrM',
      start: 16000,
      end: 17169,
      strand: 1,
      type: 'gene',
      subfeatures: [
        {
          id: 'cds1',
          type: 'CDS',
          start: 16050,
          end: 16400,
          strand: 1,
          phase: 0,
        },
        {
          id: 'cds2',
          type: 'CDS',
          start: 16450,
          end: 17100,
          strand: 1,
          phase: 2,
        },
      ],
    })

  it('declares the sequence circular and writes the feature once, its end past the origin', () => {
    expect(
      stringifyGFF3({ ...onChrM, features: [gene()] }).split('\n'),
    ).toEqual([
      '##gff-version 3',
      'chrM\t.\tregion\t1\t16569\t.\t.\t.\tID=chrM;Is_circular=true',
      'chrM\t.\tgene\t16001\t17169\t.\t+\t.\tID=gene1',
      'chrM\t.\tCDS\t16051\t16400\t.\t+\t0\tID=cds1;Parent=gene1',
      'chrM\t.\tCDS\t16451\t17100\t.\t+\t2\tID=cds2;Parent=gene1',
    ])
  })

  it('writes no second declaration when the export holds one', () => {
    const region = createFeature({
      id: 'chrM',
      refName: 'chrM',
      start: 0,
      end: 16569,
      type: 'region',
      is_circular: 'true',
    })
    const result = stringifyGFF3({ ...onChrM, features: [region, gene()] })
    expect(result.match(/Is_circular/g)).toHaveLength(1)
  })

  it('declares nothing for a feature past the end of a sequence the data does not declare circular', () => {
    expect(stringifyGFF3({ ...noCircular, features: [gene()] })).not.toContain(
      'Is_circular',
    )
  })

  it('declares nothing for a sequence no feature runs past the end of', () => {
    const f = createFeature({
      id: 'gene2',
      refName: 'chrM',
      start: 100,
      end: 200,
      type: 'gene',
    })
    expect(stringifyGFF3({ ...onChrM, features: [f] })).not.toContain(
      'Is_circular',
    )
  })
})

describe('formatMultiLevelFeat', () => {
  it('formats a simple feature correctly', () => {
    const f = new SimpleFeature({
      id: 'test-unique',
      data: {
        id: 'test_feat',
        refName: 'chr1',
        type: 'gene',
        start: 100,
        end: 200,
        strand: 1,
        source: 'test',
      },
    })
    const result = formatMultiLevelFeat({ feature: f })
    expect(result).toContain(
      'chr1\ttest\tgene\t101\t200\t.\t+\t.\tID=test_feat',
    )
  })

  it('inherits refName from parent for subfeatures', () => {
    const f = new SimpleFeature({
      id: 'test-unique',
      data: {
        id: 'exon1',
        type: 'exon',
        start: 100,
        end: 200,
      },
    })
    const result = formatMultiLevelFeat({
      feature: f,
      parentId: 'parent1',
      parentRef: 'chr5',
    })
    expect(result).toContain('chr5\t')
    expect(result).toContain('Parent=parent1')
  })
})

describe('rows and the parents a file names for them', () => {
  const saved = (...features: Record<string, unknown>[]) =>
    stringifyGFF3({
      ...noCircular,
      features: features.map(
        (data, i) =>
          new SimpleFeature({
            uniqueId: `f${i}`,
            refName: 'c',
            start: 0,
            end: 900,
            ...data,
          }),
      ),
    })
      .split('\n')
      .slice(1)
      .map(line => {
        const [, , type, start, end, , , phase, attributes] = line.split('\t')
        return [type, start, end, phase, attributes].join(' ')
      })
  const row = (type: string, start: number, end: number, more = {}) => ({
    uniqueId: `${type}-${start}`,
    type,
    start,
    end,
    ...more,
  })

  it('writes a line the file repeats as often as the file does', () => {
    const block = row('block', 9, 20)
    expect(saved(block, block, row('block', 29, 40))).toEqual([
      'block 10 20 . ',
      'block 10 20 . ',
      'block 30 40 . ',
    ])
  })

  it('writes a row of several parents under each, but one an adapter moved, or a transcript, once', () => {
    const exon = row('exon', 0, 90, { parent: ['t', 'u'] })
    const mRNA = (id: string, more = {}) => row('mRNA', 0, 900, { id, ...more })
    expect(
      saved(
        {
          id: 'g',
          type: 'gene',
          subfeatures: [
            mRNA('t', { subfeatures: [exon] }),
            mRNA('u', { subfeatures: [exon] }),
            row('CDS', 0, 60, { id: 'c', parent: 't', phase: 0 }),
          ],
        },
        {
          id: 'o',
          type: 'operon',
          subfeatures: [
            mRNA('s', {
              parent: ['o', 'g', 'unsaved'],
              subfeatures: [row('exon', 0, 90, { parent: 's' })],
            }),
          ],
        },
      ),
    ).toEqual([
      'gene 1 900 . ID=g',
      'mRNA 1 900 . ID=t;Parent=g',
      'exon 1 90 . Parent=t',
      'mRNA 1 900 . ID=u;Parent=g',
      'exon 1 90 . Parent=u',
      'CDS 1 60 0 ID=c;Parent=t',
      'operon 1 900 . ID=o',
      'mRNA 1 900 . ID=s;Parent=o,g',
      'exon 1 90 . Parent=s',
    ])
  })

  it('names no parent the save does not hold', () => {
    expect(
      saved({
        type: 'transcript',
        subfeatures: [row('exon', 0, 90, { parent: 't1' })],
      }),
    ).toEqual(['transcript 1 900 . ID=f0', 'exon 1 90 . Parent=f0'])
    expect(saved({ id: 'b', type: 'gene', parent: 'operon' })).toEqual([
      'gene 1 900 . ID=b',
    ])
  })
})

describe('a feature over several lines, which a reader gives a child per line', () => {
  const columns = (features: Feature[]) =>
    stringifyGFF3({ ...noCircular, features })
      .split('\n')
      .slice(1)
      .map(line => line.split('\t'))
      .map(([, , type, start, end, , , , attributes]) =>
        [type, start, end, attributes].join(' '),
      )
  const line = (type: string, start: number, end: number, more = {}) => ({
    uniqueId: `${type}${start}`,
    type,
    start,
    end,
    ...more,
  })

  it('writes those lines, its other children under them, and no line of its own', () => {
    const f = createFeature({
      id: 'g',
      ...line('gene', 0, 900),
      refName: 'c',
      subfeatures: [
        line('CDS', 0, 900, {
          id: 'pp',
          subfeatures: [
            line('CDS', 0, 400, { id: 'pp' }),
            line('CDS', 399, 900, { id: 'pp' }),
            line('mat_peptide', 0, 90, { id: 'm' }),
          ],
        }),
      ],
    })
    expect(columns([f])).toEqual([
      'gene 1 900 ID=g',
      'CDS 1 400 ID=pp;Parent=g',
      'CDS 400 900 ID=pp;Parent=g',
      'mat_peptide 1 90 ID=m;Parent=pp',
    ])
  })

  it('gives the lines one ID where the source has none', () => {
    const f = new SimpleFeature({
      id: 'x',
      data: {
        ...line('cDNA_match', 0, 900),
        refName: 'c',
        subfeatures: [line('cDNA_match', 0, 400), line('cDNA_match', 500, 900)],
      },
    })
    expect(columns([f])).toEqual([
      'cDNA_match 1 400 ID=x',
      'cDNA_match 501 900 ID=x',
    ])
  })

  it('keeps a child of its own ID a child, though of the same type', () => {
    const f = createFeature({
      id: 'outer',
      ...line('repeat_region', 0, 900),
      refName: 'c',
      subfeatures: [line('repeat_region', 100, 200)],
    })
    expect(columns([f])).toEqual([
      'repeat_region 1 900 ID=outer',
      'repeat_region 101 200 Parent=outer',
    ])
  })

  it('writes the lines of a CDS that have an ID each beside one another', () => {
    const f = createFeature({
      id: 'g',
      ...line('gene', 0, 900),
      refName: 'c',
      subfeatures: [
        line('CDS', 0, 900, {
          id: 'c1',
          subfeatures: [
            line('CDS', 0, 400, { id: 'c1' }),
            line('CDS', 500, 900, { id: 'c2' }),
          ],
        }),
      ],
    })
    expect(columns([f])).toEqual([
      'gene 1 900 ID=g',
      'CDS 1 400 ID=c1;Parent=g',
      'CDS 501 900 ID=c2;Parent=g',
    ])
  })

  it('keeps the line of a feature that has no type', () => {
    const f = new SimpleFeature({
      id: 'x',
      data: {
        refName: 'c',
        start: 0,
        end: 900,
        subfeatures: [{ uniqueId: 'y', start: 0, end: 400 }],
      },
    })
    expect(columns([f])).toEqual(['. 1 900 ID=x', '. 1 400 Parent=x'])
  })
})

describe("a GTF's stop codon", () => {
  type Row = [type: string, start: number, end: number, phase?: number]

  function savedRows(strand: 1 | -1, rows: Row[]) {
    const transcript = createFeature({
      id: 't',
      refName: 'chr1',
      start: 0,
      end: 300,
      strand,
      type: 'transcript',
      subfeatures: rows.map(([type, start, end, phase]) => ({
        type,
        start,
        end,
        strand,
        phase,
      })),
    })
    return stringifyGFF3({ ...noCircular, features: [transcript] })
      .split('\n')
      .slice(2)
      .map(line => {
        const [, , type, start, end, , , phase, attributes] = line.split('\t')
        return [type, `${start}..${end}`, phase, attributes].join(' ')
      })
  }

  it('is in the CDS on either strand, whose phases stay', () => {
    expect(
      savedRows(1, [
        ['CDS', 60, 100, 1],
        ['CDS', 200, 228, 0],
        ['stop_codon', 228, 231, 0],
      ]),
    ).toEqual([
      'CDS 61..100 1 Parent=t',
      'CDS 201..231 0 Parent=t',
      'stop_codon 229..231 0 Parent=t',
    ])
    expect(
      savedRows(-1, [
        ['CDS', 200, 240, 1],
        ['CDS', 63, 100, 0],
        ['stop_codon', 60, 63, 0],
      ]),
    ).toEqual([
      'CDS 201..240 1 Parent=t',
      'CDS 61..100 0 Parent=t',
      'stop_codon 61..63 0 Parent=t',
    ])
  })

  it('has a CDS row with its own phase for each piece across an intron', () => {
    expect(
      savedRows(1, [
        ['CDS', 60, 97, 1],
        ['stop_codon', 97, 99],
        ['stop_codon', 200, 201],
      ]),
    ).toEqual([
      'CDS 61..99 1 Parent=t',
      'stop_codon 98..99 . Parent=t',
      'stop_codon 201..201 . Parent=t',
      'CDS 201..201 1 Parent=t',
    ])
    expect(
      savedRows(-1, [
        ['CDS', 200, 240, 1],
        ['stop_codon', 97, 100],
      ]),
    ).toEqual([
      'CDS 201..240 1 Parent=t',
      'stop_codon 98..100 . Parent=t',
      'CDS 98..100 0 Parent=t',
    ])
  })

  it("is cut out of a UTR row that counts it, as GENCODE's GTF has it", () => {
    expect(
      savedRows(1, [
        ['CDS', 60, 97, 0],
        ['stop_codon', 97, 99, 0],
        ['stop_codon', 200, 201, 1],
        ['UTR', 30, 60],
        ['UTR', 97, 99],
        ['UTR', 200, 240],
      ]).filter(row => row.startsWith('UTR')),
    ).toEqual(['UTR 31..60 . Parent=t', 'UTR 202..240 . Parent=t'])
    expect(
      savedRows(-1, [
        ['CDS', 63, 100, 0],
        ['stop_codon', 60, 63, 0],
        ['UTR', 30, 63],
      ]).filter(row => row.startsWith('UTR')),
    ).toEqual(['UTR 31..60 . Parent=t'])
  })

  it('leaves a CDS that holds it already as it was', () => {
    expect(
      savedRows(1, [
        ['CDS', 60, 100, 0],
        ['stop_codon', 97, 100, 0],
      ]),
    ).toEqual(['CDS 61..100 0 Parent=t', 'stop_codon 98..100 0 Parent=t'])
  })
})
