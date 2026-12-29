---
title: FAQ
description: Common questions about running, configuring and embedding JBrowse 2
---

If something is broken, start at [](/docs/troubleshooting).

## General

### What is the difference between JBrowse Web and JBrowse Desktop

JBrowse Web is a static web app you deploy to a server, so anyone with the URL
can use it ([quick start](/docs/quickstart_web)). JBrowse Desktop is an app you
install, which opens files straight from your disk and needs no server
([quick start](/docs/quickstart_desktop)).

### What browsers does JBrowse 2 support

Recent versions of Chrome, Firefox, Safari and Edge. Most development and
testing happens in Chrome.

### What file formats can JBrowse 2 read

BAM, CRAM, VCF, BCF, GFF3, GenBank, BED, bigWig, bigBed, PAF, MAF, `.hic`, and
many others. [](/docs/config_guides/file_types)

### Does JBrowse 2 collect usage data

- **Usage:** JBrowse Web and Desktop send
  [anonymous counts and type names](/docs/config_guides/disable_analytics),
  never file URLs or data. `analytics: { enabled: false }` turns that off.
- **Your data:** the browser reads your files directly from wherever they are,
  so they never pass through a JBrowse server. JBrowse Desktop works offline on
  local files.
- **Share links:** the browser
  [encrypts the session](/docs/urlparams#sessionshare-) before uploading it.

### Can I open files from my own computer

Yes, in both apps: drop them onto an open view, or use the **File** toggle in
the "Add a track" form. JBrowse Web uploads nothing, so a share link leaves
local files out, and a reopened session may ask you to restore access to them
([opening local files](/docs/user_guides/basic_usage#opening-local-files)).

### How do I make an image for a publication

Choose **Export image...** in the view menu, and open the SVG in Illustrator or
Inkscape. In the linear genome, linear synteny and breakpoint split views, set
**Size** to **Page width** to lay the tracks out for a journal column, such as
183 mm, with labels at a point size you choose.

From the command line:

- [@jbrowse/img](/docs/jbrowse-img) draws a figure from your data files
- [@jbrowse/capture](/docs/jbrowse-capture) takes a screenshot of the running
  app, menus included

### How do I cite JBrowse 2

Please cite both:

Diesh, C., Stevens, G.J., Xie, P. _et al._ JBrowse 2: a modular genome browser
with views of synteny and structural variation. _Genome Biology_ 24, 74 (2023).
[https://doi.org/10.1186/s13059-023-02914-z](https://genomebiology.biomedcentral.com/articles/10.1186/s13059-023-02914-z)

Diesh, C., Stevens, G.J., Hogue, _et al._ Scaling interactive genome
visualization in JBrowse 2. _Frontiers in Bioinformatics_ 6 (2026).
[https://doi.org/10.3389/fbinf.2026.2021678](https://doi.org/10.3389/fbinf.2026.2021678)

### What license is JBrowse 2 released under

[Apache License 2.0](https://github.com/GMOD/jbrowse-components/blob/main/LICENSE),
free for both academic and commercial use.

## Setup

### How can I setup JBrowse 2 on my web server

[](/docs/quickstart_web) is the walkthrough. Installing and updating take one
command each:

```bash
jbrowse create /var/www/html/jb2     # download the app into that folder
jbrowse upgrade /var/www/html/jb2    # replace the app files with the latest release
```

`upgrade` leaves your config.json in place.

### How do I install or update the @jbrowse/cli tool

`npm install -g @jbrowse/cli@next`, and the same command updates it. The CLI
prepares your config.json and **runs no server-side code**.
[CLI reference](/docs/cli)

### What does my web server need to do

Serve static files, honor byte-range requests, set no `Content-Encoding` on BGZF
files, and answer CORS if the data is on another host.
[](/docs/config_guides/serving_data)

### How do I put my data behind a login

Put the app and its data on one site, and have the web server ask for a login.
[](/docs/config_guides/behind_a_login) compares HTTP Basic auth, single sign-on,
AWS Cognito and Google Cloud. Leaving a track out of config.json protects
nothing, and a password written in config.json is public.

### Can I give logins to particular people, with Duo or two-factor

Yes, with [](/docs/config_guides/login_single_sign_on) on a server you run, or
[](/docs/config_guides/login_aws_cognito) without one.

### How do I add an assembly, or load a track

`jbrowse add-assembly hg19.fa.gz -n hg19 --load copy` and
`jbrowse add-track myfile.bw -a hg19 --load copy` copy the files beside
`config.json` and write the config entries for you, working out the file type
and index. For a URL, leave out `--load`. See [](/docs/config_guides/assemblies)
and [](/docs/config_guides/tracks).

### Can I load a UCSC track hub

Yes, as a [connection](/docs/user_guides/connections). To hand someone a link
that opens a hub with no setup at all, use
[`&hubURL=`](/docs/user_guides/connections#opening-a-hub-by-url).

### How do I convert my JBrowse 1 configuration to JBrowse 2

A script converts your JBrowse 1 tracks into a JBrowse 2 `config.json`, and your
data files stay where they are
([migrating a JBrowse 1 instance](/docs/config_guides/connections#migrating-a-jbrowse-1-instance)).
If your setup needs more than the script handles, [contact us](/contact) and we
will help you migrate it.

### How can I make a header on a jbrowse-web instance

Edit the `index.html` in your JBrowse folder, adding your header outside
`<div id=root>`. `jbrowse upgrade` replaces that file, so keep a copy of the
edit to put back. To make JBrowse one part of a larger app, use
[`@jbrowse/react-app2`](/docs/embedded_components).

### How do I add a plugin

In config.json, list it in the top-level `plugins` array
([](/docs/config_guides/plugins)). In the app, install it into your own session
from the [plugin store](/docs/user_guides/plugin_store).

## Configuration

### How do I change the color of a track

In the track menu, **Color by → Solid color...** picks one and keeps it with
your session. In config.json, set `encoding.color` in the track's
`displayDefaults` ([color recipes](/docs/cookbook#colors)).

### How do I color features by an attribute (color callback)

Name the attribute, and each of its values gets a color and a row in the key:

```json
{ "encoding": { "color": "type" } }
```

For a rule over several fields, write a [jexl](/docs/config_guides/jexl)
expression:

```json
{
  "encoding": {
    "color": {
      "value": "jexl:feature.score > 500 && feature.type == 'exon' ? 'red' : 'grey'"
    }
  }
}
```

The [color recipes](/docs/cookbook#colors) have chosen colors, bins and
gradients, and [](/docs/config_guides/customizing_feature_colors) adds a
function of your own.

### How do I get (more) fields to filter tracks on

Add a `metadata` object to each track. A key whose values group your tracks gets
a filter chip in the track selector, or a place under **More filters**, and
`hierarchical.table.columns` says which come first
([](/docs/config_guides/track_selector#track-table)).

### How do I open JBrowse at a particular location with certain tracks turned on

- For everyone who visits, set a [](/docs/config_guides/default_session).
- For a one-off link, add `&assembly=`, `&loc=` and `&tracks=` to the address
  ([](/docs/urlparams)).
- [](/docs/automating) compares every way to preset a view.

### Why can't I copy and paste my URL bar to share it with another user

The address holds only the session's id, and the session itself is stored in
your browser. Use the **Share** button, or write a link of your own with
[](/docs/urlparams).

## Developers

### How can I start the JBrowse 2 app as a developer

Clone, `pnpm install`, then `pnpm start` in the product you want. Prerequisites
and per-product commands are in
[CONTRIBUTING.md](https://github.com/GMOD/jbrowse-components/blob/main/CONTRIBUTING.md).

### How do I write a plugin

[](/docs/developer_guides/simple_plugin) starts from a template with a working
build. For a jexl function or a small config callback,
[](/docs/developer_guides/no_build_plugin) needs no toolchain.
[](/docs/developer_guide) covers everything a plugin can add.

### Why doesn't JBrowse 2 render through deck.gl, Pixi or wgpu

[](/docs/developer_guides/why_not_x)

### Should I use an embedded component or the full app

[](/docs/embedded_components#embedded-views-versus-the-full-app)
