export type {
  ActionAnchor,
  Annotation,
  AnnotationAnchor,
  BaseSpecFields,
  BrowserScreenshotSpec,
  CliSpec,
  BrowserSpecFields,
  ComposeSpec,
  EmbeddedSpec,
  NotebookSpec,
  ScreenshotAction,
  ScreenshotSpec,
  ScreenshotStage,
  SessionUrlSpec,
} from './screenshot-spec-types.ts'

import { liveHref } from '../src/lib/code-base.ts'
import { agentSyntenySpecs } from './specs/agent_synteny.ts'
import { alignmentsSpecs } from './specs/alignments.ts'
import { alphagenomeSpecs } from './specs/alphagenome.ts'
import { alphagenome2Specs } from './specs/alphagenome2.ts'
import { bigwigSpecs } from './specs/bigwig.ts'
import { brassicaAckSpecs } from './specs/brassica_ack.ts'
import { cancerSvSpecs } from './specs/cancer_sv.ts'
import { chipseqPeaksSpecs } from './specs/chipseq_peaks.ts'
import { circrnaSpecs } from './specs/circrna.ts'
import { circularSpecs } from './specs/circular.ts'
import { cnv1000gSpecs } from './specs/cnv1000g.ts'
import { configGuideSpecs } from './specs/config_guides.ts'
import { cookbookSpecs } from './specs/cookbook.ts'
import { dog10kSpecs } from './specs/dog10k.ts'
import { dtuSpecs } from './specs/dtu.ts'
import { embeddedSpecs } from './specs/embedded.ts'
import { featuresSpecs } from './specs/features.ts'
import { geneDensitySpecs } from './specs/gene_density.ts'
import { geneRowSpecs } from './specs/gene_rows.ts'
import { genomesBasicsSpecs } from './specs/genomes_basics.ts'
import { grantSpecs } from './specs/grant.ts'
import { grantCalloutSizeSpecs } from './specs/grant_callout_sizes.ts'
// the pangenome graph figures, split by organism — see specs/graph-fixtures.ts
import { ecoliGraphSpecs } from './specs/graph-ecoli.ts'
import { hprcGraphSpecs } from './specs/graph-hprc.ts'
import { mouseCattleGraphSpecs } from './specs/graph-mouse-cattle.ts'
import { graphReadingSpecs } from './specs/graph-reading.ts'
import { riceFlyGraphSpecs } from './specs/graph-rice-fly.ts'
import { gwasSpecs } from './specs/gwas.ts'
import { hepatitisBSpecs } from './specs/hepatitis_b.ts'
import { hg002HaplotypeSpecs } from './specs/hg002_haplotypes.ts'
import { hicSpecs } from './specs/hic.ts'
import { hprcHaplotypeSpecs } from './specs/hprc_haplotypes.ts'
// jbrowse-img CLI example figures (products/jbrowse-img/README.md)
import { jbrowseImgSpecs } from './specs/jbrowse-img.ts'
import { ldSpecs } from './specs/ld.ts'
import { linkageGroupsSpecs } from './specs/linkage_groups.ts'
import { mafSpecs } from './specs/maf.ts'
import { markDisplayExampleSpecs } from './specs/mark_display_examples.ts'
import { marksSpecs } from './specs/marks.ts'
import { methylationSpecs } from './specs/methylation.ts'
import { msaSpecs } from './specs/msa.ts'
import { newGenomeSpecs } from './specs/new_genome.ts'
import { organelleMapSpecs } from './specs/organelle_map.ts'
import { pangenesSpecs } from './specs/pangenes.ts'
import { pangenomeSpecs } from './specs/pangenome.ts'
import { pangenomeCactusSpecs } from './specs/pangenome_cactus.ts'
import { pangenomeCattlePolledSpecs } from './specs/pangenome_cattle_polled.ts'
import { pangenomePrepareGraphC4Specs } from './specs/pangenome_prepare_graph_c4.ts'
import { pangenomeTomatoSpecs } from './specs/pangenome_tomato.ts'
import { paperCohortSpecs } from './specs/paper-cohort.ts'
import { paperDrosophilaSpecs } from './specs/paper-drosophila.ts'
import { paperEcoliSpecs } from './specs/paper-ecoli.ts'
import { paperHprcMinimap2Specs } from './specs/paper-hprc-minimap2.ts'
import { paperHprcWorkspaceSpecs } from './specs/paper-hprc-workspace.ts'
import { paperSvReadsSpecs } from './specs/paper-sv-reads.ts'
import { paperSvSpecs } from './specs/paper-sv.ts'
import { popgenSpecs } from './specs/popgen.ts'
import { prokkaGenbankSpecs } from './specs/prokka_genbank.ts'
import { proteinDomainsSpecs } from './specs/protein_domains.ts'
import { proteinBrca1M1775rSpecs } from './specs/protein_figure_brca1_m1775r.ts'
import { proteinCcr5Delta32Specs } from './specs/protein_figure_ccr5_delta32.ts'
import { proteinCcr5GeneSpecs } from './specs/protein_figure_ccr5_gene.ts'
import { proteinGallerySpecs } from './specs/protein_figure_gallery.ts'
import { proteinHbbE6vSpecs } from './specs/protein_figure_hbb_e6v.ts'
import { proteinHbbE6vMsaSpecs } from './specs/protein_figure_hbb_e6v_msa.ts'
import { proteinHbbE6vPocketSpecs } from './specs/protein_figure_hbb_e6v_pocket.ts'
import { proteinKrasG12cSpecs } from './specs/protein_figure_kras_g12c.ts'
import { proteinMetEx14Specs } from './specs/protein_figure_met_ex14.ts'
import { proteinSncaE46kSpecs } from './specs/protein_figure_snca_e46k.ts'
import { proteinTp53Y220cSpecs } from './specs/protein_figure_tp53_y220c.ts'
import { proteinStructuresSpecs } from './specs/protein_structures.ts'
import { proteinVariantSpecs } from './specs/protein_variants.ts'
import { qcSpecs } from './specs/qc.ts'
import { qtlSpecs } from './specs/qtl.ts'
import { readMarksSpecs } from './specs/read_marks.ts'
import { riceGrainWidthSpecs } from './specs/rice_grain_width.ts'
import { rnaseqSpecs } from './specs/rnaseq.ts'
import { scatacSpecs } from './specs/scatac.ts'
import { scrnaSpecs } from './specs/scrna.ts'
import { soybeanRhg1Specs } from './specs/soybean_rhg1.ts'
import { svSpecs } from './specs/sv.ts'
import { svCallsetReviewSpecs } from './specs/sv_callset_review.ts'
import { svCgiabDisputedSpecs } from './specs/sv_cgiab_disputed.ts'
import { syntenySpecs } from './specs/synteny.ts'
import { tcgaSpecs } from './specs/tcga.ts'
import { tomatoFw32Specs } from './specs/tomato_fw32.ts'
import { trioSpecs } from './specs/trio.ts'
import { uiSpecs } from './specs/ui.ts'
import { userGuideSpecs } from './specs/user_guides.ts'
import { variantInterpretationSpecs } from './specs/variant_interpretation.ts'
import { variantsSpecs } from './specs/variants.ts'

