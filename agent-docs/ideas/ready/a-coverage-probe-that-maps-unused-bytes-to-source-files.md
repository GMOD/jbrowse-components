---
name: a-coverage-probe-that-maps-unused-bytes-to-source-files
description: "Which source files ship bytes that never run? Chrome's precise coverage on the page and every worker, mapped through the source maps and unioned over several loads, answers it; analyze-loaded-bundles and Lighthouse stop at the page or the chunk."
---

# A coverage probe that maps unused bytes to source files

A scratch script that belongs in `products/jbrowse-web/browser-tests/` beside
`analyze-loaded-bundles.ts`: `Profiler.startPreciseCoverage` on the page and every
dedicated worker (`Target.setAutoAttach`, `waitForDebuggerOnStart`), executed bytes
unioned over several loads (shell, empty LGV, wiggle, four tracks, CRAM) and
mapped through source maps (`build.ts --stats`), reporting per file the minified,
run and gzipped bytes. Gzipping a file alone overstates generated code by up to
twice, so rank by it and confirm with `measure-web-bundle --worker`.

On 2026-11-19: 4.5 MB minified, 51% ever run; past react-dom no file wastes more
than ~9 KB, and menu builders, shader interfaces, `render-core/marks` and tooltips
add up.
