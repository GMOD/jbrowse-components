import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { MAX_LABEL_FEATURE_DENSITY } from '../../../plugins/features/src/RenderFeatureDataRPC/zoomThresholds.ts'
import VcfFeature from '../../../plugins/variants/src/VcfFeature/index.ts'
import { createTablesEngine } from './index.ts'
import { BIGBED, DOG_SV, DOG_VCF, GFF3, SITES_SVS } from './volvox.fixture.ts'

const engine = createTablesEngine()

/** Every feature at full size, as the tests below read the layout. */
const GROW = { heightMode: 'grow' }

test('a GFF3 region comes back as the feature display lays it out', async () => {
  const t = await engine.features({ ...GFF3, display: GROW })
  const n = t.features.id.length
  expect(n).toBeGreaterThan(10)
  for (const table of [t.features, t.rects, t.lines, t.labels]) {
    const lengths = new Set(Object.values(table).map(c => c.length))
    expect(lengths.size).toBe(1)
  }
  // no two features on one row overlap, the display's packing
  const tops = new Map<number, [number, number][]>()
  for (let i = 0; i < n; i++) {
    const row = tops.get(t.features.top[i]!) ?? []
    row.push([t.features.start[i]!, t.features.end[i]!])
    tops.set(t.features.top[i]!, row)
  }
  for (const spans of tops.values()) {
    spans.sort((a, b) => a[0] - b[0])
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i]![0]).toBeGreaterThanOrEqual(spans[i - 1]![1])
    }
  }
  // every box sits inside its feature, in span and in height
  for (let i = 0; i < t.rects.start.length; i++) {
    const f = t.rects.feature[i]!
    expect(t.rects.start[i]).toBeGreaterThanOrEqual(t.features.start[f]!)
    expect(t.rects.end[i]).toBeLessThanOrEqual(t.features.end[f]!)
    expect(t.rects.top[i]).toBeGreaterThanOrEqual(t.features.top[f]!)
    expect(t.rects.top[i]! + t.rects.height[i]!).toBeLessThanOrEqual(
      t.features.bottom[f]! + 1e-3,
    )
  }
  expect(t.features.name).toContain('EDEN')
  expect(t.labels.text).toContain('EDEN')
  expect(t.subfeatures.type).toContain('mRNA')
  for (const color of t.rects.color) {
    expect(color).toMatch(/^#[0-9a-f]{6}$/)
  }
  expect(t.chevrons.position.length).toBeGreaterThan(0)
  expect(t.arrows.position.length).toBeGreaterThan(0)
})

// The fetch stops at 3000, where the contig does not: the long name starts at
// 500 as the view draws it, clear of B, and not at 3000 over it.
test('a gene crossing the fetch margin is named from its start, not from the margin', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'tables-')), 'x.gff3')
  const gene = (start: number, end: number, name: string) =>
    `ctgA\t.\tgene\t${start + 1}\t${end}\t.\t+\t.\tID=${name};Name=${name}`
  writeFileSync(
    file,
    [
      '##gff-version 3',
      gene(500, 3030, 'ALONGGENENAMETHATRUNSFARPASTTHEMARGIN'),
      gene(3100, 4500, 'B'),
      gene(5000, 5200, 'C'),
      '',
    ].join('\n'),
  )
  const t = await engine.features({
    adapterConfig: {
      type: 'Gff3Adapter',
      gffLocation: { uri: pathToFileURL(file).href },
    },
    sequenceAdapter: GFF3.sequenceAdapter,
    region: { refName: 'ctgA', start: 4000, end: 6000 },
    bpPerPx: 2,
  })
  expect(t.features.name).toEqual(['B', 'C'])
  expect(t.features.top).toEqual([0, 0])
  expect(t.height).toBe(26)
})

