---
name: a-feature-past-a-chromosome-end-draws-as-one-in-the-linear-view
description: A feature crossing a circular origin draws as two pieces at opposite chromosome ends, and a soft clip past an unpadded chromosome end (T2T, de novo, telomeres) has nowhere to draw. Decide whether either wants a padded or wrapped range, or stays cut.
---

# A feature past a chromosome end draws as one in the linear view

From #2471. The circular view, `circularRefNames` and the GFF3 origin cut
(`originSpanning.ts`, `recordAcrossOrigin`) exist. Open: a wrapped feature is two
pieces, one at each end, and a soft clip past an unpadded end (T2T, de novo) has
nowhere to draw. The call: whether the linear view ever scrolls past a chromosome
end, which touches every renderer's region bounds, or keeps the cut.
