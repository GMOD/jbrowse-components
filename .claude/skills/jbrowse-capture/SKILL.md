---
name: jbrowse-capture
description:
  Use when you need to see a JBrowse view rather than just build one —
  screenshot a genome browser, render a figure, check that a config you wrote
  actually shows data, drive JBrowse with Puppeteer, or automate clicking
  through the app. Covers the two capture tools and, above all, how to know the
  browser has finished rendering, which is the part that silently produces
  pictures of empty browsers.
---

# Capturing a JBrowse view

A config that validates can still show nothing: an unindexed file, a refName
mismatch (`chr1` vs `1`), a region with no data. None of those has an exit code.
Looking at the result is the only check that catches them, so take the picture
and then **read it**.

## Pick the tool

|        | `@jbrowse/capture`                              | `@jbrowse/img`                |
| ------ | ----------------------------------------------- | ----------------------------- |
| how    | Puppeteer against a real instance               | server-side React, no browser |
| output | PNG, JPEG or WebP                               | SVG, PNG or PDF               |
| cost   | launches Chromium                               | fast                          |
| shows  | the whole app: chrome, menus, dialogs, ideogram | the tracks                    |
| covers | canvas / WebGPU rendering, as a user sees it    | the SVG-export path           |

Default to `@jbrowse/capture`: it draws every view type and display as a user
sees it, can open a menu or dialog, and reads state back out of the running
session. Use `@jbrowse/img` for a quick figure of plain tracks, or when the
figure has to be SVG or PDF.

`@jbrowse/capture` costs a Chromium launch and a page lifecycle it has to wait
out (see below); a missed gate reruns the whole capture. `@jbrowse/img` renders
in one Node process and awaits its own promises: a real fetch error throws, and
a resolved render means the data landed.

```bash
npx @jbrowse/capture@next --genome hg38 --track hg38-ncbiRefSeqCurated --loc BRCA1 -o out.png
npx @jbrowse/img@next --genome hg38 --track hg38-ncbiRefSeqCurated --loc BRCA1 --out out.png
```

Both take `--genome` (a hosted assembly), `--config <url>`, `--loc` (locstring,
or a gene name where the config has a text index), repeatable `--track` with
settings after it (`--track ncbiRefSeqCurated height:200`), and `--view`
settings (`--view axis.grid=false`): one grammar, `@jbrowse/launch-args`. Both
take a session spec as `--spec <file.json>`, and `--session <file.json>` opens a
session saved with File → Export session. `npx @jbrowse/capture@next --help` for
the rest.

## Where the app comes from

`@jbrowse/img` needs none — it renders server-side, and a config using
`localPath` locations makes a figure out of files on disk with nothing served.

`@jbrowse/capture` drives the **public** build of its own release,
`jbrowse.org/code/jb2/v<version>/`, so a config and its data must be URLs that
page may fetch; a path on disk is not one. For local data, serve the app and the
data from one directory and point capture at it:

```bash
jbrowse create jbrowse2
jbrowse add-track sample.bam --load copy --out jbrowse2   # trackId = "sample"
npx serve -S jbrowse2                                     # http://localhost:3000
npx @jbrowse/capture@next --instance http://localhost:3000 \
  --config http://localhost:3000/config.json --assembly hg38 \
  --loc chr17:43,044,000-43,126,000 --track sample -o out.png
```

To try a session spec that uses settings newer than the installed release, point
`--instance` at `https://jbrowse.org/code/jb2/main/`.
`jbrowse.org/code/jb2/latest/` is v4, which capture refuses.

Same origin for app and data, so CORS is not a question. The server must honor
`Range`: `npx serve` answers `206`, `python3 -m http.server` ignores the header
and returns the whole file with `200`.

## Knowing when it has drawn

`[data-app-phase="ready"]` is the whole readiness contract. The session renders
it on a hidden marker: `ready` when no view is resolving an assembly and no
display is fetching. It is positive, so it cannot be true before the app exists.
Per-element phases (`data-display-phase`, "no loading overlay") are negative and
pass on a page whose app has not started, and `networkidle` fires before the
session is built.

Three things the marker does not say, each of which `@jbrowse/capture` handles
and your own Puppeteer script has to:

- **What is open.** `ready` reads before a launch adds its views, so a 404ing
  config URL, a trackId the config does not define and a wrong assembly name all
  reach `ready` over an empty browser. Wait first on the census attributes on
  the same element, which name what is open:

