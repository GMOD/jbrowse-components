#!/usr/bin/env bash
#
# The rice Minigraph-Cactus pangenome on the T2T Nipponbare reference AGIS-1.0
# (rice-agis1-mc), from the 47 NCBI assemblies of build_rice_pangenome.sh's
# panel, as hosted under https://jbrowse.org/demos/rice_pangenome/ and read by
# https://genomes.jbrowse.org/pangenomes/rice/.
# demos/rice_pangenome/rice-agis1-mc.README.txt describes the hosted build.
#
# build_rice_pangenome.sh (FETCH_ONLY=1) fetches the panel and writes the
# cactus inputs, mc/<name>.pansn.fa, chromosomes 1 to 12 named
# <name>#1#chr<N>: Changxianggeng 1813's are renumbered after the AGIS-1.0
# chromosome each aligns to, since its GenBank chr1 is AGIS-1.0's chr10.
#
# Requires: what build_rice_pangenome.sh needs with FETCH_ONLY=1, and what
#           build_minigraph_cactus.sh requires
# Usage:    bash scripts/build_rice_pangenome_cactus.sh [outdir]
#           MC_ROOT=...  where cactus's outputs go (default outdir/cactus)
#           CACTUS_SIF=... reuses an image
#           MEM_GB, CORES: cactus's memory and cores (default 90, 20)
#
# Every stage is skipped when its output exists, so a re-run resumes.

set -euo pipefail

for tool in sha256sum curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPTS=$(cd "$(dirname "$0")" && pwd)
HELPERS=(build_rice_pangenome.sh split_mixed_molecule.py build_minigraph_cactus.sh)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPTS/$h" ] || { curl -fsSL -o "$SCRIPTS/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPTS/$h.part" "$SCRIPTS/$h"; }
done
OUT=$(realpath -m "${1:-rice_pangenome}")

export LC_ALL=C
NAME=rice-agis1-mc
REF=Nipponbare

FETCH_ONLY=1 bash "$SCRIPTS/build_rice_pangenome.sh" "$OUT"
cd "$OUT"

