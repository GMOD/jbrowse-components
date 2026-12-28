# Contributing to JBrowse 2

Welcome, we are happy to receive contributions to JBrowse 2. This short guide
will help you get started.

Ideally you use JBrowse yourself and are fixing or adding something you ran
into, rather than opening a drive-by pull request, but we are open to
contributions even if you don't use it.

AI-assisted contributions are welcome too. Please describe clearly in the pull
request how AI was used, what model was used, and how you tested the result.

## Quick Start

```bash
git clone https://github.com/GMOD/jbrowse-components
cd jbrowse-components
pnpm install
cd products/jbrowse-web
pnpm start
```

## Setup & Prerequisites

- **Package Manager**: [pnpm](https://pnpm.io/)
- **Windows**: Use `git clone -c core.symlinks=true`

## Development

Run from root:

- **Lint**: `pnpm lint` (`--fix` to auto-fix)
- **Types**: `pnpm typecheck`
- **Format**: `pnpm format`
- **Test**: `pnpm test`

`pnpm install` points `core.hooksPath` at `.githooks`, whose `pre-commit` runs
oxfmt over the files in the commit. Skip it with `SKIP_OXFMT=1 git commit` or
`git commit --no-verify`.

### Products

- **Web**: `cd products/jbrowse-web && pnpm start`
- **Desktop**: `cd products/jbrowse-desktop && pnpm dev` (starts the dev server
  and launches Electron in one command). To run the pieces separately, use
  `pnpm start` then `pnpm electron`.
- **Embedded component examples**:
  `cd products/jbrowse-react-linear-genome-view/examples-site && pnpm dev`

The source folders under `products/` drop the trailing `2` that the published
packages carry: `@jbrowse/react-linear-genome-view2`, `@jbrowse/react-app2`,
`@jbrowse/react-circular-genome-view2`.

## Project Structure

- `packages/`: Core libraries.
- `plugins/`: Feature code (Alignments, Variants, etc.). Main dev area.
- `products/`: Apps (Web, Desktop, CLI).
- `website/`: Astro documentation site.

## Documentation

The website is an [Astro](https://astro.build/) site. Run it locally with:

```bash
cd website
pnpm dev
```
