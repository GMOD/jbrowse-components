---
id: highlightbands
title: HighlightBands
description: "A session's highlightBands: whether every view draws the bands of the session's highlights, and the labels written on them."
sidebar_label: Session -> HighlightBands
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/Session/highlightBandsConfigSchema.ts).

A session's `highlightBands`: whether every view draws the bands of the
session's `highlights`, and the `labels` written on them.

## Example usage

```js
{ name: 'My session', highlightBands: { labels: { show: false } } }
```

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the bands and their labels |
| <span id="slot-labels">**labels**</span><br>[ViewPart](../viewpart) | the text on each band, a [](/docs/config/viewpart) object |
