---
status: Rejected
summary: "Keep reference-identity upload gate; don't adopt inputKey pattern universally"
---

# ADR-004: Keep reference-identity upload gate; don't adopt inputKey pattern universally

## Status

Rejected: uploads are gated on reference identity. `createRegionUploadSync` and
its siblings have since become `installUpload`
([ADR-088](adr-088-one-upload-installer-over-one-cell-contract.md)).

## Context

A Chrome trace of several alignments tracks under continuous zoom (724 wheel
events over 8.7 s) showed about 4.5 s of upload self-time. The reading was that
the identity gate always misses, because transferables give every RPC answer
fresh objects. The proposal was a content fingerprint string (`inputKey`)
computed in the worker and compared in place of identity. The multi-sample
variant display carried one, and dropped it.

## Why not

- On pure scroll and mousemove the upload autorun fires at about 35 Hz and
  uploads nothing: the gate works, and the fire is a legitimate redraw.
- A zoom past the buffered bounds brings different bytes. No fingerprint skips
  those.
- The case it would win, a refetch with byte-identical content, comes from a
  settings flip that changes nothing.
- It costs a worker fingerprint for every display, a field on every result type
  and a change to every upload site.

The levers for that trace are the refetch policy under continuous zoom and
worker-side packing. `packCoverageArea.ts` packs coverage in the worker; read,
gap and mismatch packs depend on main-thread `readYs` and cannot move.

## Consequences

- For an "uploads every frame" symptom, log autorun fires beside uploads and
  skips (`mobx.trace()`) before suspecting the gate.
- The variant display's fetch stays one batch over every visible region:
  `maxPloidy` and `hasPhased` set row count and color for the whole view, so
  regions cannot disagree about them. Returning both per region and aggregating
  on the main thread is the change that would let it stream.
