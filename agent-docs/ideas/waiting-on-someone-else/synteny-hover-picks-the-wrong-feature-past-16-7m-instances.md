---
name: synteny-hover-picks-the-wrong-feature-past-16-7m-instances
description: The synteny shaders carry `featureId` as a Float32, so past 2^24 instances in one RPC response adjacent ids collide and hover or click highlights the wrong ribbon. The fix is a uint attribute and uniforms; it waits on a real file that reaches the cap.
---

# Synteny hover picks the wrong feature past 16.7M instances

`instanceInterleave.ts` writes `featureId` through the Float32 view and the shaders
compare it to `float` uniforms (`syntenyTypes.slang`), so past 2²⁴ features in one
RPC response hover and click highlight the wrong ribbon; coordinates and colors
stay right. Not genome size: a dense all-vs-all whole-genome PAF is the likeliest
file (wheat stays far below). The fix flips the attribute and both uniforms to
`uint` and regenerates the `.iface`. Waits on a real file that reaches it.
