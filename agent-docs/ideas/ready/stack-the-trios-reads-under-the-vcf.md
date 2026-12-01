---
name: stack-the-trios-reads-under-the-vcf
description: Checking a Mendelian error means loading the trio's three CRAMs by hand; one gesture could stack them under the VCF, reading each sample's CRAM URL from a samples TSV column. Read before adding a reads shortcut to the variant display.
---

# Stack the trio's reads under the VCF in one gesture

`analyze_trio.md` checks a de novo candidate by loading each CRAM by a typed
fence. A menu item on a trio (a row's menu, or a site flagged in `INFO/MERR`) adds
the child's and parents' alignments in pedigree order, centered on the site, with
URLs from a samples TSV column the pedigree joins. A `{sample}` URL pattern fits
the 1000 Genomes layout poorly: related samples sit in another directory.
