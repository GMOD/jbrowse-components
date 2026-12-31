// Ordered `guide_category` values for each hand-written guide directory. A page
// declares one of these in its frontmatter; that value sections it on the
// landing-page index (scripts/generate-guide-indexes.ts) and heads its run of
// pages in the sidebar (docs-sidebar.ts), in the order listed here. Keeping the
// orders in one place stops the two groupings from drifting — a page's sidebar
// neighbors and its overview-page section are guaranteed to match.
//
// Keep these names SHORT, though no longer to a character budget: they were
// prefixed onto every page label until the sidebar grew heading rows, so
// "<Category>: <Title>" had to fit ~40 characters, and "Callbacks and
// customization" wrapped every page under it, which is why it is now just
// "Callbacks". A heading is written once on a line of its own and can afford
// more, but it is also read as a group name rather than as part of a title, so
// short still wins.
//
// Every name has to SAY something. Both guide dirs used to end in an "Other
// features" bucket, which named nothing and meant something different in each
// dir. The pages in them were not actually miscellaneous — user_guides' were
// mostly sequence operations, config_guides' were session/appearance settings
// and deployment ops — so they are named for that now. A page that fits no
// category is a signal the categories are wrong, not that a drawer is needed.

export const USER_CATEGORIES = [
  'General usage',
  'Track types',
  'Views',
  'Sequence tools',
  'Analysis',
  'Tutorials',
]

export const CONFIG_CATEGORIES = [
  'Core configuration',
  'Track types',
  'Callbacks',
  'Appearance',
  'Deployment',
]

// 'Plugins' follows 'Getting started' so that the overview page of that name
// (developer_guides/pluggable_elements.md, tagged 'Getting started') lands
// directly above the twelve pages it introduces. With 'Core concepts' between
// them, six unrelated entries separated the index from its own section.
export const DEVELOPER_CATEGORIES = [
  'Getting started',
  'Plugins',
  'Core concepts',
  'Advanced topics',
]

// Ordered `tutorial_category` values, shared by the tutorials landing page and
// the user guide index. An unlisted or missing category lands in
// TUTORIAL_FALLBACK.
//
// One category per page, not tags: these are section headings on one page, and
// `## See also` already links the sibling in another section with the reason.
// The variant headings go by what the reader was handed: a list of calls, copy
// number, or a cohort's genotypes. 'Getting started' leads, since the grant aim
// is JBrowse running on other groups' websites. A heading names a task or a
// field, never a website or a feature of ours. A section too big to scan splits
// into TUTORIAL_SUBCATEGORIES rather than into more top-level headings.
export const TUTORIAL_CATEGORIES = [
  'Getting started',
  'Synteny & comparative genomics',
  'Pangenomes',
  'Reviewing variant calls',
  'Copy number',
  'Cohorts and populations',
  'Epigenomics & single cell',
  'Transcriptomics & proteins',
  'Genes & annotation',
  'Configuration & embedding',
  'Automation',
]

export const TUTORIAL_FALLBACK = 'More tutorials'

// Root-level docs the tutorial indexes also list, with their section.
export const TUTORIAL_EXTRA_DOCS: Record<string, string> = {
  quickstart_web: 'Getting started',
  quickstart_desktop: 'Getting started',
  cookbook: 'Configuration & embedding',
  agents: 'Automation',
}

// Ordered `tutorial_subcategory` values per category. A page in one of these
// categories without a subcategory draws above the subsections.
export const TUTORIAL_SUBCATEGORIES: Record<string, string[]> = {
  'Synteny & comparative genomics': [
    'Whole-genome alignments',
    'Ortholog tables',
  ],
  Pangenomes: ['HPRC release 2', 'Other species', 'Building a graph'],
  'Transcriptomics & proteins': ['Variants on protein structures'],
  'Cohorts and populations': ['Dog10K'],
}

// Curated order within each section, by slug; unlisted slugs follow
// alphabetically. Includes the root-level and external cards only the landing
// page shows.
export const TUTORIAL_ORDER = [
  'quickstart_web',
  'quickstart_desktop',
  'genomes_basics',
  'genomes_synteny',
  'synteny_visualization',
  'hg002_haplotypes',
  'hg38_vertebrates_synteny',
  'syri_synteny',
  'mcscan_synteny_grape_peach',
  'orthofinder_synteny',
  'primate_orthologs_synteny',
  'ecoli_orthologs_synteny',
  'pangenome_arabidopsis_genes',
  'odp_linkage_groups_synteny',
  'brassica_ancestral_blocks_synteny',
  'homoeolog_synteny',
  'pangenome_hprc',
  'pangenome_fly',
  'pangenome_mouse',
  'pangenome_cattle',
  'pangenome_rice',
  'pangenome_tomato',
  'pangenome_dog',
  'pangenome_arabidopsis',
  'pangenome_cactus',
  'pangenome_celegans',
  'pangenome_ecoli',
  'pangenome_prepare_graph',
  'variant_interpretation',
  'mappability_qc',
  'analyze_trio',
  'sv_callset_review',
  'cancer_sv',
  'sv_visualization_cgiab',
  'k562_fusions',
  'hic_structural_variants',
  'cnv_cgiab',
  'tcga_cohort_cnv',
  'population_cnv',
  'soybean_rhg1',
  'sv_multisamples',
  'tcga_cohort_mutations',
  'population_genomics',
  'ld_human',
  'bxd_qtl',
  'dog10k_selection',
  'dog10k_svs',
  'dog10k_roh',
  'local_ancestry',
  'methylation',
  'bisulfite',
  'chipseq_peaks',
  'chromhmm',
  'scrna_pseudobulk',
  'alphagenome',
  'rnaseq',
  'circular_rna',
  'dtu',
  'protein_variants_met_exon14',
  'genomes_proteins',
  'protein_variants_sickle_cell',
  'new_genome',
  'protein_domains',
  'organelle_map',
  'hepatitis_b',
  'prokka_genbank',
  'cookbook',
  'embed_linear_genome_view',
  'embedding_examples',
  'agent_synteny',
  'agents',
]

