---
name: website-writing
description: How do website prose, captions, callouts, cards, hand-written doc pages and tutorials read, and how is a tutorial laid out from its opening to its build script? Read before writing or restructuring any page under website/.
audience: internal
kind: spec
---

# Writing for the website

The house style for everything under `website/`: prose, figure captions and
callouts, cards, hand-written doc pages and tutorials. The `check-*` scripts
under `website/scripts/` (most run by the root `pnpm check-docs`) hold the parts
a grep can see, such as tutorial openings and endings, fence languages, menu
path spelling and caption length; this doc is the rest.

## Prose, captions, cards

- **No numbers that assert a result.** A number that names something (a
  variant's size, a coordinate, a cohort size) is fine; one stating what the
  figure could show goes stale unflagged. Measurements go in a table, the script
  or a spec comment.
- An aside a first-time reader does not need is a footnote (`[^name]`).
- **A caption says what JBrowse is drawing**, in one or two short sentences:
  what is on screen, and at most one mark's reading. Its subjects are tracks,
  lanes, bands and controls; the biology stops at the locus name. Shorten one by
  deleting sentences, not compressing them. Keep specific values out of captions
  and callouts.
- **A callout says what the picture cannot.** Delete one that names the largest
  thing in the frame. Shading where something starts and stops is fine. A short
  callout restating a small chip, track name or legend row in plain words stays
  ("Reads without SA tag" beside the "Not split" chip): app text reaches the
  reader at about 7 px in the docs column.
- **Ribbons in two directions keep their key**, even where the caption names the
  colors. A multi-way track's strand key has a row of its own, so a gene color
  box that covers the data can be hidden (`hideSelectors`, `floating-legend`).
  Ribbons colored by a field, such as `syri`, have their key in that same box:
  keep it, or show the key once on the track above that has the same colors.
- **Put something negative in the frame**: a reader cannot see "dense" without
  sparse beside it. Narrowing or widening the window usually supplies one.
- **Say the thing**, not what it isn't ("X rather than Y"), and never argue with
  a previous version of the page.
- A diagram's labels are names; on-image text is a label, never a paragraph.
- **One word per thing**: `color`; a row is a row and a track a track; "lane"
  only in multi-way synteny, whose menu says **Lanes**; prose over a `facet`
  config says facet. Name the object a list belongs to (`rows.sort`,
  `color.domain`).
- Card titles: dataset first, then the pipeline; no numerals, no JBrowse
  vocabulary, about 32 characters.
- Docs address a figure as `/img/...`, never by store URL.

## Videos

- **A video is for a route that ends on a result**; everything else is a figure.
  The route is one a reader would not find alone: a menu path, a dialog, a form.
  The payoff line reads the result off the last frame in the data's terms, never
  the renderer's ("the track re-fits").
- A clip retires no figure; what a clip can shorten is prose.
- **Say how a reader gets to the first frame.** A clip or `<Tour>` that opens on
  a loaded track has "What you need: ..." above it, naming the file formats the
  feature needs rather than the demo's sample. Skip it where the steps above
  already load the data, as a tutorial's do.
- **A short menu route whose figures already show both ends gets a `<Tour>`**,
  not a clip: the reader takes it in the app, and nothing is filmed or stored.
  Film the route where a view launches or a gesture is the subject. Specs are in
  `website/scripts/tour-specs.ts`.
- Filming a tour: [website/scripts/videos/CLAUDE.md](../../website/scripts/videos/CLAUDE.md).

## Hand-written doc pages

- **A table a reader could check against the code gets a generator**, not a
  hand-written copy ([api-docs/README.md](../../website/scripts/api-docs/README.md)).
- **Link a config slot's default** (`/docs/config/<type>/#slot-<name>`) or a
  value a build script owns through a marker block, rather than restating it.
- List a directory's pages with `<!-- doclist:<dir> -->`, not by hand.
- Quote a number from `agent-docs` through its measurement table or cell, and
  link the doc that owns it.
- In a `json addtrack` fence prefer `displayDefaults` to a `displays` array, and
  the whole-track shorthand (`trackId`, `uri`, `assemblyNames`) where the
  extension infers the adapter.
- **A tagged fence renders app and CLI tabs**, so the prose says what the config
  is, never "add this to `tracks`" or "run the CLI command below". An assembly
  the add-genome form has no input for (`aliases`, `geneticCodes`) gets no app
  tab, and the page gives that reader a sentence in its place.
- `config=` on a session fence, and a `json live` fence (a session spec), add
  an "Open in JBrowse" tab: prefer `config=test_data/<name>/config.json`,
  relative so `JBROWSE_CODE_BASE` retargets it. An addtrack fence takes `loc=`
  (no spaces) from a locus the page already states, and `assembly=` when that
  locus is not on the first of the track's `assemblyNames`. A link that opens a
  session spec also brings the figure recipe's tabs the fence lacks (Notebook,
  Image). **Judge what the session shows**; `check-session-urls` passing says
  only that it opens.
