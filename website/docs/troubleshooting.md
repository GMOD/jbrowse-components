---
title: Troubleshooting
description:
  What to do when a track is empty, blank, slow or shows an error, a saved
  session opens without its tracks, or an AI agent cannot reach JBrowse
search_tags: error 404 slow performance blank
---

Find what you see on screen below. For a question about how something works, see
the [](/docs/faq).

## My track loads but shows no features

Look for an orange warning triangle on the track's label, and click it:

- **"Reference names do not match the assembly"**: the file and the genome name
  their chromosomes differently, such as `chr1` and `1`, or `chr1` and
  `NC_000001.11`.
  [Reference name aliasing](/docs/config_guides/assemblies#configuring-reference-name-aliasing)
  maps one set of names to the other.
- **"Reference sequence lengths do not match the assembly"**: the file was made
  against another build of the genome, such as hg19 data on hg38, so features
  draw in the wrong place or nowhere. Open it on the build it was made with.

With no triangle, check that:

- the region in view has data at all
- the chromosome in view has the same name in the file, which **About track →
  Show ref names** in the track menu lists. The triangle appears only when no
  name matches.

## My track says "Zoom in to see features"

The region would download too many bytes or draw too many features. Zoom in, or
click **Force load** to load it anyway.
[The region limits](/docs/config_guides/tracks#the-zoom-in-to-see-more-features-limits)
covers raising either limit for good.

## My track shows an error about its file

| The error says                                 | What to fix                                                                                                                                                                              |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "could not be reached"                         | The server is down, or it is on another domain and sends no [CORS headers](/docs/config_guides/serving_data#cors-errors-on-remote-files)                                                 |
| "was not found (HTTP 404)"                     | The address has a typo or the file moved. An index goes beside its data file                                                                                                             |
| "sent the whole file instead of the requested" | The server must [support Range requests](/docs/config_guides/serving_data#what-the-server-has-to-support)                                                                                |
| "The index is not a BAI file", or TBI, CSI     | The track points at the wrong index, or at one for another format                                                                                                                        |
| anything about BGZF, or a corrupt file         | The server may be [decompressing the file on the way out](/docs/config_guides/serving_data#indexed-binary-files-do-not-work-on-my-server). If not, compress and index the file once more |

## My tracks are blank or render incorrectly

If menus and track names look fine but features are missing, smeared or the
wrong color, the graphics driver is the likely cause. Add
[`&renderer=webgl`](/docs/urlparams#renderer) to the page's address (`?` in
place of `&` when the address has no `?` yet). If that draws the same, try
`&renderer=canvas2d`, which draws without the graphics card. On JBrowse Desktop,
use the
[`--renderer` flag](/docs/user_guides/desktop#rendering-and-other-flags).

Please [open an issue](https://github.com/GMOD/jbrowse-components/issues) saying
which one worked, with your browser, operating system, graphics card, and
anything the developer console printed.

## My track says "WebGL context lost"

The browser limits how many graphics contexts are live at once, so with many
views open it can take one back from a track.

- Close views you are not using, then click **Retry**.
- **Use Canvas2D** draws without the graphics card for the rest of the session.

## Why is my track slow

- **The file has no index.** JBrowse reads a plain `.gff3`, `.gtf`, `.vcf`,
  `.bed` or `.paf` whole each time the track loads. Compress and index it
  ([how](/docs/quickstart_web#adding-tracks)), or run `jbrowse make-pif` on a
  PAF ([large alignments](/docs/cookbook#synteny-large-alignments)).
- **Deep reads over a wide region** take the longest to fetch and decode, and
  CRAM takes more CPU time than BAM.
- **The server is far away, or ignores `Range`.** Reads are many small requests,
  so latency counts for more than bandwidth, and a server that ignores `Range`
  sends the whole file every time ([](/docs/config_guides/serving_data)).

## My setting has no effect

JBrowse ignores a config key it does not recognize, so a misspelled setting
loads and does nothing. `jbrowse validate config.json` names each one
([checking a config](/docs/config_guides/intro#checking-a-config-with-jbrowse-validate)).

## My saved session fails to load

A saved session looks its tracks up by `trackId`, so it opens without any track
whose `trackId` has since been changed or deleted, and says which. To rename a
track safely, list its old id in `aliases`
([keeping trackIds stable](/docs/config_guides/deploying#keep-trackids-stable-for-reproducible-links)).

## My AI agent cannot reach JBrowse, or its picture is empty

- **JBrowse Desktop:** a tool call that cannot reach the app answers with the
  reason, so ask the agent what the call said. The app has to be running and
  5.0.0 or later, and the **MCP** tab of **Help → Connect an AI agent...** shows
  a warning when the app is not serving
  ([setup](/docs/agents#an-mcp-client-with-jbrowse-desktop)).
- **JBrowse Web:** the agent drives the page through `window.jb`, which exists
  on JBrowse Web 5.0.0 or later and not on a page that embeds JBrowse
  ([setup](/docs/agents#a-browser-agent-with-jbrowse-web)).
- **An empty track in the picture:** ask the agent for its settle report, which
  names each track that did not draw and why
  ([what to watch for](/docs/agents#what-to-watch-for)).

## Where can I get help or report a bug

Post questions on the
[GitHub discussions board](https://github.com/GMOD/jbrowse-components/discussions)
or [contact us](/contact). Report bugs on
[GitHub issues](https://github.com/GMOD/jbrowse-components/issues).

## See also

- [](/docs/config_guides/serving_data)
- [](/docs/faq)