test('a VCF record crossing the fetch margin is named from its start, as a gene is', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'tables-')), 'x.vcf')
  const deletion = (start: number, end: number, name: string) =>
    `ctgA\t${start + 1}\t${name}\tA\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=${end}`
  writeFileSync(
    file,
    [
      '##fileformat=VCFv4.2',
      '##INFO=<ID=END,Number=1,Type=Integer,Description="End">',
      '##INFO=<ID=SVTYPE,Number=1,Type=String,Description="Type">',
      '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
      deletion(500, 3030, 'ALONGRECORDNAMETHATRUNSFARPASTTHEMARGIN'),
      deletion(3100, 4500, 'B'),
      deletion(5000, 5200, 'C'),
      '',
    ].join('\n'),
  )
  const t = await engine.features({
    adapterConfig: {
      type: 'VcfAdapter',
      vcfLocation: { uri: pathToFileURL(file).href },
    },
    sequenceAdapter: GFF3.sequenceAdapter,
    region: { refName: 'ctgA', start: 4000, end: 6000 },
    bpPerPx: 2,
  })
  expect(t.features.name).toEqual(['B', 'C'])
  expect(t.features.top).toEqual([0, 0])
  expect(t.height).toBe(37)
})

test('a window inside a contig indexes only the features and transcripts it lists, the margin\u2019s labelled ones included', async () => {
  const cases = [
    { start: 20_000, end: 30_000, bpPerPx: 20, display: {} },
    { start: 2000, end: 4000, bpPerPx: 10, display: { heightMode: 'grow' } },
    { start: 16_000, end: 18_000, bpPerPx: 2, display: {} },
  ]
  for (const { start, end, bpPerPx, display } of cases) {
    const t = await engine.features({
      ...GFF3,
      region: { refName: 'ctgA', start, end },
      bpPerPx,
      display,
    })
    const marks = [
      t.rects,
      t.lines,
      t.chevrons,
      t.arrows,
      t.aminoAcids,
      t.labels,
    ]
    for (const table of [t.subfeatures, ...marks]) {
      for (const f of table.feature) {
        expect(Number.isInteger(f) && f >= 0 && f < t.features.id.length).toBe(
          true,
        )
      }
    }
    for (const table of marks) {
      for (const sub of table.subfeature) {
        expect(
          Number.isInteger(sub) && sub >= -1 && sub < t.subfeatures.id.length,
        ).toBe(true)
      }
    }
    expect(t.labels.text.length).toBeGreaterThan(0)
  }
})

test('a feature in the margin is not listed, since its label would start left of the window', async () => {
  const t = await engine.features({
    ...GFF3,
    region: { refName: 'ctgA', start: 1002, end: 1400 },
    bpPerPx: 0.27,
    display: GROW,
  })
  expect(t.features.name).not.toContain('FakeSNP')
  expect(t.labels.text).not.toContain('FakeSNP')

  const { features } = await engine.features({
    adapterConfig: DOG_VCF.adapterConfig,
    region: { refName: 'chr30', start: 38258003, end: 38258203 },
    bpPerPx: 0.14,
    display: GROW,
  })
  expect(features.end.every(end => end > 38258003)).toBe(true)
})

test('a VCF read as features is the variant display with no sample rows: each record in its SV class color, the classes keyed and records.* applied', async () => {
  const sites = await engine.variants({
    ...DOG_SV,
    display: { genotypes: { show: false } },
  })
  const read = { ...DOG_SV, bpPerPx: 80 }
  const t = await engine.features({ ...read, display: {} })
  expect(t.features.id).toEqual(sites.variants.id)
  expect(t.rects.color).toEqual(sites.variants.color)
  expect(t.rects.color).toEqual(['#377eb8'])
  expect({ legend: t.legend, title: t.legendTitle }).toEqual({
    legend: { label: sites.legend.label, color: sites.legend.color },
    title: sites.legendTitle,
  })
  expect(t.legend.label).toHaveLength(1)

  const compact = await engine.features({
    ...read,
    display: { records: { compactness: 'compact' } },
  })
  expect(compact.rects.height[0]).toBeLessThan(t.rects.height[0]!)
})

test('a VCF region holding no records reads as empty tables beside a region that holds some', async () => {
  const { region, ...args } = SITES_SVS
  const empty = { refName: 'ctgB', start: 0, end: 6000 }
  const t = await engine.features({ ...args, regions: [region, empty] })
  expect(t.features.id.length).toBeGreaterThan(0)
  expect(new Set(t.features.region)).toEqual(new Set([0]))

  const none = await engine.features({ ...args, region: empty })
  expect({ features: none.features.id, rects: none.rects.start }).toEqual({
    features: [],
    rects: [],
  })
})