```js
await page.waitForFunction(
  (assembly, trackIds) => {
    const census = document.querySelector('[data-app-tracks]')
    if (!census) return false
    const open = JSON.parse(census.dataset.appTracks)
    const assemblies = JSON.parse(census.dataset.appAssemblies)
    return (
      Number(census.dataset.appViews) > 0 &&
      assemblies.includes(assembly) &&
      trackIds.every(id => open.includes(id))
    )
  },
  { timeout: 60000, polling: 250 },
  'hg38',
  ['hg38-ncbiRefSeqCurated'],
)
```

- **Whether it will stay ready.** After a click the app is already `ready` until
  the click's work registers, and a display drops to ready between one fetch and
  the debounced next. Hold `ready` for a second with none of these on the page:

| Must be absent during the hold    | Means                                             |
| --------------------------------- | ------------------------------------------------- |
| `[data-app-phase="loading"]`      | a view resolving its assembly, a display fetching |
| `[data-display-phase="loading"]`  | a display in its own fetch                        |
| `[data-busy="true"]`              | a view body, panel or dialog still loading        |
| `[data-display-animating="true"]` | a display between a morph's two pictures          |

- **Whether each display drew.** An error or a cancel is finished, so it reads
  `ready`. After the hold, `[data-display-drawn="false"]` and
  `[data-display-phase="error"]`, `"renderError"` or `"canceled"` name a display
  not showing its data: a failed capture, not a wait.

A JBrowse older than v5 publishes no `[data-app-phase]`, and nothing positive
exists to wait on there.

## Use the library instead

`@jbrowse/capture` is all of the above, done:

```js
import {
  captureJBrowse,
  openJBrowse,
  waitForAppSettled,
  waitForJBrowseReady,
} from '@jbrowse/capture'

// launch, wait, shoot, close
// notices: warning toasts, a track's own (a file from another genome build) and
// WebGL context losses, not failures
const { unsettled, tooLarge, notices } = await captureJBrowse({
  genome: 'hg38',
  loc: 'BRCA1',
  tracks: ['hg38-ncbiRefSeqCurated'],
  out: 'brca1.png',
})

// or keep the page and drive it: it publishes window.jb, the helper library
// Desktop's MCP run_javascript uses, so the agents_live_model recipes apply
const { browser, page } = await openJBrowse({ genome: 'mm39', loc: 'Sox2' })
const report = await page.evaluate(() =>
  jb.session.views[0]
    .getTrack('mm39-ncbiRefSeqGff')
    .applyDisplaySettings({ height: 250 }),
)
await waitForAppSettled(page)
await page.screenshot({ path: 'taller.png' })
await browser.close()
```

Iterating this way costs a page evaluate per change; rerunning the CLI costs a
browser launch and a full app load each time.

`waitForJBrowseReady(page)` is the wait alone, for a page you navigated
yourself. For a page of your own that embeds a JBrowse component, open it in
`launchBrowser()` and wait with the same call.

**A stage that times out throws** rather than handing back a half-drawn frame,
naming which gate it was. Pass `allowUnsettled` / `--allowUnsettled` if you
actually want the frame as it stands.

**Read the return fields before trusting the image.** On the command line
`--json` prints them. `session` is `jb.sessionSummary()`: the visible region a
gene name landed on, and each track's display, height and any phase, error or
notice. `unsettled` says what did not settle, and is empty unless you passed
`allowUnsettled`; `pending` lists the displays not showing their data at capture
time, each with its phase; `tooLarge` lists the displays showing "too much data"
in place of their features, which is no failure but is not the picture either.

## Practical

The "Practical notes" of <https://jbrowse.org/jb2/docs/agents_authoring.md>
cover software rendering, containers, `--dpr` and `--timeout`. Beyond those:

- A track that shows "Region too large to render" or "Requested too much data"
  is over its byte gate, common for ClinVar or reads over a whole gene. Add
  `force:true` after its `--track`, or set `"forceLoad": true` on its display in
  the config.
- In your own Puppeteer script, pass `captureBeyondViewport: false` to every
  `page.screenshot` and `el.screenshot`. Puppeteer's default for a clipped or
  element shot shrinks the page to 1x1 for a moment. JBrowse 5.0.0-rc.2, and any
  build inside a cross-origin iframe, unmounts the view over it, and the frame
  comes back empty with every readiness gate green. Identical file sizes across
  loci are the tell, so view every capture (a `montage` contact sheet) before
  trusting any of them.
- Downscale before reading a large PNG:
  `convert out.png -resize 1400x /tmp/shot.png`.

## Reference

- <https://jbrowse.org/jb2/docs/agents_authoring.md>
- <https://jbrowse.org/jb2/docs/jbrowse-img.md>
- Related skills: `jbrowse-authoring` (write the config), `jbrowse-hosted-data`
  (data to point it at)
