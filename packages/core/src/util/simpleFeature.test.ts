import createJexlInstance from './jexl.ts'
import { stringToJexlExpression } from './jexlStrings.ts'
import SimpleFeature, {
  buildJexlContext,
  isFeature,
  jexlFeatureProxy,
  unwrapFeature,
  unwrapJexlResult,
} from './simpleFeature.ts'

import type { Feature } from './simpleFeature.ts'

const jexl = createJexlInstance()

test('can create a simple feature', () => {
  const f = new SimpleFeature({
    uniqueId: 'test',
    refName: 't1',
    start: 100,
    end: 200,
  })
  expect(f.id()).toEqual('test')
  expect(f.get('start')).toEqual(100)
  expect(f.get('end')).toEqual(200)
})

test('can create a simple with subfeatures', () => {
  const f = new SimpleFeature({
    uniqueId: 'test',
    refName: 't1',
    start: 100,
    end: 500,
    subfeatures: [
      { refName: 't1', start: 100, end: 200 },
      { refName: 't1', start: 400, end: 500 },
    ],
  })
  expect(f.id()).toEqual('test')
  expect(f.get('start')).toEqual(100)
  expect(f.get('end')).toEqual(500)
  expect(f.get('subfeatures')![0]!.get('start')).toEqual(100)
})

// A subfeature with no strand of its own inherits its parent's. That used to be
// a copy made in the constructor — the whole subfeature spread to set one field
// — and is now resolved through the parent handle at read time, which puts two
// things at risk that the copy got for free: inheritance through more than one
// level, and a subfeature that has been serialized and rebuilt with no parent
// to inherit from.
describe('strand inheritance', () => {
  const gene = () =>
    new SimpleFeature({
      uniqueId: 'gene1',
      refName: 'chr1',
      start: 100,
      end: 900,
      strand: -1,
      subfeatures: [
        {
          refName: 'chr1',
          start: 100,
          end: 500,
          type: 'mRNA',
          subfeatures: [
            { refName: 'chr1', start: 100, end: 200, type: 'exon' },
            { refName: 'chr1', start: 300, end: 400, type: 'exon', strand: 1 },
          ],
        },
      ],
    })

  const strands = (f: Feature): (number | undefined)[] => [
    f.get('strand'),
    ...(f.get('subfeatures') ?? []).flatMap(k => strands(k)),
  ]

  it('reaches a grandchild through a parent that inherited too', () => {
    // the mRNA has no strand of its own, so the exon under it inherits through
    // a link that is itself resolved rather than stored
    expect(strands(gene())).toEqual([-1, -1, -1, 1])
  })

  it('survives serialization, which is what crosses the RPC boundary', () => {
    // rebuilt from JSON, so no feature in the tree has a parent handle: the
    // inherited value has to have been baked into the serialized form
    const json = JSON.parse(JSON.stringify(gene().toJSON()))
    expect(strands(new SimpleFeature(json))).toEqual([-1, -1, -1, 1])
  })

  it('leaves a feature with no strand anywhere undefined', () => {
    const f = new SimpleFeature({
      uniqueId: 'x',
      refName: 'chr1',
      start: 1,
      end: 10,
      subfeatures: [{ refName: 'chr1', start: 1, end: 5 }],
    })
    expect(strands(f)).toEqual([undefined, undefined])
  })
})

test('rejects missing and inverted coordinates', () => {
  expect(
    () => new SimpleFeature({ uniqueId: 'test', refName: 't1' } as never),
  ).toThrow(/start and end must be numbers/)
  expect(
    () =>
      new SimpleFeature({
        uniqueId: 'test',
        refName: 't1',
        start: Number.NaN,
        end: 5,
      }),
  ).toThrow(/invalid feature data/)
  expect(
    () =>
      new SimpleFeature({
        uniqueId: 'test',
        refName: 't1',
        start: 10,
        end: 5,
      }),
  ).toThrow(/end less than start/)
})

test('coordinate-free refName alias records are exempt, aliased features are not', () => {
  expect(() =>
    new SimpleFeature({
      uniqueId: 'ctgA',
      refName: 'ctgA',
      aliases: ['contigA'],
    } as never).get('aliases'),
  ).not.toThrow()
  expect(
    () =>
      new SimpleFeature({
        uniqueId: 'test',
        refName: 't1',
        aliases: ['other'],
        start: 10,
        end: 5,
      }),
  ).toThrow(/end less than start/)
})

