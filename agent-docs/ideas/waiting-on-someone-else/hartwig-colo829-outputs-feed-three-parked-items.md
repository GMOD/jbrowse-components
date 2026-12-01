---
name: hartwig-colo829-outputs-feed-three-parked-items
description: Hartwig's GRIDSS, LINX and PURPLE outputs for COLO829 would feed three parked SV items (the `BEID` tiebreak, the LINX route converter, a der(3) copy-number lane), but whether they are public is unconfirmed.
---

# Hartwig COLO829 outputs feed three parked items

GRIDSS, LINX and PURPLE outputs for COLO829 would feed the `BEID`/`ASMID` tiebreak
in `walkBreakendChain.ts` (synthetic test only),
[linx-chains-in-the-breakend-walk](linx-chains-in-the-breakend-walk.md) with the
LINX row of [route-as-a-launch-input](../ready/route-as-a-launch-input.md), and a
copy-number lane under the der(3) figure. LINX agreeing with the reads-derived
der(3) would be its first derivation from short reads.

Hartwig sequenced COLO829T/BL three times each (GRCh37). The `gridss-purple-linx`
smoke test expects local BAMs and fetches nothing; HMF's resources page has
reference files only; the Valle-Inclán truth set (Zenodo 4716169) has no assembly
ids or chains. **Waits on** confirmation the outputs download without an agreement;
GRCh37 needs a liftover (`lift_bnd_vcf.py`).
