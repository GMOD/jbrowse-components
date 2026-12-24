---
title: Making a figure with an agent
sidebar_label: Making a figure
description:
  An agent with a shell fetches and indexes the data, writes a JBrowse config,
  validates it and renders it to an image, and knows when the render has
  finished drawing
---

Ask an agent with a shell, such as Claude Code, for a picture and it builds the
JBrowse view as a file. The [config and session JSON](/docs/automating) is the
whole interface: the agent writes it, checks it, and renders it to an image. The
config is a file you can keep, share or regenerate the figure from.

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

JBrowse ignores a config key it does not declare. A misspelled slot, or a
`renderers` block from an old config, loads without complaint and does nothing.
The validator reports those as errors, along with dangling `trackId` and
assembly references and duplicate ids. Its warnings cover what JBrowse reports
on load anyway, such as a type registered by a plugin it cannot see.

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

## a static render
npx @jbrowse/img@next --genome hg38 --track hg38-ncbiRefSeqCurated --loc BRCA1 --out brca1.png

## your own config, or a whole session spec
npx @jbrowse/capture@next --config https://example.org/config.json --assembly mygenome \
  --loc "chr3:25,325,000-25,361,000" --track my_track -o out.png
npx @jbrowse/capture@next --genome hg38 --spec spec.json -o out.png
```

- `--genome` names a [hosted assembly](/docs/agents_hosted_data), `--config` any
  config URL, and `--loc` takes a gene name on a config with a text index.
- `@jbrowse/capture` drives the public JBrowse Web build, so a config and its
  data have to be URLs that page may fetch.
- `--instance http://localhost:3000` points it at a build of your own, served by
  anything that honors `Range` requests (`npx serve` does,
  `python3 -m http.server` does not).
- `--instance https://jbrowse.org/code/jb2/main/` points it at the newest build,
  for a spec that uses settings newer than the release `npx` installed.
  `jbrowse.org/code/jb2/latest/` is v4, which capture refuses.
- `--json` prints the result as one object: the image, what did not settle, the
  warning toasts on screen, and the session as `jb.sessionSummary()` describes
  it, including where a gene name landed. The
  [package docs](/docs/jbrowse-capture#for-an-ai-agent) show the object, and the
  library loop for changing the view and looking again without a new browser
  each time.

## Knowing when the render is done {#knowing-when-it-is-done}

JBrowse loads a config, builds a session, resolves an assembly, fetches each
track, and then draws to a canvas. A screenshot taken before the last step is a
plausible picture of an empty browser, so nothing downstream flags it.
`@jbrowse/capture` waits correctly on its own; a Puppeteer script of your own
waits on the same element the app renders for this:

- `[data-app-phase="ready"]` means no view is resolving an assembly and no
  display is fetching. The app renders the element, so it cannot be true before
  the app exists, as a missing loading indicator can.
- `ready` does not say that what you asked for opened: it reads `ready` before a
  launch adds its views, and over a display whose fetch failed. The same element
  publishes what is open, `data-app-views` (a count), `data-app-assemblies` and
  `data-app-tracks` (JSON arrays), so wait for your assembly and trackIds there
  first. A config URL that 404s, a `trackId` the config does not define and an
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
- A dotplot and a synteny level publish no phase, so they report through
  `data-display-drawn` alone, and `pending` in the capture result names anything
  that had still not painted.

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
