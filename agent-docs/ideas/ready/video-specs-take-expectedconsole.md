---
name: video-specs-take-expectedconsole
description: A screenshot spec can declare the console errors it expects, but a video spec cannot, so a tour that films an error state fails on its own subject.
---

# Video specs take `expectedConsole`

`ScreenshotSpec` has it (`screenshot-browser.ts`); `VideoSpec`
([video-spec-types.ts](../../../website/scripts/video-spec-types.ts)) does
not, and `generate-video.ts` fails a tour on any fatal console line. A tour on
an app showing an error it means to film needs it.

## The change

- Add the field to `VideoSpec` with the screenshot spec's meaning.
- Have `generate-video.ts` honour it at the same gate the screenshot harness
  does.
