---
id: rpcoptions
title: RpcOptions
description: "Chooses whether data fetching runs on the main thread or in web workers, and how many workers to start. Found on the root config as configuration.rpc."
sidebar_label: Root -> RpcOptions
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/rpc/configSchema.ts).

Chooses whether data fetching runs on the main thread or in web workers, and
how many workers to start. Found on the root config as `configuration.rpc`.

## Related links

- **Used by:** [JBrowseConfiguration](../jbrowseconfiguration), as `configuration.rpc`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-defaultdriver">**defaultDriver**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The RPC backend. Empty means "use the host application's default": the web worker driver in web and desktop, and in an embedded component whose host passed `makeWorkerInstance` (which falls back to the main thread, with a console warning, when that worker cannot start); the main thread otherwise. Every call in the session runs on the driver this names; there is no per-track or per-call override.<br>_advanced_ |
| <span id="slot-workercount">**workerCount**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | number of web workers to spawn for the web worker RPC driver. 0 lets JBrowse pick based on hardware concurrency.<br>_advanced_ |
