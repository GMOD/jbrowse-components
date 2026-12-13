---
name: a-link-far-foot-places-in-another-assemblys-region
description: "On a mark display over two assemblies, a link's far foot draws into the other assembly's region when that region covers its position, and a foot on no displayed region hovers under an arbitrary assembly's spelling; both want the own assembly first."
---

# A link's far foot places in another assembly's region

`withMateRegions` (`plugins/marks/src/LinearMarkDisplay/linkOwners.ts`) resolves a
far foot to the block's own region if it holds it, else any displayed region on
any of the track's assemblies (`onRef.find(holds)`). A probe showed P
`chr1:100`–`5000` drawn into Q's `1:4000-6000`. `x2CanonicalRefNames` spells a
far refName through the own assembly's displayed region, else `found[0]`,
another assembly's, before the own assembly's aliases.

Place through the block's own assembly first, and spell through its aliases
(`canonical(ownAssembly, name)`) before `found[0]`; nothing on a record says it
crosses assemblies. Read `1f755c2c9a` and `badee04f11` first. Pin with a
`linkOwners.test.ts` case.