import type { ScreenshotSpec, SessionUrlSpec } from './screenshot-spec-types.ts'

export const specs: ScreenshotSpec[] = [
  ...syntenySpecs,
  ...pangenesSpecs,
  ...agentSyntenySpecs,
  ...alignmentsSpecs,
  ...alphagenomeSpecs,
  ...alphagenome2Specs,
  ...variantsSpecs,
  ...variantInterpretationSpecs,
  ...chipseqPeaksSpecs,
  ...dtuSpecs,
  ...circrnaSpecs,
  ...rnaseqSpecs,
  ...bigwigSpecs,
  ...genomesBasicsSpecs,
  ...featuresSpecs,
  ...proteinStructuresSpecs,
  ...proteinVariantSpecs,
  ...proteinTp53Y220cSpecs,
  ...proteinGallerySpecs,
  ...proteinKrasG12cSpecs,
  ...proteinHbbE6vSpecs,
  ...proteinHbbE6vMsaSpecs,
  ...proteinHbbE6vPocketSpecs,
  ...proteinCcr5Delta32Specs,
  ...proteinMetEx14Specs,
  ...proteinCcr5GeneSpecs,
  ...proteinBrca1M1775rSpecs,
  ...proteinSncaE46kSpecs,
  ...uiSpecs,
  ...userGuideSpecs,
  ...methylationSpecs,
  ...ldSpecs,
  ...popgenSpecs,
  ...qcSpecs,
  ...scatacSpecs,
  ...scrnaSpecs,
  ...svSpecs,
  ...svCallsetReviewSpecs,
  ...svCgiabDisputedSpecs,
  ...cancerSvSpecs,
  ...circularSpecs,
  ...linkageGroupsSpecs,
  ...brassicaAckSpecs,
  ...tcgaSpecs,
  ...cnv1000gSpecs,
  ...soybeanRhg1Specs,
  ...gwasSpecs,
  ...grantCalloutSizeSpecs,
  ...geneDensitySpecs,
  ...proteinDomainsSpecs,
  ...newGenomeSpecs,
  ...hepatitisBSpecs,
  ...organelleMapSpecs,
  ...prokkaGenbankSpecs,
  ...hg002HaplotypeSpecs,
  ...pangenomeCattlePolledSpecs,
  ...hicSpecs,
  ...configGuideSpecs,
  ...qtlSpecs,
  ...riceGrainWidthSpecs,
  ...trioSpecs,
  ...tomatoFw32Specs,
  ...dog10kSpecs,
  ...mafSpecs,
  ...marksSpecs,
  ...readMarksSpecs,
  ...markDisplayExampleSpecs,
  ...msaSpecs,
  ...pangenomeSpecs,
  ...pangenomeCactusSpecs,
  ...paperHprcWorkspaceSpecs,
  ...paperHprcMinimap2Specs,
  ...paperCohortSpecs,
  ...paperDrosophilaSpecs,
  ...grantSpecs,
  ...paperSvReadsSpecs,
  ...paperEcoliSpecs,
  ...paperSvSpecs,
  ...ecoliGraphSpecs,
  ...hprcGraphSpecs,
  ...pangenomePrepareGraphC4Specs,
  ...hprcHaplotypeSpecs,
  ...geneRowSpecs,
  ...mouseCattleGraphSpecs,
  ...riceFlyGraphSpecs,
  ...pangenomeTomatoSpecs,
  ...graphReadingSpecs,
  ...cookbookSpecs,
  ...embeddedSpecs,
  ...jbrowseImgSpecs,
]

