---
name: ggjbrowse-tp53-mate-lanes-may-still-sit-off-the-display
description: On ggjbrowse's TP53 gallery stack each jb2export mate lane started tens to about two thousand bp from the engine's. Both causes found since are fixed, but the parity suite would have passed before either fix; re-run the TP53 comparison to know.
---

# ggjbrowse's TP53 mate lanes may still sit off the display

On ggjbrowse's TP53 stack (hg38 over panTro6, gorGor6, ponAbe3) each jb2export mate
lane started tens to ~2,000 bp from the engine's at 250 bp/px. Both causes found
are fixed (static blocks, 5ef07e9985; `placementMateInterval`), but the parity
suite would have passed before either. Re-run the comparison: within 1 px closes
this.