// Cards on the landing page that link out of the site.
export const TUTORIAL_EXTERNAL_CARDS = [
  {
    key: 'embedding_examples',
    href: 'https://jbrowse.org/storybook/lgv/',
    title: 'Embedded component examples',
    description:
      'Copy the code behind working React examples: your own colors and theme, buttons that drive the view, gene search and saved sessions',
    category: 'Configuration & embedding',
  },
]

// Curated lead pages within a `guide_category`, by slug — the same idea as
// TUTORIAL_ORDER above, for the same reason. A category sorted purely
// alphabetically leads with whichever page happens to start with an early
// letter, which buried "config.json format" fifth of the nine Core
// configuration pages and put "Writing a plugin" *after* "Writing a no-build
// plugin". Slugs here sort first, in this order; everything else follows
// alphabetically by label as before. Only list a page whose position this
// actually changes (user_guides needs no entry — "Basic usage" already leads
// General usage on its own).
export const GUIDE_ORDER: Record<string, string[]> = {
  config_guides: [
    'intro',
    'assemblies',
    'tracks',
    // the site, then its data host, then the login pages: whose data it is
    // first, and the recipes after
    'deploying',
    'serving_data',
    'behind_a_login',
    'login_basic_auth',
    'login_single_sign_on',
    'login_aws_cognito',
    'login_google_cloud',
    'authentication',
  ],
  // pluggable_elements last of Getting started: it is the index for the
  // 'Plugins' category, which DEVELOPER_CATEGORIES puts next.
  //
  // The three display pages lead 'Plugins' in escalation order. Alphabetically
  // creating_gpu_display sorts above plotting_features, so the sidebar led with
  // the shader path while both guides tell you to start on Canvas2D and move up
  // only when a profile says so.
  developer_guides: [
    'simple_plugin',
    'no_build_plugin',
    'pluggable_elements',
    'creating_display',
    'plotting_features',
    'creating_gpu_display',
  ],
}

// Rank of a page within its category: listed slugs first in listed order, the
// rest after (the caller's existing alphabetical-by-label order is preserved by
// a stable sort). Takes either a bare page slug or the `<dirName>/<slug>` id
// the sidebar carries.
export function guideRank(dirName: string, slug: string): number {
  const order = GUIDE_ORDER[dirName]
  const prefix = `${dirName}/`
  const bare = slug.startsWith(prefix) ? slug.slice(prefix.length) : slug
  const i = order ? order.indexOf(bare) : -1
  return i === -1 ? Number.MAX_SAFE_INTEGER : i
}

// Maps an autogenerated sidebar `dirName` to its category order. Only the
// hand-written guide dirs order by frontmatter `guide_category`; `config` and
// `models` order by the category in their generated `sidebar_label`, and `api`
// not at all. `tutorials` is deliberately absent: its sidebar list stays flat
// and alphabetical, with no prefix — the landing page sections the same pages,
// which is enough categorization. The grouping the sidebar does have comes from
// the labels themselves: a tutorial's sidebar_label leads with the word its kin
// lead with ("Synteny (…)", "SVs (…)", "Pangenome (…)"), so sorting them
// alphabetically puts each family in one run. agent-docs/reference/WEBSITE_WRITING.md is where
// that convention is written for authors.
export const GUIDE_CATEGORY_ORDER: Record<string, string[]> = {
  user_guides: USER_CATEGORIES,
  config_guides: CONFIG_CATEGORIES,
  developer_guides: DEVELOPER_CATEGORIES,
}

// Generated reference sections the sidebar leaves out: pieces a display or
// session is built from, which its own page links to. The index pages
// (/docs/config/, /docs/models/) list them, and the sidebar's search finds them
// by name.
export const UNLISTED_REFERENCE_CATEGORIES = new Set([
  'Mixin',
  'Display setting',
])

// Alphabetical, except that the config reference's 115 display settings go
// last: in the middle they push Track and View several screens down.
export function compareReferenceCategories(a: string, b: string) {
  const last = 'Display setting'
  return Number(a === last) - Number(b === last) || a.localeCompare(b)
}