test("the display filter's gene category splits the features", async () => {
  const all = await engine.features({ ...GFF3, display: GROW })
  const genes = await engine.features({
    ...GFF3,
    display: { ...GROW, filter: ['geneLike'] },
  })
  const rest = await engine.features({
    ...GFF3,
    display: { ...GROW, filter: [{ field: 'geneLike', equal: false }] },
  })
  expect(genes.features.type).toContain('gene')
  expect(genes.features.type).not.toContain('contig')
  expect(rest.features.type).toContain('contig')
  expect(rest.features.type).not.toContain('gene')
  expect(genes.features.id.length + rest.features.id.length).toBe(
    all.features.id.length,
  )
})

test('the display settings reach the tables', async () => {
  const shown = await engine.features({ ...GFF3, display: GROW })
  const bare = await engine.features({
    ...GFF3,
    display: { ...GROW, showLabels: 'none', chevrons: { show: false } },
  })
  expect(bare.labels.text).toEqual([])
  expect(bare.chevrons.position).toEqual([])
  // the rows close up once no label takes a line under a feature
  expect(bare.height).toBeLessThan(shown.height)

  const constant = await engine.features({
    ...GFF3,
    display: { ...GROW, encoding: { color: { value: '#123456' } } },
  })
  expect(constant.rects.color).toContain('#123456')
})

test('a color field paints through its scale and keys what it painted', async () => {
  const t = await engine.features({
    ...GFF3,
    display: { ...GROW, encoding: { color: { field: 'type' } } },
  })
  expect(t.legend.label.length).toBeGreaterThan(1)
  expect(new Set(t.rects.color).size).toBeGreaterThan(1)
  for (const color of t.legend.color) {
    expect(t.rects.color).toContain(color)
  }
})

test('a BigBed region lays out', async () => {
  const t = await engine.features({ ...BIGBED, display: GROW })
  expect(t.features.id.length).toBeGreaterThan(0)
  expect(t.rects.start.length).toBeGreaterThan(0)
})

test('a transcript label names its transcript and the gene it belongs to', async () => {
  const t = await engine.features({
    ...GFF3,
    bpPerPx: 5,
    display: { ...GROW, subfeatureLabels: 'below' },
  })
  const sub = t.labels.subfeature
    .map((s, i) => i)
    .filter(i => t.labels.subfeature[i]! >= 0)
  expect(sub.length).toBeGreaterThan(0)
  for (const i of sub) {
    const s = t.labels.subfeature[i]!
    expect(t.labels.feature[i]).toBe(t.subfeatures.feature[s])
    expect(t.subfeatures.name[s]).toBe(t.labels.text[i])
  }
  expect(Math.min(...t.labels.feature)).toBeGreaterThanOrEqual(0)
})

test('a gene’s boxes, lines and arrows name the transcript they draw', async () => {
  const t = await engine.features({ ...GFF3, display: GROW })
  const eden = t.subfeatures.name.flatMap((name, s) =>
    name.startsWith('EDEN.') ? [s] : [],
  )
  expect(eden.length).toBe(3)
  for (const table of [t.rects, t.lines, t.arrows]) {
    table.subfeature.forEach((s, i) => {
      if (s >= 0) {
        expect(t.subfeatures.feature[s]).toBe(table.feature[i])
      }
    })
  }
  t.rects.subfeature.forEach((s, i) => {
    if (s >= 0) {
      expect(t.rects.start[i]).toBeGreaterThanOrEqual(t.subfeatures.start[s]!)
      expect(t.rects.end[i]).toBeLessThanOrEqual(t.subfeatures.end[s]!)
      expect(t.rects.top[i]).toBeGreaterThanOrEqual(t.subfeatures.top[s]!)
      expect(t.rects.top[i]).toBeLessThan(t.subfeatures.bottom[s]!)
    }
  })
  for (const s of eden) {
    expect(t.rects.subfeature.filter(x => x === s).length).toBeGreaterThan(1)
  }
  // EDEN.3 starts later than its siblings, so its first exon is its own
  const late = eden.find(s => t.subfeatures.start[s] === 1299)!
  const boxes = t.rects.start.filter((_, i) => t.rects.subfeature[i] === late)
  expect(Math.min(...boxes)).toBe(1299)
})

