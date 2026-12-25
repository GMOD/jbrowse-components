---
title: Making a figure with an agent
sidebar_label: Making a figure
description:
  An agent with a shell fetches and indexes the data, writes a JBrowse config,
  validates it and renders it to an image, and knows when the render has
  finished drawing
---

Ask an agent with a shell, such as Claude Code, for a picture and it writes the
view as a [config or session JSON file](/docs/automating), checks the file, and
renders it to an image. Keep the file to redraw the figure or change it.

For tracks that are already on a [hosted genome](/docs/agents_hosted_data), one
command is the whole job:

```bash
npx @jbrowse/capture@next --genome hg38 --track hg38-ncbiRefSeqCurated --loc BRCA1 -o brca1.png
```

## The loop

1. **Start from a hosted genome.** [](/docs/agents_hosted_data) has every UCSC
   and GenArk assembly as a ready config with its sequence, refName aliases and
   gene index, so you do not download hg38 to show one gene.
2. **Make the data loadable.** `bgzip` and `tabix` a VCF, BED or GFF;
   `samtools index` a BAM or CRAM. [](/docs/config_guides/file_types) maps each
   format to its adapter and track type.
3. **Write the document.** A track can be just `trackId`, `uri` and
   `assemblyNames`; JBrowse infers the type and adapter from the extension, and
   resolves a relative `uri` against the config's own location.
4. **Validate.** `jbrowse validate config.json` (from
   [@jbrowse/cli](/docs/cli#jbrowse-validate)) exits 1 on errors.
5. **Look at it.** `jbrowse-desktop config.json` opens it, and
   [the renderers below](#rendering-it) draw it to an image. A config that loads
   is not yet a track that drew.

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [
    {
      "name": "hg38",
      "sequence": {
        "type": "ReferenceSequenceTrack",
        "trackId": "hg38-ref",
        "adapter": { "type": "BgzipFastaAdapter", "uri": "hg38.fa.gz" }
      }
    }
  ],
  "tracks": [
    { "trackId": "sample", "uri": "sample.bam", "assemblyNames": ["hg38"] }
  ],
  "defaultSession": {
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hg38",
        "loc": "chr1:1-100000",
        "tracks": ["sample"]
      }
    ]
  }
}
```

## Why validate

JBrowse ignores a config key it does not declare, so a misspelled slot or a
`renderers` block from an old config loads without complaint and does nothing.

- Errors are those keys, a `trackId` or assembly that names nothing, and
  duplicate ids.
- Warnings are what JBrowse reports on load anyway, such as a type registered by
  a plugin the validator cannot see.

## Rendering it

An agent that can see what it built recovers from mistakes a validator cannot
catch: an empty track, a refName mismatch, a region with no data. Inside JBrowse
Desktop the MCP `screenshot` tool already waits and reports for you. From a
script there are two tools:

|        | [`@jbrowse/capture`](/docs/jbrowse-capture)              | [`@jbrowse/img`](/docs/jbrowse-img) |
| ------ | -------------------------------------------------------- | ----------------------------------- |
| how    | Puppeteer against a real instance, v5 or later           | server-side React, no browser       |
| output | PNG, JPEG or WebP                                        | SVG, PNG or PDF                     |
| speed  | slower, launches a browser                               | fast, no Chromium download          |
| shows  | the whole app: chrome, menus, dialogs, overview ideogram | the tracks                          |
| covers | canvas and WebGPU rendering, exactly as a user sees it   | the SVG-export rendering path       |

- Use `@jbrowse/capture` by default. It draws every view and display as a user
  sees it, and the tutorial figures on this site were shot the same way: a
  session spec, rendered in the real app by Puppeteer.
- Use `@jbrowse/img` for a quick figure of plain tracks, or for SVG or PDF
  output. It renders in one Node process and downloads no Chromium.

```bash
## the real app
npx @jbrowse/capture@next --genome hg38 --track hg38-ncbiRefSeqCurated --loc BRCA1 -o brca1.png

## a static render, which also takes files on disk
npx @jbrowse/img@next --genome hg38 --track hg38-ncbiRefSeqCurated --loc BRCA1 --out brca1.png

## a gene track over a multi-way synteny track, from a config of your own
npx @jbrowse/capture@next --config https://jbrowse.org/demos/primate_orthologs/config.json \
  --assembly hg38 --loc chr17:7,400,000-7,700,000 --track hg38-ncbiRefSeq \
  --track primate_orthologs height:620 ribbons.encoding.color=strand --fullPage -o tp53.png

