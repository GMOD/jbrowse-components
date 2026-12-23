import { parseLines, parseLinesLazy } from '@gmod/gff-nostream'
import { featureBedColor } from '@jbrowse/core/util/colorBits'
import { fieldReader } from '@jbrowse/core/util/fieldReader'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'

import { Gff3Feature } from './Gff3Feature.ts'

import type { Feature } from '@jbrowse/core/util/simpleFeature'

const GENE = [
  'ctgA\texample\tgene\t1051\t9000\t.\t+\t.\tID=gene1;Name=EDEN;Note=protein%20kinase;gbkey=Gene',
  'ctgA\texample\tmRNA\t1051\t9000\t.\t+\t.\tID=mRNA1;Parent=gene1;Name=EDEN.1',
  'ctgA\texample\texon\t1051\t1500\t.\t+\t.\tParent=mRNA1',
  'ctgA\texample\tCDS\t1201\t1500\t.\t+\t0\tParent=mRNA1',
]

/**
 * The same lines through the eager parser and SimpleFeature — what the adapter
 * built before. Every assertion about the lazy feature is made against this, so
 * the two cannot drift.
 */
function eager(lines: string[]): Feature {
  const [f] = parseLines(lines)
  return new SimpleFeature({ data: f!, id: 'test-0' })
}

function lazy(lines: string[]): Feature {
  const [f] = parseLinesLazy(lines)
  return new Gff3Feature(f!, 'test-0')
}

const NCBI_MATCH = [
  'NC_000001.10\tRefSeq\tmatch\t176427306\t176813972\t387000\t+\t.\tID=8e5caf27-1e97-4d81-b35a-69c731674f7a;Target=NG_023390.1 1 386666 +;gap_count=0',
]

describe('Gff3Feature', () => {
  it('names a Target-only alignment by its accession, read or serialized', () => {
    const f = lazy(NCBI_MATCH)
    expect(f.get('name')).toBe('NG_023390.1')
    expect(f.toJSON().name).toBe('NG_023390.1')
  })

  it('differs from the eager parse of a Target-only alignment by its name alone', () => {
    const { name, ...rest } = lazy(NCBI_MATCH).toJSON()
    expect(name).toBe('NG_023390.1')
    expect(rest).toEqual(eager(NCBI_MATCH).toJSON())
  })

  it('keeps a Name over the Target', () => {
    const f = lazy([`${NCBI_MATCH[0]};Name=aln1`])
    expect(f.get('name')).toBe('aln1')
  })

  it('serializes identically to the eager SimpleFeature path', () => {
    expect(lazy(GENE).toJSON()).toEqual(eager(GENE).toJSON())
  })

  it.each([
    'start',
    'end',
    'type',
    'refName',
    'source',
    'score',
    'phase',
    'strand',
  ])('reads column %s the same as SimpleFeature', col => {
    expect(lazy(GENE).get(col)).toEqual(eager(GENE).get(col))
  })

  it.each(['name', 'id', 'note', 'gbkey', 'absent'])(
    'resolves attribute %s the same as SimpleFeature',
    attr => {
      expect(lazy(GENE).get(attr)).toEqual(eager(GENE).get(attr))
    },
  )

  it('answers a repeated attribute read the same, hit or miss', () => {
    const f = lazy([
      'ctgA\texample\tgene\t1051\t9000\t.\t+\t.\tID=gene1;Alias=a,b',
    ])
    expect(f.get('alias')).toBe(f.get('alias'))
    expect(f.get('alias')).toEqual(['a', 'b'])
    expect(f.get('reserved')).toBeUndefined()
    expect(f.get('reserved')).toBeUndefined()
  })

  // what "Save track data" writes for a BED12, a bigBed and a BED9 feature
  it.each(['itemRgb', 'reserved', 'field8'])(
    'reads back a BED color exported as %s',
    tag => {
      const f = lazy([
        `ctgA\texample\tmRNA\t1051\t9000\t.\t+\t.\tID=m1;${tag}=227%2C26%2C28`,
      ])
      expect(featureBedColor(f)).toBe('227,26,28')
    },
  )

  it('has no BED color without one of those attributes', () => {
    expect(featureBedColor(lazy(GENE))).toBeUndefined()
    expect(featureBedColor(lazy(GENE), true)).toBeUndefined()
  })

  it('treats an exported black as unset unless itemRgbOn, as BED does', () => {
    const f = lazy([
      'ctgA\texample\tmRNA\t1051\t9000\t.\t+\t.\tID=m1;itemRgb=0%2C0%2C0',
    ])
    expect(featureBedColor(f)).toBeUndefined()
    expect(featureBedColor(f, true)).toBe('0,0,0')
  })

  it('unescapes a deferred attribute only when asked for it', () => {
    expect(lazy(GENE).get('note')).toBe('protein kinase')
  })

  it('nests children with the same ids the eager path used', () => {
    const kids = lazy(GENE).children!()!
    expect(kids.map(k => k.id())).toEqual(['test-0-0'])
    expect(kids[0]!.children!()!.map(k => k.id())).toEqual([
      'test-0-0-0',
      'test-0-0-1',
    ])
  })

  it('links a child back to its parent', () => {
    const gene = lazy(GENE)
    const mrna = gene.children!()![0]!
    expect(mrna.parent!()).toBe(gene)
    expect(mrna.get('parent')).toBe(gene)
  })

  // '.' in the strand column parses to 0 — an explicit "no strand" — not to
  // absent, so it does *not* inherit. The parent-strand fallback both this and
  // SimpleFeature carry is therefore near-unreachable from GFF3: a line short
  // enough to omit column 7 also omits column 9, so it can carry no Parent and
  // can never be a child. Pinned as parity rather than as behaviour anyone
  // should rely on.
  it('treats a "." strand as 0 rather than inheriting, as SimpleFeature does', () => {
    const lines = [
      'ctgA\tex\tgene\t1\t100\t.\t-\t.\tID=g1',
      'ctgA\tex\texon\t1\t50\t.\t.\t.\tParent=g1',
    ]
    const child = lazy(lines).children!()![0]!
    expect(child.get('strand')).toBe(
      eager(lines).children!()![0]!.get('strand'),
    )
    expect(child.get('strand')).toBe(0)
  })

  it('reports the same tags as SimpleFeature, ignoring order', () => {
    expect([...(lazy(GENE) as Gff3Feature).tags()].sort()).toEqual(
      [...(eager(GENE) as SimpleFeature).tags()].sort(),
    )
  })

  it('keeps an empty subfeature list empty rather than undefined', () => {
    const lines = ['ctgA\tex\tgene\t1\t100\t.\t+\t.\tID=g1']
    expect(lazy(lines).toJSON().subfeatures).toEqual([])
    expect(lazy(lines).toJSON()).toEqual(eager(lines).toJSON())
  })

  it('carries parentId into a child’s serialized form, as SimpleFeature does', () => {
    const lazyChild = lazy(GENE).children!()![0]!.toJSON()
    const eagerChild = eager(GENE).children!()![0]!.toJSON()
    expect(lazyChild.parentId).toBe(eagerChild.parentId)
  })

  it('keys its file attributes as the file writes them, every value a list', () => {
    const [f] = parseLinesLazy([
      'ctgA\tx\tgene\t1\t9\t.\t+\t.\tID=g1;Name=EDEN;Dbxref=a:1,b%2C2;start=4;note=x%3By',
    ])
    expect(new Gff3Feature(f!, 'test-0').fileAttributes()).toEqual({
      ID: ['g1'],
      Name: ['EDEN'],
      Dbxref: ['a:1', 'b,2'],
      start: ['4'],
      note: ['x;y'],
    })
    expect(lazy(GENE).get('id')).toBe('gene1')
  })
})