test('the file’s fields come keyed as the file writes them, beside the table’s own', async () => {
  const t = await engine.features({ ...GFF3, display: GROW })
  const eden = t.features.name.indexOf('EDEN')
  expect(t.attributes.ID![eden]).toBe('EDEN')
  expect(t.attributes.Name![eden]).toBe('EDEN')
  expect(t.attributes.Note![eden]).toEqual(['protein kinase'])
  expect(t.attributes.source![eden]).toBe('example')
  expect(t.features.id[eden]).not.toBe('EDEN')
  for (const column of Object.values(t.attributes)) {
    expect(column).toHaveLength(t.features.id.length)
  }
  const transcript = t.subfeatures.name.indexOf('EDEN.2')
  expect(t.subfeatureAttributes.ID![transcript]).toBe('EDEN.2')
  expect(t.subfeatureAttributes.Parent![transcript]).toEqual(['EDEN'])
  expect(t.subfeatureAttributes.Index![transcript]).toBe('1')
  const contig = t.features.type.indexOf('contig')
  expect(t.attributes.multivalue![contig]).toEqual(['val1', 'val2', 'val3'])
  expect(t.attributes.multivalue![eden]).toBeNull()
  expect(t.attributes).not.toHaveProperty('id')
  expect(t.attributes).not.toHaveProperty('start')
  // a GFF3 declares nothing, so each key is text, a list where the spec or a
  // record lists several
  const declared = (key: string) => {
    const i = t.attributeFields.key.indexOf(key)
    return `${t.attributeFields.type[i]} ${t.attributeFields.number[i]}`
  }
  expect(declared('ID')).toBe('String 1')
  expect(declared('Index')).toBe('String 1')
  expect(declared('Parent')).toBe('String .')
  expect(declared('multivalue')).toBe('String .')
  expect(declared('score')).toBe('Float 1')
})

test('a BigBed’s fields take the types its autoSql declares', async () => {
  const t = await engine.features({ ...BIGBED, display: GROW })
  const fields = t.attributeFields
  const declared = Object.fromEntries(
    fields.key.map((key, i) => [key, `${fields.type[i]} ${fields.number[i]}`]),
  )
  expect(declared).toMatchObject({ score: 'Integer 1', reserved: 'String 1' })
  expect(fields.description[fields.key.indexOf('geneName')]).toBe('Gene name')
  expect(fields.key).not.toContain('chromStarts')
  for (const [key, type] of Object.entries(declared)) {
    if (type.startsWith('Integer')) {
      for (const v of t.attributes[key]!) {
        expect(v === null || Number.isInteger(v)).toBe(true)
      }
    }
  }
})

test('the default fit gives up what the browser gives up to fit the track', async () => {
  const label = (t: { labels: { text: string[] } }) =>
    t.labels.text.includes('EDEN')
  const fit = await engine.features(GFF3)
  const bottom = Math.max(...fit.features.bottom)
  expect(bottom).toBeLessThanOrEqual(100)
  expect(label(fit)).toBe(false)
  const tall = await engine.features({ ...GFF3, display: { height: 2000 } })
  expect(label(tall)).toBe(true)
  const grown = await engine.features({ ...GFF3, display: GROW })
  expect(label(grown)).toBe(true)
  expect(Math.max(...grown.features.bottom)).toBeGreaterThan(bottom)
})

