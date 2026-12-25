---
title: Command line tools
id: cli
toplevel: true
---

The `@jbrowse/cli` package is the `jbrowse` command. It installs JBrowse Web and
writes the `config.json` that JBrowse Web serves and JBrowse Desktop opens
straight from disk
([opening a CLI-built folder](https://jbrowse.org/jb2/docs/user_guides/desktop/#open-a-folder-the-jbrowse-cli-built)).

To draw an image from the command line, use
https://www.npmjs.com/package/@jbrowse/img

## Installation

```bash
npm install -g @jbrowse/cli@next
jbrowse --version
```

It needs Node.js 18.3 or later. To run one command without installing, use npx:

```bash
npx @jbrowse/cli@next create myfolder
```

## Put your own files in a browser

```bash
samtools faidx genome.fa
samtools index reads.bam
jbrowse create jbrowse2
jbrowse add-assembly genome.fa --name mygenome --load copy --out jbrowse2
jbrowse add-track reads.bam --load copy --out jbrowse2
npx serve jbrowse2
```

Open the address `npx serve` prints. The
[JBrowse Web quick start](https://jbrowse.org/jb2/docs/quickstart_web/) covers
other file formats and web servers.

## Edit config.json from a script

A script can do what these commands do not:

```js
import fs from 'node:fs'

const config = JSON.parse(fs.readFileSync('config.json', 'utf8'))
// do something with config.tracks, config.assemblies, etc.
fs.writeFileSync('config.json', JSON.stringify(config, null, 2))
```

## Commands
