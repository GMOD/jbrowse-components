---
id: analytics
title: Analytics
description: "The root config's analytics: whether the app reports anonymous usage."
sidebar_label: Root -> Analytics
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/configuration/analyticsConfigSchema.ts).

The root config's `analytics`: whether the app reports anonymous usage.

## Example usage

```json
{ "configuration": { "analytics": { "enabled": false } } }
```

## Related links

- **Used by:** [JBrowseConfiguration](../jbrowseconfiguration), as `configuration.analytics`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-enabled">**enabled**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | collect anonymous usage analytics<br>_advanced_ |