test('regions of one contig lay out together, a feature on one row in each', async () => {
  const { region: _, ...args } = GFF3
  const exons = [
    { refName: 'ctgA', start: 1000, end: 1600 },
    { refName: 'ctgA', start: 2900, end: 4000 },
    { refName: 'ctgA', start: 4900, end: 5600 },
    { refName: 'ctgA', start: 6900, end: 9100 },
  ]
  const t = await engine.features({
    ...args,
    regions: exons,
    bpPerPx: 5,
    display: GROW,
  })
  expect(new Set(t.features.region)).toEqual(new Set([0, 1, 2, 3]))
  const eden = t.features.id[t.features.name.indexOf('EDEN')]
  expect(t.features.region.filter((_, i) => t.features.id[i] === eden)).toEqual(
    [0, 1, 2, 3],
  )
  const tops = new Map<string, Set<number>>()
  t.features.id.forEach((id, i) => {
    tops.set(id, (tops.get(id) ?? new Set()).add(t.features.top[i]!))
  })
  for (const rows of tops.values()) {
    expect(rows.size).toBe(1)
  }
  // read one at a time, each region packs its own rows and EDEN moves
  const apart = await Promise.all(
    exons.map(region =>
      engine.features({ ...args, region, bpPerPx: 5, display: GROW }),
    ),
  )
  const edenTops = apart.map(
    a => a.features.top[a.features.name.indexOf('EDEN')],
  )
  expect(new Set(edenTops).size).toBeGreaterThan(1)
  for (const table of [t.rects, t.lines, t.labels, t.subfeatures]) {
    table.feature.forEach((f, i) => {
      expect(t.features.region[f]).toBe(table.region[i])
    })
  }
})

test('a feature crossing several regions is labelled once, in its first', async () => {
  const { region: _, ...args } = GFF3
  const exons = [
    { refName: 'ctgA', start: 1000, end: 1600 },
    { refName: 'ctgA', start: 2900, end: 4000 },
    { refName: 'ctgA', start: 4900, end: 5600 },
    { refName: 'ctgA', start: 6900, end: 9100 },
  ]
  const t = await engine.features({
    ...args,
    regions: exons,
    bpPerPx: 1,
    display: NAMES,
  })
  const eden = t.labels.text.flatMap((text, i) =>
    text === 'EDEN' && t.labels.kind[i] === 'name' ? [t.labels.region[i]] : [],
  )
  expect(eden).toEqual([0])
})

test('a zoomed-in CDS carries its residues, lettered once a codon fits them', async () => {
  const region = { refName: 'ctgA', start: 1150, end: 1350 }
  const at = (bpPerPx: number, aminoAcids?: boolean) =>
    engine.features({ ...GFF3, region, bpPerPx, aminoAcids, display: GROW })
  const close = await at(0.1)
  const aa = close.aminoAcids
  const n = aa.start.length
  expect(n).toBeGreaterThan(30)
  expect(new Set(Object.values(aa).map(c => c.length))).toEqual(new Set([n]))
  for (let i = 0; i < n; i++) {
    expect(aa.end[i]! - aa.start[i]!).toBeLessThanOrEqual(3)
    expect(aa.text[i]!.slice(1)).toMatch(/^\d*$/)
    expect(aa.text[i]![0]).toBe(aa.aminoAcid[i])
    expect(aa.color[i]).toBe(aa.stopOrNonTriplet[i] ? '#ff0000' : '#000000')
    const f = aa.feature[i]!
    expect(aa.top[i]).toBeGreaterThanOrEqual(close.features.top[f]!)
    expect(aa.y[i]).toBeGreaterThan(aa.top[i]!)
    expect(aa.y[i]).toBeLessThan(aa.top[i]! + aa.height[i]!)
  }
  expect(aa.text.some(t => /\d/.test(t))).toBe(false)
  const closer = await at(0.05)
  expect(closer.aminoAcids.text.every(t => /^.\d+$/.test(t))).toBe(true)
  expect(close.glyph.aminoAcidHalo).toBe('#ffffff')

  const middle = await at(0.5)
  expect(middle.aminoAcids.start.length).toBe(n)
  expect(new Set(middle.aminoAcids.text)).toEqual(new Set(['']))

  expect((await at(2)).aminoAcids.start).toEqual([])
  expect((await at(0.1, false)).aminoAcids.start).toEqual([])
})