// jbrowse.org hosts the same test_data/ configs (and the cgiab/hpylori demos)
// these specs load, so every spec's session can be opened as a live, clickable
// instance. The website Figure macro uses screenshotLiveUrls to link each
// screenshot to the running view that produced it. CODE_BASE is the hosted build
// they open in — see src/lib/code-base.ts for retargeting it.
// The spec's destination before CODE_BASE is applied: an absolute url of its
// own, or the bare `?config=...` query it was captured against, which opens
// identically on the public hosted instance. gen-live-links.ts bakes these, and
// not the resolved urls, so a `JBROWSE_CODE_BASE` build still retargets links
// the generated file was written without.
export function specLiveRef(spec: ScreenshotSpec): string | undefined {
  if (spec.mode !== 'url') {
    return undefined
  }
  // a localhost capture (a local dev-plugin build, e.g. protein/connected) has
  // no public equivalent, so it can't become a reader-facing live link
  return /^https?:\/\/(localhost|127\.0\.0\.1)\b/.test(spec.url)
    ? undefined
    : spec.url
}

export function specLiveUrl(spec: ScreenshotSpec): string | undefined {
  const ref = specLiveRef(spec)
  return ref === undefined ? undefined : liveHref(ref)
}

// screenshot name -> live-instance URL (all current specs are url-mode)
export const screenshotLiveUrls: Record<string, string> = Object.fromEntries(
  specs.flatMap(spec => {
    const url = specLiveUrl(spec)
    return url ? [[spec.name, url] as const] : []
  }),
)

// screenshot name -> what to call its live link, for the specs whose link opens
// something other than a JBrowse view (see SessionUrlSpec.liveLabel). Only the
// overrides are here; the Figure macro's own default covers everything else.
export const screenshotLiveLabels: Record<string, string> = Object.fromEntries(
  specs.flatMap(spec =>
    spec.mode === 'url' && spec.liveLabel
      ? [[spec.name, spec.liveLabel] as const]
      : [],
  ),
)

// Specs whose live session is genuinely slow to open — a heavy remote fetch
// or a whole-genome view that clusters thousands of rows, which
// the reader pays for in their own browser. The Figure macro annotates their
// "Open in JBrowse" link so a reader who clicks it knows to expect a wait rather
// than a broken page. Derived from the spec, not a hand-kept list, so it can't
// drift: a raised timeout is the spec's own statement that this one is slow,
// unless it says otherwise through `slowLiveSession`. That escape exists because
// a capture budget answers a second question too — how long the sweep may wait
// on a machine rendering four of these at once — and the Hi-C block is where the
// two answers part company.
//
// Both kinds of timeout count, because a spec can put its whole wait in either.
// `readyTimeout` covers getting to a session, but a session spec that launches
// work — an MsaView building an alignment out of NCBI and EBI, an rGFA graph
// assembling itself — reaches "ready" quickly and then waits on the result in an
// action. Reading readyTimeout alone classifies such a spec by its config's
// load time rather than by the ~3 minute alignment.
const SLOW_TIMEOUT_MS = 120000

// The longest an action is allowed to wait, across a spec's own actions and
// every stage's. A stage frame is part of the same live session.
//
// Url-mode only, which is all the caller narrows to and all that can be slow in
// this sense: a cli spec runs no browser and a compose spec stacks files off
// disk, and an embedded one has no actions and ignores `stages` outright
// (validateSpecs says so).
function longestActionTimeout(spec: SessionUrlSpec) {
  const actions = [
    ...(spec.actions ?? []),
    ...(spec.stages ?? []).flatMap(stage => stage.actions ?? []),
  ]
  return Math.max(
    0,
    ...actions.map(action => ('timeout' in action && action.timeout) || 0),
  )
}

export const screenshotSlowSpecNames = new Set(
  specs
    .filter(
      spec =>
        spec.mode === 'url' &&
        (spec.slowLiveSession ??
          ((spec.readyTimeout ?? 0) >= SLOW_TIMEOUT_MS ||
            longestActionTimeout(spec) >= SLOW_TIMEOUT_MS)),
    )
    .map(spec => spec.name),
)

// Every figure produced by a spec, whether or not it has a public live URL.
// audit-figures uses this to classify a figure as autogenerated — an embedded
// or localhost-build capture is still autogenerated even though it has no
// interactive jbrowse.org link.
export const screenshotSpecNames = new Set(specs.map(spec => spec.name))
