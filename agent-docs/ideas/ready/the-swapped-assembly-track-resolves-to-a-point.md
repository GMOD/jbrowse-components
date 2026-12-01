---
name: the-swapped-assembly-track-resolves-to-a-point
description: On a PAF whose rows and adapter disagree about which assembly is the target, the synteny follow brings both ends back on one coordinate, so it is safe but useless on such a track.
---

# The swapped-assembly track resolves to a point

On a PAF whose rows and adapter disagree about which assembly is the target, the
synteny follow brings both ends back on one coordinate: it holds the row and
lights `followReport.unaligned`, so it is safe and useless
(`LinearSyntenyFollow.test.tsx`). `volvox_del.paf` declares rows
`["volvox", "volvox_del"]` while its adapter's target is `volvox`;
`volvox_alias_control.paf`, orientation aligned, resolves normally
(`LinearSyntenyRefNameAlias.test.tsx`). The two differ in orientation and column
order, so first build one more fixture that differs in one. `SyntenyFollow/`
never reads `swappedAssembliesWarning`; feeding it to the follow's report may be
the whole answer.
