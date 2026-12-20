---
name: save-track-data-filters-a-variant-file-with-no-export-of-its-own
description: "Save track data" on a BEDPE or STAR-Fusion variant track writes every fetched record and says the filter is not applied; the variant worker could answer `fetchExportedFeatures` with the records its own filter admits.
---

# Save track data filters a variant file with no export of its own

A VCF writes through its adapter's own export, and a BEDPE or STAR-Fusion file
through `exportedFeatures`, which LinearVariantDisplay leaves at the base's
"every fetched record" because its filter runs in the worker beside the
genotype analysis (ADR-259 rejected filtering on the main thread). Both paths
say the filter is not applied (`exportUnfiltered`).

The fix is the mark display's: answer `fetchExportedFeatures` from a worker
method that runs the display's own record and site filters over the region and
returns the admitted records whole. Site fields need genotypes, so the method
reads them as the cell fetch does. LinearVariantDisplay's `exportUnfiltered`,
and the dialog's read of it, then go.
