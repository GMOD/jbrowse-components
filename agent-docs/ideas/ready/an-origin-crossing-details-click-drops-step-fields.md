---
name: an-origin-crossing-details-click-drops-step-fields
description: "A mark display's details click on a feature cut at a circular origin returns the adapter's whole record in place of the stepped row, so any field a layer step computed is gone from the details panel."
---

# An origin-crossing details click drops step fields

`executeGetEncodedFeature` (`executeEncodedLayers.ts`) runs the clicked layer's
steps and then returns `read?.crossingOrigin ?? row`; where a feature crosses a
circular origin that is the adapter's record, so step-computed fields are gone
from the panel. Read, not run. Lay the row's own fields over the whole record's
span and subfeatures, pinned by a step that adds a field at an origin cut. The
lookup is also one adapter read per click on every sequence
([feature-details-rerun-a-regions-steps](../waiting-on-a-number/feature-details-rerun-a-regions-steps.md)).
