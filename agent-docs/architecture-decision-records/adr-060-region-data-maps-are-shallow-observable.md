---
status: Accepted
summary: "Every per-region worker-payload volatile is built by render-core's `regionDataMap()`, which is a shallow `observable.map` — the deep enhancer's field-level atoms are unreachable given the never-mutate invariant, and it charges an observable-object rebuild per entry on insert plus a proxy hop per field read"
---

# ADR-060: Per-region data maps are shallow observable maps

## Status

Accepted (2026-08). `regionDataMap()` (`packages/render-core/src`) builds every
per-region volatile.

## Context

A display keys its worker payloads by `displayedRegionIndex` in an
`observable.map`. Each picked a MobX enhancer by taking the default, deep, which
rebuilds a plain object as an observable graph on insert and puts a proxy hop on
every later field read.

## Decision

Every per-region worker-payload volatile is built by `regionDataMap<T>()`:
`observable.map<number, T>(undefined, { deep: false })`.

## Why

- **The deep atoms cannot fire.** Per-region payloads are never mutated, since
  backends diff by reference, and the maps are written only through `.set`,
  `.delete` and `.clear`.
- **The enhancer is paid twice.** On insert: a thousand-sample density track
  rebuilt about 18k atoms per pan, and MAF again per cached region on each row
  reorder. On read: GWAS's `topSnp` went through the proxy per SNP.
- **Every consumer is coarser than the atoms dropped.**
- **A named constructor** keeps one copy of this reason and makes a hand-written
  `observable.map<number, …>` the thing that stands out.

Maps of primitives keep the default, as does `FolderTable`'s `filters`.

## Revisit if

A payload must be patched in place, which breaks the never-mutate invariant
first.
