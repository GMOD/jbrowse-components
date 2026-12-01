---
name: render-webgpu-in-the-blocking-cross-backend-gate-job
description: the drift half is done and the hand gate renders webgpu; the CI job needs Firefox Nightly, xvfb and a software WebGPU adapter, steps this repo writes in push.yml
---

# Render webgpu in the blocking cross-backend gate job

The hand gate (`pnpm test:browser:gate`) renders webgpu;
`test:browser:gate:ci` still passes `--skip-webgpu`, so WebGPU ships ungated. The
pixels are fine
([CROSS_BACKEND_GATE](../../reference/CROSS_BACKEND_GATE.md)). Left are setup
steps in `push.yml`, provable only on a pushed branch:

- Firefox Nightly at `/usr/bin/firefox-nightly`, or `FIREFOX_NIGHTLY_PATH`.
- A display: `runWithRenderingBackend` launches headed, and `linux_electron_e2e`
  already wraps its run in `xvfb-run`.
- A software WebGPU adapter for Firefox on a GPU-less runner. The `shaders` job's
  llvmpipe precedent goes through Dawn, not Firefox.

Read the job's own `RenderingBackends tested: ...` line: a green run that skipped
a backend looks like one that rendered it.