- **Show what a command prints in a `text output` fence directly under it**,
  pasted from a real run; the site renders it in the command's box. Put a file
  the command writes in a plain `text` fence.
- Write jexl the short way: `feature.rank`, not `get(feature,'rank')`.
- `user_guides/` drives the UI; `config_guides/` shows the JSON.

### Voice

Write dry, scientific prose: the figure shows the result, and the prose
describes what was done and what it means. A page opens with a plain paragraph,
under no summary label, saying what it shows and what makes it work, without
"this page". Open on something the title does not say, end on the last fact, and
credit the result to the mechanism that produced it.

## Tutorials

A tutorial shows a reader how to do a task in JBrowse. Cut a section that only
convinces us, the authors, that a result is right. Put the results in
informative figures and keep the prose short. Set an aside off with commas or
parentheses, or give it its own sentence; tutorials and their code comments use
no em-dashes.

### Page scope and order

- **A tutorial is one continuous line of work.** Each step consumes what the
  step before produced; if the sections could be reordered without breaking, the
  page is a user guide. The line of work can follow a task as well
  as a dataset.
- **The finished figure stands under the opening, above Prerequisites**, with its
  live link, and the setup follows it. `check-tutorial-openings` holds a new page
  to it and lists the pages still to convert.
- **A new page names the page it replaces**, or the reader's task no page covers.
- Use one dataset by default, and add a second only where the first raised the
  question the second answers.
- A closing check against the raw data stays only as a JBrowse step a reader
  would repeat on their own data, such as opening the reads under a call. Cut a
  script that re-derives the figure's claim from the file.

### Voice

- Describe what the data shows and stop at the observation. Cut a thesis
  paragraph, a sentence that answers an objection the reader never raised, and
  moral framing ("the honest outcome").
- Keep a caveat that changes how a reader reads the same result from their own
  data: `population_genomics`' `--window-pi` over a variant-sites-only VCF
  (`[^pixy]`), `dog10k_selection`'s percentile cutoff and `[^drift]`, and
  `ld_human`'s deCODE map as counted from families, independent of LD.
- **Each heading names a step toward the page's goal**, phrased as what the
  reader does (`Scale up to the whole panel with one Zarr store`), so the
  headings read in order as the route to the result. A heading naming a locus
  or a feature in isolation reads as a detour. A section with no figure or
  payoff of its own folds into the step that uses it.
- Open each step with one full sentence of orientation that states its goal
  without arguing for it, then give the mechanics.
- **The opening reads to someone who has never used JBrowse**: two or three
  sentences on what the page looks at and why, in the reader's terms, before any
  JBrowse noun, display class name or grammar-of-graphics term. A page has one
  question and one main locus; a list of stages is optional.
- Cut content rather than compress it. Explain each route a reader can run on
  their own data in full on one page.
- Say each thing once: prose adds what the caption or fence lacks, and a flag's
  explanation goes in the comment in its fence. A sentence naming another
  tutorial needs a step that uses it, or the link goes under See also.

### Typography

- A gene symbol is `_italic_` in prose and bare in captions, headings, titles
  and link labels; a protein product is roman. `mappability_qc` is the page to
  copy.
- A menu path is bold in prose and bare in a caption (`check-menu-paths`,
  `check-menu-labels`, `check-menu-ellipsis`).

### Commands

- **Print the commands a step needs, even where another tutorial has them**, so
  a reader can follow one page to its end. Link the other tutorial for what it
  adds, and leave out a repeat that helps nobody follow this page.
