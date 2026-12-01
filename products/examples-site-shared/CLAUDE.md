# Examples sites

Rules for the four sites at `products/*/examples-site`.

- **Every shown example is one complete, copy-pasteable file** importing only
  from published packages. Do not factor the shared parts out: a helper turns a
  page's source into paths a reader cannot resolve, and duplication here is
  correct. The one exception is a `*.json` data fixture.
- **Run a config fixture through `jbrowse validate`.** Fixtures are neither
  typechecked nor tested, and a slot on a session display node is dropped
  silently.
- One demo, one page, one slug: the `examples.ts` entry,
  `src/pages/<slug>.astro`, `src/examples/<PascalCase>.tsx` and the optional
  `src/docs/<slug>.md`. A demo takes the same slug on every site, and a removed
  page's slug goes in `redirects`.
- A shared file imports its site's modules as `~site/...`, never relatively:
  `astro check` resolves from the symlink and vite from the real path.
- **`demoHeights.json` is generated and an input to the build**:
  `pnpm build && pnpm measure-demo-heights && pnpm build`. A fit-height demo
  can't be pinned this way.
- A new site is invisible to CI until it has an `examples_site_smoke` leg in
  `push.yml`.