test('the display’s facet packs a section per value, each under its chip row', async () => {
  const plain = await engine.features({ ...GFF3, display: GROW })
  expect(plain.sections).toEqual({
    key: [''],
    label: [''],
    top: [0],
    height: [plain.height],
  })
  expect(new Set(plain.features.section)).toEqual(new Set(['']))
  expect(plain.glyph.sectionLabelHeight).toBe(0)

  const t = await engine.features({
    ...GFF3,
    display: { ...GROW, facet: 'strand' },
  })
  const chip = t.glyph.sectionLabelHeight
  expect(chip).toBeGreaterThan(0)
  expect(t.sections.label.length).toBeGreaterThan(1)
  expect(t.features.id.length).toBe(plain.features.id.length)
  t.sections.label.forEach((label, s) => {
    const top = t.sections.top[s]!
    const bottom = top + t.sections.height[s]!
    t.features.section.forEach((section, i) => {
      if (section === label) {
        expect(t.features.top[i]).toBeGreaterThanOrEqual(top + chip)
        expect(t.features.bottom[i]).toBeLessThanOrEqual(bottom + 1e-3)
      }
    })
    if (s > 0) {
      expect(top).toBe(t.sections.top[s - 1]! + t.sections.height[s - 1]!)
    }
  })
  t.features.strand.forEach((strand, i) => {
    const same = t.features.strand.indexOf(strand)
    expect(t.features.section[i]).toBe(t.features.section[same])
  })

  const [first, second] = t.sections.key
  const reordered = await engine.features({
    ...GFF3,
    display: { ...GROW, facet: { field: 'strand', sort: [second!, first!] } },
  })
  expect(reordered.sections.key.slice(0, 2)).toEqual([second, first])

  const hidden = await engine.features({
    ...GFF3,
    display: { ...GROW, facet: { field: 'strand', hidden: [first!] } },
  })
  expect(hidden.sections.key).not.toContain(first)
  expect(hidden.truncated).toBe(0)
  expect(hidden.features.id.length).toBeLessThan(t.features.id.length)
  await expect(
    engine.features({
      ...GFF3,
      display: { ...GROW, facet: { field: 'strand', hidden: t.sections.key } },
    }),
  ).rejects.toThrow(/every section/)
})

test('a facet on a feature field stamps each feature with its value', async () => {
  const t = await engine.features({
    ...GFF3,
    display: { ...GROW, facet: 'type' },
  })
  expect(t.sections.label.length).toBeGreaterThan(1)
  t.features.type.forEach((type, i) => {
    const same = t.features.type.indexOf(type)
    expect(t.features.section[i]).toBe(t.features.section[same])
  })
})

test('features a config writes inline lay out as the same features in a file do', async () => {
  const bed = path.resolve('test_data/volvox/arc_test.bed')
  const region = { refName: 'ctgA', start: 9000, end: 11000 }
  const fromFile = await engine.features({
    adapterConfig: {
      type: 'BedAdapter',
      bedLocation: {
        uri: pathToFileURL(bed).href,
        locationType: 'UriLocation',
      },
    },
    region,
    bpPerPx: 2,
  })
  const features = readFileSync(bed, 'utf8')
    .trim()
    .split('\n')
    .map(line => {
      const [refName, start, end, name] = line.split('\t')
      return { uniqueId: name, refName, start: +start!, end: +end!, name }
    })
  const fromConfig = await engine.features({
    adapterConfig: { type: 'FromConfigAdapter', features },
    region,
    bpPerPx: 2,
  })
  expect(fromConfig.features.name).toHaveLength(6)
  const { id: _, ...placed } = fromConfig.features
  const { id: __, ...filePlaced } = fromFile.features
  expect(placed).toEqual(filePlaced)
  expect(fromConfig.rects).toEqual(fromFile.rects)
  expect(fromConfig.labels).toEqual(fromFile.labels)
  expect(fromConfig.missingContigs[0]).toBe('')
})

test('a field named as a GFF3 column takes no GFF3 declaration outside a GFF3', async () => {
  const t = await engine.features({
    adapterConfig: {
      type: 'FromConfigAdapter',
      features: [
        {
          uniqueId: 'a',
          refName: 'ctgA',
          start: 100,
          end: 200,
          name: 'A',
          score: 7,
          source: 'lab',
        },
      ],
    },
    region: { refName: 'ctgA', start: 0, end: 1000 },
    bpPerPx: 1,
  })
  const field = (key: string) => {
    const i = t.attributeFields.key.indexOf(key)
    return [t.attributeFields.type[i], t.attributeFields.description[i]]
  }
  expect(field('score')).toEqual(['Integer', ''])
  expect(field('source')).toEqual(['String', ''])
  const gff = await engine.features(GFF3)
  const i = gff.attributeFields.key.indexOf('source')
  expect(gff.attributeFields.description[i]).toBe('GFF3 column 2')
})