## a whole session spec
npx @jbrowse/capture@next --genome hg38 --spec spec.json -o out.png
```

- `--genome` names a [hosted assembly](/docs/agents_hosted_data), `--config` any
  config URL, and `--loc` takes a gene name on a config with a text index.
- `--json` prints the result as one object: the image, what did not settle, the
  warnings on screen, and where a gene name landed. The
  [package docs](/docs/jbrowse-capture#for-an-ai-agent) show it, and the library
  loop that changes a view and looks again without a new browser each time.
- `--instance https://jbrowse.org/code/jb2/main/` points capture at the newest
  build, for a spec that uses settings newer than the release `npx` installed.
  `jbrowse.org/code/jb2/latest/` is v4, which capture refuses.

### Your own files on disk {#files-on-disk}

`@jbrowse/img` reads them directly, each typed by its name and with its index
beside it:

```bash
npx @jbrowse/img@next ref.fa sample.bam --loc chr1:1-5000 --out sample.svg
```

`@jbrowse/capture` drives the public JBrowse Web build in a browser, so it needs
URLs. Put the app and the files in one folder and serve it:

```bash
npx @jbrowse/cli@next create jbrowse2
npx @jbrowse/cli@next add-assembly ref.fa --name mygenome --load copy --out jbrowse2
npx @jbrowse/cli@next add-track sample.bam --load copy --out jbrowse2   # trackId "sample"
npx serve -S jbrowse2   # stays running, on http://localhost:3000
```

Then, in a second shell:

```bash
npx @jbrowse/capture@next --instance http://localhost:3000 \
  --config http://localhost:3000/config.json --assembly mygenome \
  --loc chr1:1-5000 --track sample -o sample.png
```

The server has to honor `Range` requests. `npx serve` does, and
`python3 -m http.server` does not.

## Knowing when the render is done {#knowing-when-it-is-done}

A screenshot taken before JBrowse has fetched and drawn its tracks looks like an
empty browser, and nothing downstream flags it. `@jbrowse/capture` waits on its
own. A Puppeteer script of your own waits on the element the app renders for
this:

- `[data-app-phase="ready"]` means no view is resolving an assembly and no
  display is fetching. The app renders the element, so it cannot be true before
  the app exists, as a missing loading indicator can.
- `ready` does not say that what you asked for opened: it reads `ready` before a
  launch adds its views, and over a display whose fetch failed.
- So wait first for your assembly and trackIds on the same element, in
  `data-app-views` (a count), `data-app-assemblies` and `data-app-tracks` (JSON
  arrays). A config URL that 404s, a `trackId` the config does not define and an
  assembly name that does not match then fail at that wait.
- After a click the app is already `ready` and stays that way until the click's
  work registers, so a wait for `ready` returns at once on the pre-click frame.
  `waitForAppSettled(page)` from `@jbrowse/capture` requires `ready` to hold for
  a beat.

For one display rather than the whole app:

- `data-testid` names the display type (`pileup-display`, `wiggle-display`) and
  never changes; `data-display-id` names the individual display.
- Readiness is a separate attribute: `[data-display-phase="ready"]` once its
  fetch is done, `[data-display-drawn="true"]` once it has painted.
- `displaySettled` and `displayPainted` in `@jbrowse/capture` build the combined
  selectors.
- A dotplot, and each band of a synteny view, publishes both attributes on the
  one canvas its tracks share.
- `pending` in the capture result names anything that had not painted.

[How `@jbrowse/capture` waits](/docs/jbrowse-capture#knowing-when-jbrowse-has-finished-rendering)
has the whole gate, including the checks after the wait.

## Practical notes

- **The browser renders in software** unless you give it a GPU. A view that is
  slow or fails on volume under headless Chromium may be fine in a real one, so
  do not conclude anything about JBrowse's limits from a headless run.
- **In a container**, pass nothing; `@jbrowse/capture` already launches Chromium
  with `--no-sandbox`.
- **A retina image** is `--dpr 2`, the default. Drop it to 1 for a screenshot
  you only intend to read.
- **A slow remote file** outlives the default budget. Raise `--timeout`.
- **Read the image you produced.** An empty track is obvious in a picture and
  invisible in an exit code.

## What the agent should read

- [llms.txt](https://jbrowse.org/jb2/llms.txt) indexes every docs page as
  Markdown.
- `https://jbrowse.org/jb2/docs/config/<type>.md`, the type name lowercased,
  lists one type's slots. [](/docs/config) indexes them.
- [config_all.md](https://jbrowse.org/jb2/docs/config_all.md) has every setting
  of every type and view on one line each, for a text search.
- [](/docs/config_guides/grammar) tables which displays take `encoding`,
  `facet`, `rows` and `filter`.
- [](/docs/config_guides/file_types) picks an adapter from a file.
- The [JBrowse skills](/docs/agents#skills) brief a coding agent on this loop.
