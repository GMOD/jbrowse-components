---
name: read-downsampling-for-a-force-loaded-dense-region
description: A reader who force-loads past the byte gate gets one GPU instance per read with no per-column cap, so a whole-chromosome BAM runs into the GPU-OOM overlay; capping reads per column would make it survivable, but no user has asked.
---

# Read downsampling for a force-loaded dense region

Past the byte gate a reader who force-loads gets one GPU instance per read: a 30x
whole-chromosome BAM is ~29 M reads, over 1 GiB in the read pass, with the GPU-OOM
overlay as backstop. Reservoir-sampling reads per column would survive it, but a
sampled pileup's depth is wrong and nothing says so, so decide the chrome first. A
coverage-only mode would skip the pileup passes, but `showPileup` never reaches
the RPC and the gate refuses on the reads' bytes. No user has asked. The call is
the chrome a sampled pileup shows.
