---
name: a-same-origin-config-js
description: A `config.js` ES module beside `config.json`, same-origin only, whose async default export fetches and returns the config. Pros are expressivity, typechecking and linting; cons are that no tool can edit it and a generator script gets most of the same. Waits on a site that needs it.
---

# A same-origin config.js

`?config=config.js` would `import()` an ES module whose default export is the
config, or an async function returning it:

```js
export default async function () {
  const samples = await fetch('/api/samples').then(r => r.json())
  return {
    assemblies: [{ name: 'hg38', uri: '/data/hg38.2bit' }],
    tracks: samples.map(s => ({
      type: 'QuantitativeTrack',
      trackId: `rnaseq-${s.id}`,
      name: s.name,
      assemblyNames: ['hg38'],
      adapter: { type: 'BigWigAdapter', uri: s.bigwig },
    })),
  }
}
```

**Waits on** a site that needs its config computed at load and can neither run a
generator nor serve an endpoint. None has asked: #2362 and #2640 wanted to split
or generate a config, and #4283 wanted one per user, which an endpoint behind
`?config=` serves.

## Pros

- **Expressivity.** A loop, a shared constant or a helper function replaces
  hundreds of near-identical track objects, and comments are allowed.
- **Async.** The config can `await` a sample API or a samplesheet, so the track
  list is current on every load. A static host (GitHub Pages, S3) has no endpoint
  to do this, and a connection plugin is more code.
- **Typechecking and linting.** A `defineConfig()` helper or `// @ts-check` could
  complete slot names and flag a wrong type in the editor, and eslint catches an
  undefined variable. The types are not written; the generator behind the JSON
  Schema (ADR-120) is the place to emit them.
- **No build step** between editing the config and reloading.

## Cons

- **No tool can edit it.** `add-track`, `text-index` and the admin server write
  the config back. `validate` and `jb2export` would need its output piped in, and
  it runs in Node only if it avoids `window` and page-relative `fetch`.
- **A script already gives most of the pros.** `node config.mjs > config.json`
  has the same loops, types and linting. Only computing at load is new.
- **JSON is linted today**: its `$schema` line gives an editor completion and
  errors, and `jbrowse validate` adds the cross-reference checks.
- **Startup waits on its fetches**, and one that fails stops the app opening. A
  failed connection leaves the rest working.
- **Links drift.** Two people can open one link on different track lists, and a
  session drops a track whose id is gone.
- **Other apps cannot open it**: Desktop and a JBrowse on another origin read
  only JSON.

## If built

- Same origin only, refused with an error rather than a prompt: a same-origin
  config already loads its plugins unasked. `import()` hides the url after a
  redirect, which today's trust check reads, so an open redirect on the site
  needs its own guard.
- Copy the result through JSON before `addRelativeUris`, which mutates its input.
  Functions drop out there; callbacks stay `jexl:` strings.
- Both early prefetches (`prefetchConfig.ts` and `public/index.html`) parse JSON
  and must skip it. `__jbrowseCacheBuster` does not reach files it imports.
- The CLI and admin server refuse it, naming `node` and a pipe as the way out.

**Ruled out: `config.jexl`.** jexl evaluates one expression synchronously, with no
fetch, imports or editor support.
