---
name: jbrowse-mcp
description: >-
  Use when driving a running JBrowse, either JBrowse Desktop through its MCP
  server (the "jbrowse" MCP with run_javascript, docs, open and screenshot) or a
  JBrowse Web tab through window.jb from Claude in Chrome, Chrome DevTools MCP,
  Playwright MCP or Puppeteer, as in "in my open JBrowse tab, add this bigWig
  and make it red". Points at the discipline the app itself serves.
---

# Driving a running JBrowse

One interface: your code runs against the live session with `jb` as the standard
library. Desktop runs it through the `run_javascript` MCP tool, beside `open`,
`screenshot` and `docs` for the three things code inside the app cannot do; a
JBrowse Web page publishes the same `jb` as `window.jb` (see JBrowse Web below).
The rest applies to both.

**The working discipline is served by the app, not written here.** It ships with
the server, so it cannot drift from the version you are driving, and reaches the
agent three ways:

- the `initialize` response's `instructions`, which Claude Code shows you and
  Claude Desktop does not (anthropics/claude-ai-mcp#93)
- the same text after the value in a session's first `run_javascript` result,
  for the clients that drop it
- `docs topic:"live-model"` — read it before your first `run_javascript` call.
  It answers with the contract and a table of contents of its deep dives, which
  you then ask for by `section` (or `section:"all"` for the whole guide). On a
  generated type page `section` also takes a member name, which answers with
  that one line instead of the getter list holding it. `docs topic:"recipes"`
  has a verified snippet for most asks, `docs topic:"hosted-data"` the config
  URL for any UCSC or GenArk assembly when nothing is open, and
  `docs topic:"session-spec"` the launch keys for a nontrivial
  `jb.loadSessionSpec`.

The short version, because it is what gets skipped: orient with
`jb.sessionSummary()` and never assume state carried over — the user can click
around between your calls. Introspect rather than guess
(`jb.session.trackCatalog.filter(t => …).map(t => t.trackId)` for trackIds,
`jb.describeSlots(...)` for settings keys, `jb.mst.getMembers(node)` for what a
live node can answer). Build with `jb.loadSessionSpec`, then change what is open
with model actions (`jb.session.setName`, `jb.session.closeView(view.id)`,
`view.launchTrack(trackId, { settings })`, `view.hideTrack`); `jb.addView` adds
one view and `jb.addTrack({ location })` adds a file. Read `notReady` in the
settle result after every change — a wrong trackId, an empty region or a dropped
settings key all render as a plausible browser with something quietly missing.
`screenshot` when the change is visual or the settle reports `notReady`, and
actually read the image; for show/hide/reorder/navigate/fit the settle plus
`jb.sessionSummary()` verifies it far cheaper. The settle's `fit` names what a
viewport screenshot misses (views past the window, rows scrolled inside a track,
features left out), each with a `do` to paste. Fit first (`jb.fitToWindow()`),
then summarize (`heightMode: 'fit'`, collapse a track); a `fullPage` screenshot
is the last resort, since it cannot see rows scrolled inside a track. Verify
data claims with `jb.getFeatures`, never from the picture.

## JBrowse Web

JBrowse Web 5.0 and later publish the same `jb` as `window.jb`, beside
`window.JBrowseSession`, with nothing installed; the page's
`<meta name="ai-instructions">` says so. The discipline above applies unchanged;
only the way in differs:

- **The user's open tab**: run JavaScript in the page through Claude in Chrome,
  [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
  or [Playwright MCP](https://github.com/microsoft/playwright-mcp).
- **A page you launch yourself**: `openJBrowse` from `@jbrowse/capture`, then
  `page.evaluate` against `jb` (the `jbrowse-capture` skill).

There is no `docs` tool, so:

- After navigating, poll for `window.jb` for a few seconds (the app assigns it
  after its first render), then read `jb.help`. If it never appears, the page is
  an older release: say so, and offer to open the same data in a v5 page
  (`openJBrowse`) rather than scripting `window.JBrowseSession` blind.
- Read the live-model guide as Markdown,
  `https://jbrowse.org/jb2/docs/agents_live_model.md`, and its **In a browser**
  section for what differs from Desktop: a track takes a URL, never a local
  path; the data host must allow CORS; `jb.loadSessionSpec` replaces the stored
  session; and Claude in Chrome returns the last expression, clips deep results
  and screenshots with no wait, so `await jb.waitReady()` first.
- Snippets are at `https://jbrowse.org/jb2/docs/agents_recipes.md`, and the plot
  vocabulary at `https://jbrowse.org/jb2/docs/config_guides/mark_display.md`.
