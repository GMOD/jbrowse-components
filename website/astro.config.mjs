import fs from 'node:fs/promises'
import { glob } from 'node:fs/promises'
import path from 'node:path'

import { unified } from '@astrojs/markdown-remark'
import icon from 'astro-icon'
import { defineConfig, fontProviders } from 'astro/config'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified as remarkProcessor } from 'unified'

import { emitRawMarkdown, rawDocPages } from './src/lib/emit-raw-markdown.ts'
import rehypeBaseUrls from './src/lib/rehype-base-urls.ts'

// allows deploying to an alternative suburi, e.g. for staging builds
const BASE = process.env.SITE_BASE_PATH || '/jb2'
const SITE = 'https://jbrowse.org'

function fixAbsoluteLinks() {
  return {
    name: 'fix-absolute-links',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const dirPath = dir instanceof URL ? dir.pathname : dir
        for await (const file of glob('**/*.html', { cwd: dirPath })) {
          const fullPath = path.join(dirPath, file)
          const content = await fs.readFile(fullPath, 'utf-8')
          const fixed = content.replace(
            new RegExp(`(<a\\s[^>]*href=")(/)(?!${BASE.slice(1)}/|/)`, 'g'),
            `$1${BASE}/`,
          )
          if (fixed !== content) {
            await fs.writeFile(fullPath, fixed)
          }
        }
      },
    },
  }
}

// The docs render pool (src/lib/markdown-pool.ts) spawns workers off a real
// source file, which the SSR bundle it runs from cannot point at. This config
// can: it is the one module in the build whose import.meta.url is still in the
// tree. On `astro:build:start` rather than `astro:config:setup`, because the
// pool is for the build — `astro dev` renders one page at a time and would pay
// the whole corpus to serve the first request.
function markdownWorkerPath() {
  return {
    name: 'markdown-worker-path',
    hooks: {
      'astro:build:start': () => {
        process.env.MARKDOWN_WORKER_PATH = new URL(
          './src/lib/markdown-worker.ts',
          import.meta.url,
        ).pathname
      },
    },
  }
}

// Raw `/docs/<slug>.md` files for LLM/agent consumption and the copy button
// (see src/lib/emit-raw-markdown.ts and the /llms.txt index). The parser is
// built here from static imports: this config runs in Vite's module runner,
// which is closed by `astro:build:done`, so an `import()` from the hook fails.
function emitRawMarkdownIntegration() {
  const docsDir = new URL('./docs', import.meta.url).pathname
  const origin = `${SITE}${BASE}`
  const processor = remarkProcessor().use(remarkParse).use(remarkGfm)
  const parse = markdown => processor.parse(markdown)
  const route = new RegExp(`^${BASE}/docs/(.+)\\.md$`)
  return {
    name: 'emit-raw-markdown',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (req, res, next) => {
          const slug = route.exec(req.url?.split('?')[0] ?? '')?.[1]
          const md = slug
            ? (await rawDocPages({ docsDir, origin, parse })).get(slug)
            : undefined
          if (md === undefined) {
            next()
          } else {
            res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
            res.end(md)
          }
        })
      },
      'astro:build:done': async ({ dir }) => {
        await emitRawMarkdown({
          docsDir,
          distDir: dir instanceof URL ? dir.pathname : dir,
          origin,
          parse,
        })
      },
    },
  }
}