- **The command that produces the page's subject file goes in the prose**, in a
  form a reader runs on their own data: placeholder filenames, one command per
  fence, one line above it saying what it produces. Anything naming an
  accession, sample list or locus belongs in `scripts/build_*.sh` under
  `## Reproduce it end to end`, which curls the script and runs the copy (the
  reader has not cloned the repo).
- **Above the `curl … | bash` fence, a bulleted list** of three or four steps
  says what the script does and why, in the reader's terms, with no commands.
- Put `<!-- from: scripts/build_<topic>.sh -->` over a fence showing a real
  command the script runs, never over the `curl … | bash` fence
  (`check-script-commands`).
- Explain flags in comments inside the fence, including why each is there
  (`seed=42`: FLARE samples randomly, so runs differ unless the seed is pinned).
- Where a command's speed depends on GNU or BSD tools, say so.
- A display setting the figure depends on goes in the page's track config, not
  only in the script's config patch.

### Page structure

- `## Prerequisites` comes under the opening and its figure, its install fence from a
  `<!-- BEGIN GENERATED TUTORIAL_INSTALL tool,tool -->` marker pair
  (`website/scripts/api-docs/tutorialInstall.json`); `check-prereq-tools`
  holds each tool to a fence that runs it.
- **The data section** is `## Download the data` (a `bash` fence of `wget -c`
  lines, one size comment per file) or `## The data`
  (`check-data-sources`). A page that hosts its results also names the step
  that takes the reader's own files. State the cost past about 1 GB or ten
  minutes, and mark a file the script streams "streamed and never downloaded".
- The data table lists only what the page's commands or script download, in two
  columns: **What it is** and **File** (a link whose text is the file name). A
  source read by URL goes in a `<details>` summarised "Read by URL (no download
  needed)".
- Our buckets serve no directory listing, so write a rehosted copy as file URLs.
- Read how the script gets each file before writing that the data is fetched: a
  Reproduce section does not mean the script fetches it.
- A `sidebar_label` leads with the word its kin lead with:
  `Synteny (MCScan anchors)`.
- **`search_tags`** lists the words a reader types in the docs sidebar's search
  box for a page whose label lacks them (`search_tags: vcf snp`). They match
  ahead of every generated reference page.
- **A See also entry is a bare link** (`check-page-endings`).
- **Seven pages have an R twin in ggjbrowse that holds its own text**: those a
  `jbrowse_tutorial:` line in its `tutorials/*.Rmd` names. After a corrected
  number, command, citation or URL lands here, carry it over by "Syncing the
  tutorials" in its `CONTRIBUTING.md`. The downstream canary warns until someone
  does.
- Describe setup by its steps, and cut a convenience pitch such as "nothing to
  install".
- **Link a genomes.jbrowse.org page where the page loads data from it**, saying
  what it loads. A page building its assembly from FASTA links none until it
  loads the hub; a staging.genomes.jbrowse.org link stands until v5 ships, and
  the page says so.
  - **A tutorial on a hosted genome tags its `addassembly` fence `genome=`**
    (` ```json addassembly genome=hg38 `), and the widget leads with a Hosted
    tab: Desktop's start screen, the genomes.jbrowse.org page and
    `jbrowse add-assembly --genome`. The fence's JSON stays as the fuller
    example. Tag only an assembly the hub names the same and whose tracks
    resolve through the hub's own aliases; a custom name or a custom alias
    table (the two-genome ring in
    `user_guides/circular_view.md`) stays untagged. A new genome needs
    `pnpm gen:hosted-configs` before `check-config-blocks` passes.
  - Take the assembly and gene track verbatim from the hub:
    `scripts/hosted_assembly.py` for a build script, its absolutized output
    for a page's fence (`ld_human.md`).
  - A GenArk hub's `refNameColumnHeaderName: "ucsc"` makes UCSC names
    canonical, so a spec's `regions` says `chr12`, not the NCBI
    name.

### Before adding a locus

Read [HOSTING.md](HOSTING.md#demo-data),
`ideas/ready/tutorial-ideas-audit.md` and
`ideas/waiting-on-someone-else/figures-blocked-on-data.md`, which also lists the
removed pages that should not come back as written.
