---
name: synteny-byte-gate
description: `LGVSyntenyDisplay` inherits the byte gate, but no comparative adapter implements `getRegionByteSize`, so the gate is inert and a fine-tier PIF over a whole chromosome downloads unbounded. The budget comes from SYNTENY_LOD's cost model.
---

# Make LGVSyntenyDisplay's inherited byte gate live

**Ruling**: size a `fetchSizeLimit` from
[SYNTENY_LOD](../../reference/SYNTENY_LOD.md)'s cost model so the coarse tier
never banners, and measure the tier the fetch would read through
`byteGateAdapterConfig`, as MAF does.

`LGVSyntenyDisplay` extends `LinearAlignmentsDisplay`, so it sends a `byteLimit`,
but no adapter in `plugins/comparative-adapters` implements `getRegionByteSize`
and the gate never fires: a fine-tier `.pif.gz` over a chromosome downloads
whole. The method is `BedTabixAdapter`'s one-liner over `PifFile`; landing it
fails `check-gated-adapter-budgets.ts` until `gatedAdapterBudgets.json` has the
budget, which is the work. The budget must agree with the tier flip (10,000
bp/px, or the file's own bound), since the 1 Mb base tier would banner ordinary
whole-genome coarse use. `LinearSyntenyDisplay` and the dotplot have no gate; a
separate question.