describe('jexlFeatureProxy', () => {
  const f = new SimpleFeature({
    uniqueId: 'test',
    refName: 't1',
    start: 100,
    end: 200,
    type: 'gene',
    score: 9,
    INFO: { SVTYPE: 'DEL' },
  })
  // exercise the real path: member access inside a compiled jexl expression
  const ev = (code: string, feature: SimpleFeature) =>
    stringToJexlExpression(`jexl:${code}`, jexl).eval({
      feature: jexlFeatureProxy(feature),
    })

  test('reads attributes as plain properties', () => {
    expect(ev('feature.start', f)).toEqual(100)
    expect(ev('feature.type', f)).toEqual('gene')
    expect(ev('feature.score', f)).toEqual(9)
    expect(ev('feature.missing', f)).toBeUndefined()
  })

  test('nested attributes', () => {
    expect(ev('feature.INFO.SVTYPE', f)).toEqual('DEL')
  })

  test('feature.id reads the data field (e.g. GFF3 ID=), same as get', () => {
    const g = new SimpleFeature({
      uniqueId: 'uid',
      refName: 't1',
      start: 0,
      end: 1,
      id: 'gff-id',
    })
    expect(ev('feature.id', g)).toEqual('gff-id')
    expect(ev("get(feature,'id')", g)).toEqual('gff-id')
    // ...while the id() function and feature.uniqueId stay the identity, even
    // though a data `id` field shadows the property
    expect(ev('id(feature)', g)).toEqual('uid')
    expect(ev('feature.uniqueId', g)).toEqual('uid')
  })

  test('uniqueId/id() do not depend on the construction form', () => {
    const fromArgs = new SimpleFeature({
      id: 'uid',
      data: { refName: 't1', start: 0, end: 1 },
    })
    expect(ev('id(feature)', fromArgs)).toEqual('uid')
    expect(ev('feature.uniqueId', fromArgs)).toEqual('uid')
  })

  test('proxy is a Feature, is idempotent, and serializes', () => {
    const p = jexlFeatureProxy(f)
    expect(isFeature(p)).toBe(true)
    expect(jexlFeatureProxy(p)).toBe(p)
    expect(JSON.parse(JSON.stringify(p))).toEqual(f.toJSON())
  })

  // isFeature accepts a proxy, but the Feature type it narrows to promises a
  // callable id(); on a proxy `id` is a data field. Anything holding onto a
  // feature past a jexl callback has to unwrap first — BaseSession.setSelection
  // does, because five `isFeature(selection) ? selection.id() : …` readers
  // would otherwise throw.
  test('id is a data field on the proxy, a method on the unwrapped feature', () => {
    const p = jexlFeatureProxy(f)
    expect(typeof (p as unknown as Record<string, unknown>).id).not.toBe(
      'function',
    )
    expect(unwrapFeature(p).id()).toBe(f.id())
  })

  test('parent()/id() also work on an unwrapped feature', () => {
    const parent = new SimpleFeature({
      uniqueId: 'p',
      refName: 't1',
      start: 0,
      end: 1000,
      type: 'mRNA',
    })
    const child = new SimpleFeature({
      id: 'c',
      data: { refName: 't1', start: 100, end: 200 },
      parent,
    })
    const raw = (code: string) =>
      stringToJexlExpression(`jexl:${code}`, jexl).eval({ feature: child })
    expect(raw('parent(feature).type')).toEqual('mRNA')
    expect(raw('id(feature)')).toEqual('c')
  })

  test('legacy get/getTag/parent functions still work through the proxy', () => {
    expect(ev("get(feature,'type')", f)).toEqual('gene')
    expect(ev("get(feature,'start')", f)).toEqual(100)
    const parent = new SimpleFeature({
      uniqueId: 'p',
      refName: 't1',
      start: 0,
      end: 1000,
      type: 'mRNA',
    })
    const child = new SimpleFeature({
      id: 'c',
      data: { refName: 't1', start: 100, end: 200 },
      parent,
    })
    expect(ev("get(parent(feature),'type')", child)).toEqual('mRNA')
  })

  test('getInherited reads the nearest ancestor that has the attribute', () => {
    const gene = new SimpleFeature({
      uniqueId: 'g',
      refName: 't1',
      start: 0,
      end: 1000,
      type: 'gene',
      gene_biotype: 'protein_coding',
    })
    const mrna = new SimpleFeature({
      id: 'm',
      data: { refName: 't1', start: 0, end: 1000, type: 'mRNA', source: 'x' },
      parent: gene,
    })
    const cds = new SimpleFeature({
      id: 'c',
      data: { refName: 't1', start: 100, end: 200, type: 'CDS' },
      parent: mrna,
    })
    expect(ev("getInherited(feature,'gene_biotype')", cds)).toEqual(
      'protein_coding',
    )
    expect(ev("getInherited(feature,'source')", cds)).toEqual('x')
    expect(ev("getInherited(feature,'type')", cds)).toEqual('CDS')
    expect(ev("getInherited(feature,'missing')", cds)).toBeUndefined()
  })

  test('object-literal lookup by attribute', () => {
    expect(ev("{gene:'blue',CDS:'red'}[feature.type] || 'gray'", f)).toEqual(
      'blue',
    )
  })

  test('parent is re-wrapped so nested property access works', () => {
    const parent = new SimpleFeature({
      uniqueId: 'p',
      refName: 't1',
      start: 0,
      end: 1000,
      type: 'mRNA',
    })
    const child = new SimpleFeature({
      id: 'c',
      data: { refName: 't1', start: 100, end: 200 },
      parent,
    })
    expect(ev('feature.parent.type', child)).toEqual('mRNA')
  })
})

