---
title: Using JBrowse with AI agents
sidebar_label: Connecting an agent
description:
  Ask a coding agent for a JBrowse figure, or connect an MCP client to JBrowse
  Desktop or a browser agent to JBrowse Web
---

An AI agent works with JBrowse in two ways:

- **Making a figure from a prompt.** Ask a coding agent such as Claude Code for
  a picture, as in "screenshot the gene track and a multi-way synteny display
  around this gene". It writes a `config.json` or session spec, validates it,
  and renders it with `@jbrowse/capture` or `@jbrowse/img`. The tutorial figures
  on this site were made this way, and [](/docs/agents_authoring) covers the
  loop.
- **Driving the open app.** JBrowse Desktop runs an MCP server, and JBrowse Web
  publishes a helper library on `window`, so an agent can open genomes, add
  tracks, read the data and screenshot the result in the app you already have
  open. The sections below set that up.

<Figure src="/img/agent_routes.png" caption="The top row makes a figure: a coding agent writes a session spec and @jbrowse/capture renders it to an image. The two rows below drive the JBrowse you have open."/>

Install the [JBrowse skills](#skills) in a coding agent: they brief it on
configs, hosted data, rendering, and driving a running JBrowse.

To start from a figure in these docs, open its **Open or rebuild this view**
button and copy the **Agent** tab's prompt: it names the view's config, tracks
and session spec, and leaves the first line for your goal.

## What it looks like

The video below shows a real Claude Code session driving JBrowse Desktop over
the four MCP tools and nothing else — no shell, no files. The terminal is in
frame, so what was asked and what the agent ran are both on screen. The bigWigs
stream from GEO by range request, and the ratio is computed against the live
session the way deepTools `bigwigCompare` would: depth-normalized, finely
binned, smoothed over a window several bins wide.

<Video src="/media/mcp/agent_geo_ratio_take2.mp4" caption="An agent opening hg38 at CDKN1A, adding four GEO ATAC-seq bigWigs, deriving a log2 ratio track and checking it against control loci." />

Two more with a shell beside the app; only the questions were written in
advance.

<Video src="/media/mcp/agent_ecoli_take2.mp4" caption="An agent aligning E. coli K-12 against O157:H7 Sakai with minimap2, opening both genomes with the alignment and a dotplot, and zooming to a Sakai-only island at the Shiga toxin 2 genes." />

<Video src="/media/mcp/agent_derivative_take2.mp4" caption="An agent rebuilding a three-chromosome derivative allele from tumor reads, then grouping the reads on it and on the reference by the allele each one runs through." />

## Claude Desktop or Claude Code, with JBrowse Desktop

The MCP server ships in **JBrowse Desktop 5.0.0 and later**. On an earlier build
the `--mcp` argument below is unhandled, so the client launches the app's window
and waits forever on a server that never responds — the app is on screen and the
agent cannot reach it. **Help → Connect an AI agent...** exists only in a build
that serves the bridge, which is the quickest way to tell.

1. Install JBrowse Desktop, launch it, and leave it running.
2. Point the client at the app binary with `--mcp`. Claude Desktop, under
   Settings, Developer, Edit Config:

   ```json
   {
     "mcpServers": {
       "jbrowse": {
         "command": "/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2",
         "args": ["--mcp"]
       }
     }
   }
   ```

   Claude Code:

   ```bash
   claude mcp add jbrowse -s user -- "/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2" --mcp
   ```

   Any other MCP client takes the same command and argument. On Windows the
   binary is `%LOCALAPPDATA%\Programs\JBrowse 2\jbrowse-desktop.exe` and on
   Linux it is the AppImage you downloaded.

3. Restart the client and ask it to open JBrowse. If it lists your recent
   sessions, the client, the app and the bridge are all connected.

The relay reaches the running app over a local socket that only your user
account can open.

Then ask in plain words:

- open hg38 at BRCA1 with ClinVar
- how many pathogenic variants are on screen
- add this bigWig from GEO
- make the gene track compact
- save a figure of each of these loci

The agent gets four tools:

- `run_javascript` runs code inside the app against the live session
- `screenshot` captures the window
- `open` loads a config, a saved session or a hosted genome
- `docs` reads the reference bundled into the app

## A browser agent, with JBrowse Web

- Open any JBrowse Web instance, for example a
  [hosted genome](/docs/agents_hosted_data), where an agent can run JavaScript
  in the page: the Claude in Chrome side panel, or a coding agent connected to
  the browser through
  [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
  or [Playwright MCP](https://github.com/microsoft/playwright-mcp). Both MCP
  servers also run headless, for an agent with no display.
- JBrowse needs nothing installed. The page publishes `window.jb`, and the
  agent's JavaScript tool runs in the page.
- **Help → Connect an AI agent...** copies a starter prompt for this route, and
  one for the command-line route that points the agent at the skills.
- A browser cannot read local files or run tools, so a file the agent adds has
  to be a URL its host lets a web page fetch.

## A coding agent, with the JBrowse skills {#skills}

The JBrowse repository keeps
[agent skills](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills),
folders with a `SKILL.md` that brief a coding agent before it writes a config,
picks hosted data, renders a view or drives a running JBrowse. The agent loads a
skill when a task matches its description, so after installing them you ask in
plain words.

| Skill                                                                                                          | Use it to                                                                                                          |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [jbrowse-authoring](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-authoring)     | write a config or session spec, plot a file's fields with the grammar of graphics, and check it with the validator |
| [jbrowse-hosted-data](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-hosted-data) | find a hosted assembly and its tracks                                                                              |
| [jbrowse-capture](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-capture)         | render a view to an image and know when it finished drawing                                                        |
| [jbrowse-mcp](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-mcp)                 | drive a running JBrowse: Desktop over its MCP server, or a JBrowse Web page through `window.jb`                    |

An
[eval](https://github.com/GMOD/jbrowse-components/blob/main/scripts/agent-evals/configDocsEval.ts)
tests them: an agent given only the skills writes a track config or a link for
each task, and `jbrowse validate` plus a check of what the task asked for grade
the result.

The skills are mirrored at
[cmdcolin/jbrowse-skills](https://github.com/cmdcolin/jbrowse-skills) for
installing without the JBrowse repository. Copy them into your agent's skills
folder:

- `~/.agents/skills/`: Codex, Gemini CLI, Cursor and other agents that read
  `SKILL.md` folders
- `~/.claude/skills/`: Claude Code

```bash
mkdir -p ~/.agents/skills
curl -sL https://github.com/cmdcolin/jbrowse-skills/archive/refs/heads/main.tar.gz |
  tar -xz --strip-components=2 -C ~/.agents/skills jbrowse-skills-main/skills
```

Rerun it to update. An agent with a shell can do the same; ask it to install the
skills from https://github.com/cmdcolin/jbrowse-skills into its skills folder.

In JBrowse Web or Desktop, the **Command line** tab of **Help → Connect an AI
agent...** copies a prompt that has the agent follow jbrowse-authoring,
jbrowse-hosted-data and jbrowse-capture from GitHub without installing them.

## What to watch for

- **It runs code.** Every call your client asks you to approve is JavaScript
  executed in the app. Read what it is about to do, and do not point it at data
  you do not trust: a hostile track description can ask an agent to run
  something. `JBROWSE_DISABLE_MCP=1` removes the Desktop endpoint entirely.
- **Ask it to verify, and read the screenshot yourself.** A track over its fetch
  size limit, a file whose chromosome names do not match the assembly, or a
  track id that does not exist each draws nothing and looks fine in a picture.
  The agent's settle report names any track that did not draw.
- **A person clicking between calls changes the state.** The agent re-reads the
  session each call; if it seems confused, tell it what you did.
- **Work the app cannot do needs a shell.** An aligner, a fold, a consensus:
  Claude Code runs them with its own tools and permissions. A client with no
  shell leaves that step to you; the agent then loads the result.
- **Claude Code is the better-briefed client.** It shows the agent the server's
  instructions; Claude Desktop currently does not
  ([anthropics/claude-ai-mcp#93](https://github.com/anthropics/claude-ai-mcp/issues/93)),
  so there the agent learns the `jb` helpers from its first tool result and from
  `docs`. If a Desktop session guesses at the model instead, ask it to read
  `docs topic:"live-model"`.

## How it works

However the agent got in, it drives JBrowse by running JavaScript against the
live session with `jb` as its standard library:

```js
jb.sessionSummary() // views, tracks, assemblies, visible regions
jb.session.trackCatalog.filter(t => t.name.includes('SNP')).map(t => t.trackId) // trackIds
jb.loadSessionSpec(spec) // build views declaratively
jb.getFeatures({ trackId }) // a track's data, as Feature objects
view.getTrack(trackId).applyDisplaySettings(s) // restyle, and report what landed
jb.waitReady(ms) // wait for drawing, and report what did not draw
```

`jb` holds handles on the live model and the helpers the model cannot stand in
for: a read on the data worker with refNames renamed, a settle that reports a
track that drew nothing, a launcher. Everything else is done directly on the
model, through its getters and actions.

- [](/docs/agents_live_model) is the reference the agent reads.
- [](/docs/agents_recipes) is a verified snippet per ask.
- [](/docs/agents_hosted_data) is every UCSC and GenArk genome as a ready
  config.
- Inside Desktop the same three are `docs` topics, so an agent never needs this
  site.
- [](/docs/agents_authoring) is the figure route: write a config, then render
  it.
