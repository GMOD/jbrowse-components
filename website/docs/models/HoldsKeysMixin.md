---
id: holdskeysmixin
title: HoldsKeysMixin
description: "Whether an embed answers its keyboard shortcuts, for a root that shares its page with a host. The mounted component keeps it (useHoldsKeys)."
sidebar_label: Mixin -> HoldsKeysMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/embedded/HoldsKeysMixin.ts).

Whether an embed answers its keyboard shortcuts, for a root that shares its
page with a host. The mounted component keeps it (`useHoldsKeys`).

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-holdskeys">**holdsKeys**</span><br><code>boolean &#124; undefined</code> | true while the reader's last press or focus was inside the embed, undefined before a component mounts |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setholdskeys">**setHoldsKeys**</span><br><code>(arg: boolean) =&gt; void</code> |  |