describe('child features in a jexl expression', () => {
  const cds = (start: number, end: number) => ({
    refName: 'chr1',
    start,
    end,
    type: 'CDS',
  })
  const exon = (start: number, end: number) => ({
    ...cds(start, end),
    type: 'exon',
  })
  const mrna = (name: string, subfeatures: ReturnType<typeof cds>[]) => ({
    refName: 'chr1',
    start: 0,
    end: 900,
    type: 'mRNA',
    name,
    subfeatures,
  })
  const gene = new SimpleFeature({
    uniqueId: 'gene1',
    refName: 'chr1',
    start: 0,
    end: 900,
    type: 'gene',
    biotype: 'protein_coding',
    subfeatures: [
      mrna('t1', [exon(0, 200), cds(100, 200), cds(300, 400), cds(500, 600)]),
      mrna('t2', [exon(0, 200), cds(100, 200), cds(500, 650)]),
      mrna('t3', [exon(0, 200), cds(150, 200)]),
      mrna('noncoding', [exon(0, 200)]),
    ],
  })
  const [t1, , , noncoding] = gene.get('subfeatures')!
  const ev = (code: string, feature: Feature) =>
    stringToJexlExpression(`jexl:${code}`, jexl).eval({
      feature: jexlFeatureProxy(feature),
    })

  test.each([
    'feature.subfeatures',
    "feature['subfeatures']",
    "get(feature,'subfeatures')",
    'parent(feature.subfeatures[0]).subfeatures',
    'feature.subfeatures[0].parent.subfeatures',
  ])('%s hands a lambda children read as properties or by get', children => {
    expect(ev(`any(${children}, c => c.type == 'CDS')`, t1!)).toBe(true)
    expect(ev(`any(${children}, c => c.type == 'CDS')`, noncoding!)).toBe(false)
    expect(ev(`count(${children}, c => get(c,'type') == 'CDS')`, t1!)).toBe(3)
    expect(ev(`map(${children}, c => c.start)`, t1!)).toEqual([
      0, 100, 300, 500,
    ])
  })

  test('grandchildren, and siblings reached through a parent', () => {
    const coding = "t => any(t.subfeatures, c => c.type == 'CDS')"
    expect(ev(`count(feature.subfeatures, ${coding})`, gene)).toBe(3)
    expect(ev(`count(parent(feature).subfeatures, ${coding})`, t1!)).toBe(3)
    expect(ev(`find(feature.subfeatures, ${coding}).name`, gene)).toBe('t1')
  })

  test('the functions that take a feature take a child', () => {
    expect(
      ev("map(feature.subfeatures, c => getInherited(c,'biotype'))[0]", t1!),
    ).toBe('protein_coding')
    expect(ev('map(feature.subfeatures, c => id(c))[1]', t1!)).toBe('gene1-0-1')
    expect(ev('feature.subfeatures[1].uniqueId', t1!)).toBe('gene1-0-1')
    expect(ev('parent(feature.subfeatures[1]).name', t1!)).toBe('t1')
  })

  test('a child is the same value on every read', () => {
    expect(ev('feature.subfeatures[0] == feature.subfeatures[0]', t1!)).toBe(
      true,
    )
  })

  test('plain JSON children and a feature with none read as they are', () => {
    const plain = { type: 'mRNA', subfeatures: [cds(1, 2)] }
    expect(
      stringToJexlExpression(
        "jexl:any(feature.subfeatures, c => c.type == 'CDS')",
        jexl,
      ).eval({ feature: plain }),
    ).toBe(true)
    const leaf = t1!.get('subfeatures')![0]!
    expect(ev('feature.subfeatures', leaf)).toBeUndefined()
    expect(ev('any(feature.subfeatures, c => true)', leaf)).toBe(false)
  })

  test('JavaScript calling get on a proxy has the raw children', () => {
    expect(jexlFeatureProxy(gene).get('subfeatures')).toBe(
      gene.get('subfeatures'),
    )
    expect(JSON.parse(JSON.stringify(jexlFeatureProxy(gene)))).toEqual(
      gene.toJSON(),
    )
  })

  test('unwrapJexlResult gives back the features an expression answers', () => {
    const raw = t1!.get('subfeatures')!
    const kept = unwrapJexlResult(
      ev("filter(feature.subfeatures, c => c.type == 'exon')", t1!),
    ) as Feature[]
    expect(kept[0]).toBe(raw[0])
    expect(unwrapJexlResult(ev('feature.subfeatures[1]', t1!))).toBe(raw[1])
    expect(unwrapJexlResult(ev('feature.parent', t1!))).toBe(gene)
    const nested = unwrapJexlResult(
      ev('[feature.parent, {p: feature.parent}]', t1!),
    ) as [Feature, { p: Feature }]
    expect(nested[0]).toBe(gene)
    expect(nested[1].p).toBe(gene)
    const list = [1, 'a']
    expect(unwrapJexlResult(list)).toEqual(list)
  })

  // the cookbook's "Coding exons by how many isoforms have them"
  test('the isoform share recipe reads the same in both forms', () => {
    const short =
      "iso = filter(feature.parent.parent.subfeatures, t => any(t.subfeatures, c => c.type == 'CDS')); has = filter(iso, t => any(t.subfeatures, c => c.type == 'CDS' && c.start <= feature.start && c.end >= feature.end)); feature.type == 'CDS' ? has.length / iso.length : undefined"
    const long =
      "iso = filter(get(feature.parent.parent,'subfeatures'), t => any(get(t,'subfeatures'), c => get(c,'type') == 'CDS')); has = filter(iso, t => any(get(t,'subfeatures'), c => get(c,'type') == 'CDS' && get(c,'start') <= feature.start && get(c,'end') >= feature.end)); feature.type == 'CDS' ? has.length / iso.length : undefined"
    const parts = gene
      .get('subfeatures')!
      .flatMap(t => t.get('subfeatures') ?? [])
    const shares = parts.map(f => ev(short, f))
    expect(shares).toEqual(parts.map(f => ev(long, f)))
    expect(shares.filter(v => v !== undefined)).toEqual([
      2 / 3,
      1 / 3,
      2 / 3,
      2 / 3,
      1 / 3,
      1,
    ])
  })
})

test('children compare with text on a feature whose get knows only its own fields', () => {
  const fields = (data: Record<string, unknown>): Feature => {
    const own = new Map(Object.entries(data))
    return {
      get: (name: string) => own.get(name),
      id: () => 'x',
      toJSON: () => data,
    } as unknown as Feature
  }
  const gene = fields({ type: 'gene', subfeatures: [fields({ type: 'CDS' })] })
  const read = (expr: string) =>
    jexl.compile(expr).eval(buildJexlContext({ feature: gene }))
  expect(read("feature.subfeatures != ''")).toBe(true)
  expect(read("feature.subfeatures == 'none'")).toBe(false)
  expect(read("join(',', feature.subfeatures)")).toBe('[object Object]')
})