// E. coli K-12 MG1655 as NCBI writes it: the gene carries no product, its one
// CDS does
const THRL = [
  'chr\tRefSeq\tgene\t190\t255\t.\t+\t.\tID=gene-b0001;Dbxref=ASAP:ABE-0000006,ECOCYC:EG11277,GeneID:944742;Name=thrL;gbkey=Gene;gene=thrL;gene_biotype=protein_coding;gene_synonym=ECK0001;locus_tag=b0001',
  'chr\tRefSeq\tCDS\t190\t255\t.\t+\t0\tID=cds-NP_414542.1;Parent=gene-b0001;Dbxref=UniProtKB/Swiss-Prot:P0AD86,GenBank:NP_414542.1,ASAP:ABE-0000006,ECOCYC:EG11277,GeneID:944742;Name=NP_414542.1;gbkey=CDS;gene=thrL;locus_tag=b0001;product=thr operon leader peptide;protein_id=NP_414542.1;transl_table=11',
]

test("a bacterial gene reads its one CDS's product through getUnbranched", () => {
  const read = fieldReader("jexl:getUnbranched(feature,'product')", undefined)
  expect(read(lazy(THRL))).toBe('thr operon leader peptide')
  expect(read(eager(THRL))).toBe('thr operon leader peptide')
})

// nad1 in GCF_000001735.4, less the exons between its first and last
test('an mRNA that ends before it starts spans its exons, and serializes', () => {
  const row = (type: string, start: number, end: number, tags: string) =>
    `NC_037304.1\tRefSeq\t${type}\t${start}\t${end}\t.\t.\t.\t${tags}`
  const gene = lazy([
    row('gene', 58315, 234132, 'ID=gene-nad1;Name=nad1'),
    row('mRNA', 450745, 234132, 'ID=rna-nad1;Parent=gene-nad1'),
    row('exon', 82937, 83321, 'Parent=rna-nad1'),
    row('exon', 58315, 58397, 'Parent=rna-nad1'),
    row('exon', 233874, 234132, 'Parent=rna-nad1'),
  ])
  const [mRNA] = new SimpleFeature(gene.toJSON()).get('subfeatures')!
  expect([mRNA!.get('start'), mRNA!.get('end')]).toEqual([58314, 234132])
  expect(mRNA!.get('subfeatures')).toHaveLength(3)
})
