# Website

Before writing prose, a caption, a card, a doc page or a tutorial, read
`agent-docs/reference/WEBSITE_WRITING.md`.

- Keep the words "update docs" out of a commit message unless you mean to
  deploy: on `main` they deploy the site.
- Build the app for a capture with the `@jbrowse/web` filter:
  `pnpm --filter jbrowse-web build` matches nothing and exits 0.

## Figure and media store

Publishing, pulling and retiring a figure: `agent-docs/reference/HOSTING.md`
§"Figure and media stores". An `--all` push or an early delete clobbers other
agents' files.