test('a whole file reads as every contig it lists, each to its end', async () => {
  const { adapterConfig } = GFF3
  const whole = await engine.fileRegions({ adapterConfig })
  expect(whole.refName).toEqual(['ctgA', 'ctgB'])
  const regions = whole.refName.map((refName, i) => ({
    refName,
    start: whole.start[i]!,
    end: whole.end[i]!,
  }))
  const t = await engine.features({
    adapterConfig,
    regions,
    bpPerPx: 1e6,
    display: GROW,
  })
  const one = await engine.features({
    ...GFF3,
    region: { refName: 'ctgB', start: 0, end: 6079 },
    display: GROW,
  })
  const onB = t.features.region.flatMap((r, i) => (r === 1 ? [i] : []))
  expect(onB.map(i => t.features.name[i])).toEqual(one.features.name)
  expect(t.features.region.filter(r => r === 0).length).toBeGreaterThan(20)
})

test('a read past its row limit is refused, naming the table to read a region of', async () => {
  const { adapterConfig } = DOG_VCF
  const whole = await engine.fileRegions({ adapterConfig })
  const region = { refName: whole.refName[0]!, start: 0, end: whole.end[0]! }
  const cells = (await engine.variants({ adapterConfig, region })).cells
  await expect(
    engine.variants({ adapterConfig, region, rowLimit: cells.row.length - 1 }),
  ).rejects.toThrow(
    `the file gives ${cells.row.length} rows of cells, over the ${cells.row.length - 1}-row limit for a read with no region; pass a region`,
  )
  await expect(
    engine.variants({ adapterConfig, region, rowLimit: cells.row.length }),
  ).resolves.toBeDefined()
})

test('a VCF’s records past the heap limit are refused, and read under it', async () => {
  const { adapterConfig, region } = DOG_VCF
  const read = (heapLimit: number) => [
    engine.variants({ adapterConfig, region, heapLimit }),
    engine.features({ adapterConfig, region, bpPerPx: 10, heapLimit }),
  ]
  for (const refused of read(1000)) {
    await expect(refused).rejects.toThrow(
      /^the records of chr30:.* pass the 1000-byte heap limit; read a smaller region$/,
    )
  }
  for (const kept of read(1e9)) {
    await expect(kept).resolves.toBeDefined()
  }
})

test('samples past the row limit are refused before any is decoded', async () => {
  const { adapterConfig, region } = DOG_VCF
  const { vcf } = await engine.features({ adapterConfig, region, bpPerPx: 10 })
  const rows = vcf!.samples.sample.length
  const decode = jest.spyOn(VcfFeature.prototype, 'get')
  await expect(
    engine.features({ adapterConfig, region, bpPerPx: 10, rowLimit: rows - 1 }),
  ).rejects.toThrow(`the file gives ${rows} rows of samples, over the`)
  expect(decode).not.toHaveBeenCalledWith('samples')
  decode.mockRestore()
})

// Names alone, of every isoform at every zoom, so only the name gate moves
// with bpPerPx
const NAMES = {
  ...GROW,
  transcripts: { mode: 'all' },
  labels: { description: { show: false } },
}

// The zoom that puts `count` features over ctgA:1-50000 just under the
// density past which names hide
const bpPerPxAtLabelLimit = (count: number) =>
  (0.999 * 50_000 * MAX_LABEL_FEATURE_DENSITY) / count

// A feature crossing two regions is one feature on screen, so it counts once
// toward the label density the display gates labels on.
test('label density counts a feature crossing two regions once', async () => {
  const { region: _, ...rest } = GFF3
  const split = {
    ...rest,
    regions: [
      { refName: 'ctgA', start: 0, end: 25000 },
      { refName: 'ctgA', start: 25000, end: 50000 },
    ],
  }
  const free = await engine.features({ ...split, bpPerPx: 1, display: NAMES })
  const unique = new Set(free.features.id).size
  expect(free.features.id.length).toBeGreaterThan(unique)
  const atTheLimit = await engine.features({
    ...split,
    bpPerPx: bpPerPxAtLabelLimit(unique),
    display: NAMES,
  })
  expect(atTheLimit.labels.text).toEqual(free.labels.text)
})

