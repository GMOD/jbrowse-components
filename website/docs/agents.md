---
title: Using JBrowse with AI agents
sidebar_label: Connecting an agent
description:
  Ask a coding agent for a JBrowse figure, or connect an MCP client to JBrowse
  Desktop or a browser agent to JBrowse Web
search_tags: mcp claude
---

Ask an AI agent in plain words for a figure and it draws one with JBrowse, or
have it work in the JBrowse you have open. This prompt asks for the figure below
it:

```text
Make a screenshot with JBrowse of the TP53 region on human chr17, with the
multi-way synteny display over the other primates, ribbons colored by strand.
The data is in https://jbrowse.org/demos/primate_orthologs/config.json
```

<Figure src="/img/multiway_synteny/primate_tp53_lanes.png" caption="TP53 on human chr17, with a lane of genes per primate and a ribbon joining genes of the same symbol, blue where two lanes run opposite ways." />

## Which route to use

| Route                                                          | What comes back                                                      | What you set up                                                                                       | Where your data can be               |
| -------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------ |
| [Make a figure](#make-a-figure)                                | A PNG, SVG or PDF, and the command or JSON file that redraws it      | A coding agent with a shell, such as Claude Code or Codex CLI, Node.js 23.5 or later, and the skills  | Files on disk, or URLs               |
| [Work in JBrowse Desktop](#an-mcp-client-with-jbrowse-desktop) | Views and tracks in the app's window, and answers read from the data | JBrowse Desktop 5, and one entry in the MCP settings of Claude Desktop, Claude Code or another client | Files on disk, or URLs               |
| [Work in JBrowse Web](#a-browser-agent-with-jbrowse-web)       | The same in a browser tab                                            | A browser agent such as Claude in Chrome                                                              | URLs on a host that allows web pages |

<Figure src="/img/agent_routes.png" caption="The agent either writes a session spec that @jbrowse/capture renders to an image, or runs JavaScript in the JBrowse you have open."/>

## Make a figure

1. [Install the skills](#skills), which brief the agent on configs, hosted
   genomes and rendering. To try it without installing, open your request with a
   line that points the agent at them:

   ```text
   Follow the jbrowse-authoring, jbrowse-hosted-data and jbrowse-capture skills
   at https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills
   ```

2. Name the genome, the region or gene, and the tracks or files:
   - screenshot _BRCA1_ in hg38 with the RefSeq genes and ClinVar
   - draw the reads in `sample.bam` over chr17:43,044,295-43,170,245, colored by
     strand, as an SVG
   - make one image per record in `calls.vcf.gz`, with the tumor and normal
     reads
3. Look at the image and say what to change.

A figure in these docs is also a place to start: open its **Open or rebuild this
view** button and copy the **Agent** tab's prompt. It names the view's config,
tracks and session spec, and leaves the first line for your goal.

[](/docs/agents_authoring) has the commands the agent runs. The tutorial figures
on this site were made this way.

### Install the skills {#skills}

A skill is a folder with a `SKILL.md` that a coding agent loads when a task
matches its description, so you go on asking in plain words.
[cmdcolin/jbrowse-skills](https://github.com/cmdcolin/jbrowse-skills) mirrors
[the JBrowse repository's](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills).
Copy them into your agent's skills folder:

- `~/.agents/skills/`: Codex, Gemini CLI, Cursor and other agents that read
  `SKILL.md` folders
- `~/.claude/skills/`: Claude Code

```bash
mkdir -p ~/.agents/skills
curl -sL https://github.com/cmdcolin/jbrowse-skills/archive/refs/heads/main.tar.gz |
  tar -xz --strip-components=2 -C ~/.agents/skills jbrowse-skills-main/skills
```

For Claude Code, write `~/.claude/skills` for `~/.agents/skills` in both lines.
Rerun it to update. You can also ask the agent to install the skills from
https://github.com/cmdcolin/jbrowse-skills into its skills folder.

| Skill                                                                                                          | Use it to                                                                                                          |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [jbrowse-authoring](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-authoring)     | write a config or session spec, plot a file's fields with the grammar of graphics, and check it with the validator |
| [jbrowse-hosted-data](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-hosted-data) | find a hosted assembly and its tracks                                                                              |
| [jbrowse-capture](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-capture)         | render a view to an image and know when it finished drawing                                                        |
| [jbrowse-mcp](https://github.com/GMOD/jbrowse-components/tree/main/.claude/skills/jbrowse-mcp)                 | drive a running JBrowse: Desktop over its MCP server, or a JBrowse Web page through `window.jb`                    |

Making a figure uses the first three. JBrowse Desktop's MCP server sends the
agent its own instructions, so that route works with no skill installed.

## An MCP client, with JBrowse Desktop

The MCP server needs **JBrowse Desktop 5.0.0 or later**. If **Help → Connect an
AI agent...** is missing, the build is older: it ignores `--mcp`, and the client
opens the app's window and then waits on a server that never answers.

1. Install JBrowse Desktop, launch it, and leave it running.
2. Point the client at the app binary with `--mcp`. The **MCP** tab of **Help →
   Connect an AI agent...** has both forms below with your install's own path,
   ready to copy. Claude Desktop, under Settings, Developer, Edit Config:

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

4. Ask in plain words:

   - open hg38 at _BRCA1_ with ClinVar
   - how many pathogenic variants are on screen
   - add this bigWig from GEO
   - make the gene track compact
   - save a figure of each of these loci

The agent gets four tools:

- `run_javascript` runs code inside the app against the live session
- `screenshot` captures the window
- `open` loads a config, a saved session or a hosted genome
- `docs` reads the reference bundled into the app

The first video is a real Claude Code session with these four tools alone, no
shell and no files. The bigWigs stream from GEO, and the agent computes the
ratio in the live session as deepTools `bigwigCompare` does: depth-normalized,
finely binned and smoothed.

<Video src="/media/mcp/agent_geo_ratio_take2.mp4" caption="An agent opening hg38 at CDKN1A, adding four GEO ATAC-seq bigWigs, deriving a log2 ratio track and checking it against control loci." />

In the next two the agent also has a shell. Only the questions were written in
advance.

<Video src="/media/mcp/agent_ecoli_take2.mp4" caption="An agent aligning E. coli K-12 against O157:H7 Sakai with minimap2, opening both genomes with the alignment and a dotplot, and zooming to a Sakai-only island at the Shiga toxin 2 genes." />

<Video src="/media/mcp/agent_derivative_take2.mp4" caption="An agent rebuilding a three-chromosome derivative allele from tumor reads, then grouping the reads on it and on the reference by the allele each one runs through." />

[](/docs/tutorials/agent_synteny) takes one such session a request at a time,
with the wording each request needed.

## A browser agent, with JBrowse Web

JBrowse Web needs nothing installed: the page publishes `window.jb`, and any
agent that can run JavaScript in the page can use it. The page has to be
**JBrowse Web 5.0.0 or later**. An older one has no **Help → Connect an AI
agent...** and no `window.jb`, and neither does a page that shows JBrowse
through the [embedded components](/docs/embedded_components).

1. Open a JBrowse Web instance, for example
   [hg38 at BRCA1](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/ucsc/hg38/config.json&assembly=hg38&loc=BRCA1&tracks=hg38-ncbiRefSeqCurated)
   from the [hosted genomes](/docs/agents_hosted_data).
2. Give the agent the page: the Claude in Chrome side panel, or a coding agent
   connected to the browser through
   [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
   or [Playwright MCP](https://github.com/microsoft/playwright-mcp). Both MCP
   servers also run headless.
3. Copy the prompt from the **This page** tab of **Help → Connect an AI
   agent...**, add your goal at the end, and give it to the agent.

A browser cannot read local files or run tools, so a file the agent adds has to
be a URL that a web page on that host may fetch.

## What to watch for

- **The agent runs code.** Every call your client asks you to approve is
  JavaScript run in the app, so read it first. In JBrowse Desktop that code can
  read and write the files your account can. Do not point an agent at data you
  do not trust, since a hostile track description can ask it to run something.
- **What the agent reads goes to the service that runs its model.** The features
  it counts and the screenshots it takes leave your computer as part of the
  conversation, so check the terms of controlled-access data before an agent
  opens it.
- **Desktop listens for your account only**, over a local socket no other user
  can open. `JBROWSE_DISABLE_MCP=1` removes it.
- **An empty track looks fine in a picture.** A track over its fetch size limit,
  a file whose chromosome names do not match the assembly and a wrong track id
  each draw nothing. The agent's settle report names any track that did not
  draw, so ask it to check, and read the image yourself.
- **Your clicks change what the agent sees.** It re-reads the session each call.
  If it seems confused, tell it what you did.
- **An aligner or a fold needs a shell.** Claude Code runs them with its own
  tools and permissions. A client without a shell leaves that step to you, then
  loads the result.
- **Claude Desktop hides the server's instructions from the agent**
  ([anthropics/claude-ai-mcp#93](https://github.com/anthropics/claude-ai-mcp/issues/93)),
  where Claude Code shows them. If a Claude Desktop session guesses at the
  model, ask it to read `docs topic:"live-model"`.

## What the agent reads

| Page                         | What it holds                                                          | Route                   |
| ---------------------------- | ---------------------------------------------------------------------- | ----------------------- |
| [](/docs/agents_authoring)   | writing a config, checking it and rendering it                         | Make a figure           |
| [](/docs/automating)         | the config and session JSON document, and the fields a view opens with | all three               |
| [](/docs/agents_hosted_data) | every UCSC and GenArk genome as a ready config                         | all three               |
| [](/docs/agents_live_model)  | `jb`, the helper library for driving a running JBrowse                 | JBrowse Desktop and Web |
| [](/docs/agents_recipes)     | a tested snippet per task                                              | JBrowse Desktop and Web |
| [](/docs/urlparams)          | the session spec: every view type and its launch fields                | all three               |

- JBrowse Desktop bundles all but the first as `docs` topics, so an agent there
  never needs this site.
- Any other agent starts from [llms.txt](https://jbrowse.org/jb2/llms.txt),
  which lists every docs page as Markdown.

## See also

- [](/docs/tutorials/agent_synteny)
- [](/docs/jbrowse-capture)
- [](/docs/jbrowse-img)
- [](/docs/user_guides/desktop)