# THE REFERENCE MUST BE FIRST, unsuffixed; the rest follow in the live
# build's seqfile order, which minigraph's construction follows. Each with
# the SHA-256 of the mc/<name>.pansn.fa the live build read.
PANEL="Nipponbare fdd2e0129ba65c9af33861b20cc7a16223745ed5af4a6134d4d1477e04aa90ad
9311 32a081a8d37a2d44233308dce9f3436013f1f3315a62f8cb5d9999e1a159ed4d
Balatinaw ba953160a3e35091ab6ce8e30b7a3085e35bf3c269b07052d92a950a717ed842
Balilla 659d47454015b86a1156a4c3b731f6b0966b36bf67bc5bc224edddeebd5baa42
Cempo-Abang a64b7d9c5374a042fc72294a2de9e5cfb675893ad41295e9b2e6ee1b37687ea8
Cempo-Ireng 733c60038dd90b5ce004531dc6c5c18c40db84ee20971b389a9dac2b98a1497c
Changxianggeng1813 9bab67fbd795e6df27e08f9cc4c687f09d78a9048830e8d68d36bb86d5ff72d1
CW06 1ad349c18aae8840f8a958ac49247d7084f20c3dc667c142b3c36e8c1e12b041
CW09 6096c5b042c32e17eaa3bc46b2551d753a44906926f6682a6fcbb54fe7e0a43d
CW15 8246d642f909db2a8477582a21c9b1205b18a80b5f82e8dafb777f5da9391ba5
CX20 3cdc3adeb8e689c5a72f8da669b3a34de8d497010b171592ab35f649cee034fa
FNA 5aec764452431d03c830e94759ca7d8afeccd96ae8165a16c031cc82e77ee416
IR64 0d7a2f66d0e47281219462076bfc99c91816b4c80829355b59af0351f77f91a3
J4155S be77425046941ca1a449d5f3eae66a02dcf6984f27ae2557e24ddd847185de9a
Kasalath fe0efb1ac8f8366d2693494d091061ed30238a2445b5ad6972fe39de2663339c
Moroberekan ea552f42017378aec7f0af42b3f0c48a57256fe43551205e2a3934ed4fe612f3
NJ11 dcd2e88ad5dbc0b88f4904aed11c33218da7cf3206b3dc234ad383e1dc626f99
PI653432 afeed57beb86db7235788942e3e1562527c901138e73582b18ff39e1e9020a5e
Pulut-Hitam-2 8d57cde4f681fd7c75d127f51ca51403c302521a4ea0a49fa2ba91d3c1fe7c02
SL001 3792156de4e794cf8c2b7ea4ad7c8a058a66eda24bb9da04cbaaec48dd38b89b
SL010 09da7ee47b1d446ffb9541213b03936646ec562161d8f489c959552be78fb477
SL019 8921ca9b34fb9321bbc9ca91efe7ea6c07932389eb4378193a1f3cbf2cc7bd28
SL022 1ae3ac8c5a5f2dcf30c9d6043b544989e2e3882603abbc197bd232882a3f662e
SL028 ed48ccbbbd8ce5a12184aa7387fed00f65364196ef132437b9e2176fe7f5ee3e
SL032 9422b75a6291f2688da0d8cd370e62037f3f88784388b43b7189a9191739ced1
SL039 a3980f46de9c65a2fe8845b2fd57d8f1624303f939101d6f7a45c367bb30b992
SL044 e17127369eb682d6cf30c662302eb4c0b59dde9f8496a4b5ac31a559e7c66fd3
SL084 e5d34f7bdbecd5975fa0a09d2ad4140202a6816ba55851e01b67dba85873a502
SL102 5fc03d2f1f897b14c0714c3b181c79d8357268409961f629d7c7152668ad71bc
SL120 d5a3049511e5761ed9a157ad0b8a95d6ce96a292440899724412199014462634
SL121 b260e7b15caa468d02f12a6928c8aeff123f15e927fb0747b38e7a352f31e17c
SL126 4b5224e8858d77edc84da71ae7d61fb6ab20b064df46387f8ac2ff6c527c9a49
SL127 a2cacc3c1163034dec7507cc04c9fccdc2fbae9d883ee5d34eb144e4c79b65d2
SL129 e72fab78472d152ffc0d61bf6290aff13114ba6c1f95ee30dc973776ead70771
SL133 99f35366c3df1f768fb2449b02b84d681b36466db1d38574db73a5e0b2cb55eb
SL167 cef50f9ee9ebc2ef05e2b940fcb59eca4d390881f3a40a996647fefe93af2b20
SL177 25017ff6c5c333d127216ae6fadfccdd6a9533fd45128537ad9dee7e78024163
SL187 bb95f062c55de66ad944871d67eff6d7ce1cfca4dd01285e5c64d9f79861008d
SL190 9b5f4e5a336d9dc0d1cac4af6cf423ff1f313397afee934c0b2273a83988aaf6
SL202 aee500739685605400739abcd9435669ebb86fb2c252f57f5fc1d7145cb6f5d8
SL203 999b7ae2cbc287899ddf86d8acc36c210c91e38757798646a0c172e2766688a8
T197 120ae8e2dedaea4aea7bc6534d9dd12a2ca5290069d7a0616b85dbbad010f39d
Udai21 c0598b89c51118c58bf9daf4425ad0d513fcce463ad554409255842f71a4b99e
Wuyunjing8 f9f1244805694a7bb93a88f31dcc977e730c786f9d63f67e6b2c301567c88c84
XL628S dd62509a6fa9f92b18b8b2883208788b5688553c08fe7ee48ed2a368380be6b9
YZ-2 c9c0856ed24c1ffc3b657698f328deb42162cc57e0eaacbd752b60422ac93049
Zag 4ecf743a55051b1bff92edc588fe532235b20728f6477d91a101e13035014428
ZH8015 f1727669a1d3bab782a4b74ff423b3869220b05817c77120612266807765ae2b"

: >seqfile.cactus.txt
while read -r name sha; do
  f=mc/$name.pansn.fa
  [ "$(sha256sum <"$f" | cut -d' ' -f1)" = "$sha" ] || {
    echo "refusing: $f is not the one the live build used" >&2
    exit 1
  }
  printf '%s\t%s\n' "$([ "$name" = "$REF" ] && echo "$name" || echo "$name.1")" "$OUT/$f" >>seqfile.cactus.txt
done <<<"$PANEL"

export MC_ROOT=${MC_ROOT:-$OUT/cactus}
bash "$SCRIPTS/build_minigraph_cactus.sh" "$NAME" "$REF" seqfile.cactus.txt \
  "$(printf 'chr%s ' {1..12})" "${MEM_GB:-90}" "${CORES:-20}"

cd "$MC_ROOT/$NAME/publish"
sha256sum "$NAME".* | grep -v checksums | tee "$NAME.checksums.sha256"
cat <<NOTES

Publish $PWD under demos/rice_pangenome/, data before each index, never a
bare \`aws s3 cp\` over an existing object: the bucket has no versioning.
demos/rice_pangenome/$NAME.README.txt in GMOD/jbrowse-components states one
build's dates, clipping and timings; publish it by hand once it describes
these files. Then jb2hubs' website/pangenome-config/buildRiceSvCallset.sh
rebuilds the page's callset from the wave VCF.
NOTES
