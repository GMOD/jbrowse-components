import type { ConfigModelForFields } from '@jbrowse/core/configuration'

/**
 * How a comparative adapter reading PAF-shaped records names its assemblies:
 * the ordered pair, the two single-string alternatives, and the PanSN prefix
 * each assembly goes by in the file.
 *
 * Six adapters declared the first three and had drifted into four wordings of
 * the same three sentences. Nothing behaved differently; the config pages just
 * said it differently six times.
 *
 * A file whose sequence names carry an assembly's PanSN prefix reads by name,
 * so `assemblyNames` may then list any number of assemblies in any order;
 * otherwise it is the ordered [query, target] pair. See `genomeMode.ts`.
 */
export const pairwiseAssemblyFields = {
  assemblyNames: {
    type: 'stringArray',
    defaultValue: [],
    description:
      'Array of assembly names to use for this file. For a two-genome file the query assembly name is the first value in the array, target assembly name is the second; a file whose sequence names carry PanSN prefixes lists any number, in any order',
  },
  targetAssembly: {
    type: 'string',
    defaultValue: '',
    description: 'Alternative to assemblyNames: the target assembly name',
  },
  queryAssembly: {
    type: 'string',
    defaultValue: '',
    description: 'Alternative to assemblyNames: the query assembly name',
  },
  assemblyNameToPanSN: {
    type: 'frozen',
    defaultValue: {},
    description:
      'Maps an assembly name to its PanSN prefix in the file, when they differ: assembly `grape` stored as `Vitis_vinifera#1#chr1` needs `{ grape: "Vitis_vinifera" }`. A prefix may name a sample or one haplotype (`{ grape_hap1: "grape#1" }`). Unmapped assemblies are their own prefix.',
  },
} as const

export type PairwiseAssemblyConfigModel = ConfigModelForFields<
  typeof pairwiseAssemblyFields
>
