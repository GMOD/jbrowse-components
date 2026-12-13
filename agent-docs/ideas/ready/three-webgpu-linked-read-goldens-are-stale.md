---
name: three-webgpu-linked-read-goldens-are-stale
description: The webgpu copies of three linked-read browser goldens predate the arc strip and band chips, while their canvas2d and webgl copies are current. A golden refresh needs no OK, so retake them after reading each diff-visual.
---

# Three webgpu linked-read goldens are stale

`alignments-long-reads-sv-linked`, `inversion-pbsim-linked` and
`inversion-simple-bam-linked` have current canvas2d and webgl goldens
(`4791785c6c`, `7828e08a08`). Their webgpu copies predate the arc strip and band
chips.

webgpu goldens shoot in a headed Firefox Nightly on the laptop's display. A
golden refresh is pre-authorized once every `<name>.diff-visual.png` is read and
the change can be named, so the retake waits on nothing but a free display.