// The display skips a hidden section's features when it counts on-screen ids
// (`labelDensityPerPx`), so the export does too.
test('label density leaves out the features of a hidden section', async () => {
  const { sections } = await engine.features({
    ...GFF3,
    display: { ...GROW, facet: { field: 'strand' } },
  })
  const facet = { field: 'strand', hidden: [sections.key[0]!] }
  const free = await engine.features({
    ...GFF3,
    bpPerPx: 1,
    display: { ...NAMES, facet },
  })
  const shown = new Set(free.features.id).size
  const atTheLimit = await engine.features({
    ...GFF3,
    bpPerPx: bpPerPxAtLabelLimit(shown),
    display: { ...NAMES, facet },
  })
  expect(free.labels.text.length).toBeGreaterThan(0)
  expect(atTheLimit.labels.text).toEqual(free.labels.text)
})

// The worker records a box's value as it colors it, before the region's
// window drops the boxes outside it, so a transcript crossing the region on
// its intron alone records a value no box on screen paints. The display keys
// what its on-screen features' boxes paint (`onScreenColorValues`), and the
// export calls the same key.
test('the key leaves out a value only a box outside the region paints', async () => {
  const t = await engine.features({
    adapterConfig: {
      type: 'FromConfigAdapter',
      features: [
        {
          uniqueId: 'spanning',
          refName: 'ctgA',
          start: 0,
          end: 1000,
          type: 'mRNA',
          source: 'intronOnly',
          subfeatures: [
            { refName: 'ctgA', start: 0, end: 100, type: 'exon' },
            { refName: 'ctgA', start: 900, end: 1000, type: 'exon' },
          ],
        },
        {
          uniqueId: 'inside',
          refName: 'ctgA',
          start: 400,
          end: 600,
          type: 'mRNA',
          source: 'drawn',
          subfeatures: [
            { refName: 'ctgA', start: 400, end: 600, type: 'exon' },
          ],
        },
        {
          uniqueId: 'beside',
          refName: 'ctgA',
          start: 450,
          end: 550,
          type: 'mRNA',
          source: 'alsoDrawn',
          subfeatures: [
            { refName: 'ctgA', start: 450, end: 550, type: 'exon' },
          ],
        },
      ],
    },
    region: { refName: 'ctgA', start: 300, end: 700 },
    bpPerPx: 1,
    display: { ...GROW, encoding: { color: { field: 'source' } } },
  })
  expect(t.features.id).toEqual(
    expect.arrayContaining(['spanning', 'inside', 'beside']),
  )
  expect([...t.legend.label].sort()).toEqual(['alsoDrawn', 'drawn'])
})

test('features the rows cannot hold are counted and warned of, and none is warned of when all fit', async () => {
  const bed = path.join(
    mkdtempSync(path.join(tmpdir(), 'tables-')),
    'dense.bed',
  )
  writeFileSync(
    bed,
    Array.from({ length: 20_000 }, (_, i) => {
      const start = (i * 7919) % 100_000
      return `ctgA\t${start}\t${start + 2000 + ((i * 37) % 7000)}\tf${i}\n`
    }).join(''),
  )
  const denseRead = {
    adapterConfig: {
      type: 'BedAdapter',
      bedLocation: { uri: pathToFileURL(bed).href },
    },
    region: { refName: 'ctgA', start: 0, end: 100_000 },
    bpPerPx: 100_000 / 1500,
    display: GROW,
  }
  const dense = await engine.features(denseRead)
  expect(dense.truncated).toBeGreaterThan(0)
  expect(dense.features.id.length + dense.truncated).toBe(20_000)
  expect(dense.warnings).toEqual([
    expect.stringContaining(`${dense.truncated} features in view`),
  ])
  const { region, ...denseArgs } = denseRead
  const halves = await engine.features({
    ...denseArgs,
    regions: [
      { ...region, end: 50_000 },
      { ...region, start: 50_000 },
    ],
  })
  expect(new Set(halves.features.id).size + halves.truncated).toBe(20_000)
  expect((await engine.features(GFF3)).warnings).toEqual([])
})
