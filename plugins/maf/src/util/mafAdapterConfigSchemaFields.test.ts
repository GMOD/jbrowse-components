import {
  getConfigurationSchemaDefinition,
  readConfObject,
} from '@jbrowse/core/configuration'

import bgzipMaf from '../BgzipMafAdapter/configSchema.ts'
import bgzipTaffy from '../BgzipTaffyAdapter/configSchema.ts'
import bigMaf from '../BigMafAdapter/configSchema.ts'
import mafTabix from '../MafTabixAdapter/configSchema.ts'

const SCHEMAS = {
  BgzipMafAdapter: bgzipMaf,
  BgzipTaffyAdapter: bgzipTaffy,
  BigMafAdapter: bigMaf,
  MafTabixAdapter: mafTabix,
}

function slot(schema: (typeof SCHEMAS)[keyof typeof SCHEMAS], name: string) {
  return getConfigurationSchemaDefinition(schema)?.[name] as
    | { type: string; defaultValue: unknown; description?: string }
    | undefined
}

const NAMES = Object.keys(SCHEMAS) as (keyof typeof SCHEMAS)[]

// jbrowse-plugin-mafviewer 1.6.1, the last release for v4, spelled the tree
// `nhLocation` and the reference species `refAssemblyName`.
test.each(['BgzipTaffyAdapter', 'BigMafAdapter', 'MafTabixAdapter'] as const)(
  '%s loads a v4 nhLocation as treeLocation',
  adapter => {
    const conf = SCHEMAS[adapter].create({
      type: adapter,
      nhLocation: { uri: 'tree.nh' },
    })
    expect(readConfObject(conf, 'treeLocation')).toMatchObject({
      uri: 'tree.nh',
    })
  },
)

test('MafTabixAdapter loads a v4 refAssemblyName as refSample', () => {
  const conf = mafTabix.create({
    type: 'MafTabixAdapter',
    refAssemblyName: 'hg38',
  })
  expect(readConfObject(conf, 'refSample')).toBe('hg38')
})

// The slots `MafAdapterBase` reads. Each adapter used to spell them out
// itself, and two had drifted: both bgzip schemas' `samples` description
// stopped at `assemblyName` and never mentioned `assemblyConfigLocation`, which
// `normalizeSamples` honors on all four — so a `.maf.gz` track's config page
// said the field did not exist.
test.each(['samples', 'treeLocation', 'samplesTsvLocation', 'framesAdapter'])(
  '%s is one table, not four',
  name => {
    const first = slot(SCHEMAS[NAMES[0]!], name)
    expect(first).toBeDefined()
    for (const adapter of NAMES.slice(1)) {
      expect(slot(SCHEMAS[adapter], name)).toEqual(first)
    }
  },
)

test('the samples description names both navigation fields', () => {
  for (const adapter of NAMES) {
    expect(slot(SCHEMAS[adapter], 'samples')?.description).toContain(
      'assemblyConfigLocation',
    )
  }
})

// The one slot whose prose is genuinely per format — what a zoom-out read costs
// depends on the file it reads — so only its shape is shared.
test('summaryAdapter keeps its type across the four', () => {
  for (const adapter of NAMES) {
    expect(slot(SCHEMAS[adapter], 'summaryAdapter')).toMatchObject({
      type: 'maybeFrozen',
    })
    expect(slot(SCHEMAS[adapter], 'summaryAdapter')).not.toHaveProperty(
      'defaultValue',
    )
  }
})
