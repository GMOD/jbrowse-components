import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'

import type { ConfigModelForFields } from '@jbrowse/core/configuration'

/**
 * The slots every MAF adapter has beyond its own file format, the ones
 * `MafAdapterBase` reads. The config-doc generator renders a spread slot's
 * `description`, never the JSDoc above it, so the description is the whole
 * explanation. `summaryAdapter` is the parameter because what a zoom-out read
 * costs depends on the file it reads.
 */
export function mafAdapterConfigSchemaFields({
  summaryAdapter,
}: {
  /** e.g. "The zoom-out tier. A tabix MAF holds every species' bases…" */
  summaryAdapter: string
}) {
  return {
    /**
     * #slot
     */
    samples: {
      type: 'frozen',
      description:
        "string[] or {id:string,label:string,color?:string,assemblyName?:string,assemblyConfigLocation?:UriLocation}[]; assemblyName makes rows for that sample navigable to the genome named by assemblyName, and assemblyConfigLocation gives the location to load that assembly from when the session lacks it. Any other key is an attribute of the species, as { id: 'mm39', clade: 'Glires' }: the arrangement drawer lists it as a column, and rows.color, rows.annotations, rows.subtitle and rows.filter read it",
      defaultValue: [],
    },
    /**
     * #slot
     */
    treeLocation: {
      type: 'maybeFileLocation',
      description:
        'newick tree naming and ordering the species rows; its leaf names are the sample ids, and any `samples` entries supply labels, colors and attributes matched by id',
    },
    /**
     * #slot
     */
    summaryAdapter: {
      type: 'maybeFrozen',
      holds: 'adapter',
      description: summaryAdapter,
    },
    ...samplesTsvAdapterConfigSchemaFields,
    /**
     * #slot
     */
    framesAdapter: {
      type: 'maybeFrozen',
      holds: 'adapter',
      description:
        "optional sub-adapter (typically a BigBedAdapter over a UCSC multiz<N>wayFrames.bb) supplying each species' CDS reading frames for the frames strip, the codon view and the codon conservation band; leave it unset to disable",
    },
  } as const
}

export const retiredMafAdapterSpellings = {
  nhLocation: (treeLocation: unknown) => ({ treeLocation }),
}

/** The node of any MAF adapter, read through the slots all four declare. */
export type MafAdapterConfigModel = ConfigModelForFields<
  ReturnType<typeof mafAdapterConfigSchemaFields>
>