export default defineConfig({
  site: SITE,
  base: BASE,
  publicDir: './static',
  trailingSlash: 'always',
  // A renamed docs page keeps its old URL working, but only when that URL was
  // ever live: the site has no other redirect layer (S3 + CloudFront serve the
  // built files as-is), and a page that only ever reached staging has nothing
  // pointing at it. Check with `curl -o /dev/null -w '%{http_code}'` against
  // https://jbrowse.org/jb2/docs/<old-slug>/ before adding an entry — prod is
  // well behind staging, so most new pages are not there.
  // The destination carries BASE itself: Astro writes it verbatim into the
  // `<meta http-equiv="refresh">`, and fixAbsoluteLinks only rewrites `<a href>`.
  redirects: {
    '/gallery/': `${BASE}/demos/`,
    '/docs/quickstarts/quickstart_web/': `${BASE}/docs/quickstart_web/`,
    '/docs/config/lineargenomeviewplugin/': `${BASE}/docs/config/lineargenomeviewconfigschema/`,
    '/docs/jbrowse_jupyter/': `${BASE}/docs/jbrowse_anywidget/`,
    '/docs/config_and_session_json/': `${BASE}/docs/automating/`,
    '/docs/agents_mcp/': `${BASE}/docs/agents/`,
    '/docs/developer_guides/drawer_widgets/': `${BASE}/docs/developer_guides/creating_widget/`,
    '/docs/agents_web/': `${BASE}/docs/agents/`,
    '/docs/agents_skills/': `${BASE}/docs/agents/#skills`,
    '/docs/agents_capture/': `${BASE}/docs/agents_authoring/#rendering-it`,
    '/docs/tutorials/pangenome_nonhuman/': `${BASE}/docs/tutorials/pangenome_cattle/`,
    '/docs/tutorials/pangenome_graph_nested/': `${BASE}/docs/tutorials/pangenome_mouse/`,
    '/docs/tutorials/genomes_pangenome/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_graph_reading/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/hprc_multiway_synteny/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/amylase_haplotypes/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_hprc_haplotypes/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_hprc_repeats/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_hprc_part2/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_hprc_carriers/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_hprc_part3/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/pangenome_hprc_part5/': `${BASE}/docs/tutorials/pangenome_hprc/`,
    '/docs/tutorials/protein_variants_tp53/': `${BASE}/docs/tutorials/genomes_proteins/`,
    '/docs/tutorials/protein_variants_braf/': `${BASE}/docs/tutorials/genomes_proteins/`,
    '/docs/tutorials/protein_variants_kras/': `${BASE}/docs/user_guides/protein_views/#color-the-structure`,
    '/docs/tutorials/protein_variants_dog_myelopathy/': `${BASE}/docs/tutorials/protein_variants_sickle_cell/#dog`,
    '/docs/tutorials/protein_variants_btg2/': `${BASE}/docs/tutorials/protein_variants_sickle_cell/#check-whether-another-species-has-the-change`,
    '/docs/tutorials/alphagenome2_singlecell/': `${BASE}/docs/tutorials/alphagenome/#load-predictions-from-the-api`,
    '/docs/tutorials/alu_age/': `${BASE}/docs/config_guides/mark_display_examples/`,
    '/docs/tutorials/read_marks/': `${BASE}/docs/config_guides/mark_display_examples/#plots-over-reads`,
    '/docs/tutorials/gene_density/': `${BASE}/docs/tutorials/new_genome/#see-genes-and-repeats-along-a-whole-chromosome`,
    '/docs/tutorials/gene_prediction_review/': `${BASE}/docs/tutorials/new_genome/#compare-with-a-second-annotation`,
    '/docs/tutorials/repeatmasker_classes/': `${BASE}/docs/user_guides/multirow_feature_track/#turning-a-feature-track-into-rows`,
    '/docs/tutorials/cli_desktop/': `${BASE}/docs/user_guides/desktop/#open-a-folder-the-jbrowse-cli-built`,
    '/docs/tutorials/display_settings/': `${BASE}/docs/config_guides/tracks/#keep-a-change-made-in-the-track-menu`,
    '/docs/tutorials/tp53_structures/': `${BASE}/docs/tutorials/genomes_proteins/`,
    '/docs/tutorials/protein_variants_seedless_grape/': `${BASE}/docs/tutorials/genomes_proteins/`,
    '/docs/tutorials/ecoli_orthologs_synteny/': `${BASE}/docs/tutorials/primate_orthologs_synteny/#e-coli`,
    '/docs/tutorials/t2t_apes_cactus_synteny/': `${BASE}/docs/tutorials/hg38_vertebrates_synteny/#stack-each-genome-against-its-neighbour`,
    '/docs/tutorials/multiway_synteny_grape_peach_cacao/': `${BASE}/docs/tutorials/mcscan_synteny_grape_peach/#join-three-genomes-into-one-table`,
    '/docs/tutorials/selection_pressure/': `${BASE}/docs/tutorials/homoeolog_synteny/#dn-and-ds`,
    '/docs/tutorials/circular_synteny/': `${BASE}/docs/user_guides/circular_view/#synteny-ribbons`,
    '/docs/tutorials/allvsall_synteny/': `${BASE}/docs/tutorials/synteny_visualization/#align-every-strain-in-one-run`,
    '/docs/tutorials/scatac_pseudobulk/': `${BASE}/docs/tutorials/scrna_pseudobulk/`,
    '/docs/tutorials/ld_mosquitoes/': `${BASE}/docs/tutorials/ld_human/`,
    '/docs/tutorials/dog10k_lof/': `${BASE}/docs/tutorials/protein_variants_sickle_cell/#dog`,
    '/docs/tutorials/giab_hg002_reads/': `${BASE}/docs/user_guides/alignments_track/`,
    '/docs/user_guides/hub_url/': `${BASE}/docs/user_guides/connections/#opening-a-hub-by-url`,
    '/docs/user_guides/multiquantitative_track/': `${BASE}/docs/user_guides/quantitative_track/`,
    '/docs/config_guides/multiquantitative_track/': `${BASE}/docs/config_guides/quantitative_track/`,
    '/docs/config_guides/avoiding_stale_config/': `${BASE}/docs/config_guides/deploying/#cache-busting-in-indexhtml`,
  },
  // Astro's default HTML minifier strips whitespace-only text nodes between
  // elements, so `<strong>a</strong>\n<strong>b</strong>` renders as "ab" and
  // authoring needs ugly {' '} spacers. Turning it off keeps normal HTML
  // whitespace (the browser collapses runs to one space); the size cost is
  // negligible for a static docs site.
  compressHTML: false,
  // No React integration: every component here is .astro and there are no
  // client: directives, so adding it only emits an unreferenced ~190KB React
  // runtime chunk. Re-add it (and the react deps) if an island comes back.
  integrations: [
    icon(),
    markdownWorkerPath(),
    fixAbsoluteLinks(),
    emitRawMarkdownIntegration(),
  ],
  // Self-hosted Roboto, served from our own origin — no render-blocking request
  // to fonts.googleapis.com. Exposed as var(--font-roboto); emit the <Font> tags
  // with <Font cssVariable> in the head.
  //
  // The file is VENDORED rather than fetched, which is the difference between
  // this and what it replaced. `fontProviders.google()` downloads from
  // fonts.gstatic.com at build time, so a docs build depended on Google being
  // reachable — and on 2026-08-10 it wasn't, and `Build website` failed on
  // CannotFetchFontFile with nothing wrong in the tree. Same objection as
  // website/scripts/third-party-hosts.txt makes about figure specs: a build
  // should not need a server we do not run.
  //
  // One file covers every weight because Roboto v51's latin subset is a variable
  // font (wght axis 100-900, 363 glyphs, 42 kB) — the five weights below all
  // resolved to the same URL from Google. Apache-2.0, so vendoring is clean; the
  // licence travels in fonts/LICENSE.txt beside it.
  //
  // To update: fetch the css2 URL in fonts/README.md with a browser user-agent,
  // take the `/* latin */` woff2, and drop it in. Not automated on purpose —
  // automating it would put the network back in the build.
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Roboto',
      cssVariable: '--font-roboto',
      // under `options`, not alongside `name` — the family type puts every
      // provider-specific key there
      options: {
        variants: [
          {
            src: ['./src/assets/fonts/roboto-latin-variable.woff2'],
            weight: '100 900',
            style: 'normal',
          },
        ],
      },
    },
  ],
  // NOTE: this only applies to Astro's built-in markdown (the `.md` *pages* like
  // features/gallery — base-URL rewriting only). Docs and blog render
  // through the richer unified pipeline in src/lib/markdown.ts (admonitions,
  // figures, tagged fences, shiki); those extras do NOT work in `.md` pages.
  markdown: {
    processor: unified({
      rehypePlugins: [[rehypeBaseUrls, { base: BASE }]],
    }),
  },
})
