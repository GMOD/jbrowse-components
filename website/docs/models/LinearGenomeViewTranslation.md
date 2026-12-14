---
id: lineargenomeviewtranslation
title: LinearGenomeViewTranslation
description: "The linear genome view's translation: how coding features show their translation. Each setting starts from this browser's last choice."
sidebar_label: View -> LinearGenomeViewTranslation
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `linear-genome-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-genome-view/src/LinearGenomeView/translation.ts).

The linear genome view's `translation`: how coding features show their
translation. Each setting starts from this browser's last choice.

## Example usage

```js
{ type: 'LinearGenomeView', translation: { frame: true } }
```

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-frame">**frame**</span><br><code>boolean</code> · default <code>storedToggle('lgv-colorByFrame')</code> | color CDS segments by reading frame; off by default |
| <span id="property-aminoacids">**aminoAcids**</span><br><code>boolean</code> · default <code>storedToggle('lgv-showAminoAcids')</code> | draw translated codons on coding features once zoomed in far enough: an alternating per-codon shading, and the amino acid letters on top of it at base-level zoom; on by default. Independent of `frame`, which only recolors the segments by frame. |
