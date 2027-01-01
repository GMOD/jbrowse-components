#!/usr/bin/env bash
#
# The demos behind website/docs/tutorials/pangenome_{mouse,dog,arabidopsis,fly}.md
# and the first figure of pangenome_tomato.md:
# one or two loci per species, each a stack of assemblies aligned row to row and
# drawn with the genes found in each row's own sequence.
#
# assembly_gene_rows.py, the script the fly page gives its reader, finds, counts
# and draws the genes, and amy2b_rows.py draws the dog's AMY2B, whose copies stand
# in a row. This fetches each assembly's stretch, names the rows to draw, and joins
# the loci of a species into one config. It also prints the genes in every assembly
# of the panel, which is where the pages' counts come from.
#
# Inputs: each stretch from GenBank, by the accession and range that
# assembly_gene_rows.tsv lists (found by running assembly_gene_rows.py on the
# whole assemblies of the species' graph build); for Arabidopsis, whose
# assemblies are not in GenBank, from rps5.fa.gz, cut from the 1001 Genomes data
# centre's; and the reference's genes at jbrowse.org, or for tomato, whose top row
# is a wild assembly nobody has annotated here, RefSeq's Micro-Tom transcripts and
# the repeats build_tomato_fw32_lanes.sh found.
#
# Requires: python3, samtools and minimap2
# Usage:    bash build_species_gene_rows.sh mouse|dog|arabidopsis|fly|tomato [outdir]
#
# The files of demos/gene_rows/<species> come from this script. To publish them:
#   scripts/deploy-demo.sh demos/gene_rows/mouse gene_rows/mouse

set -euo pipefail

SPECIES="${1:?usage: build_species_gene_rows.sh mouse|dog|arabidopsis|fly|tomato [outdir]}"
OUT="${2:-${SPECIES}_gene_rows}"

for tool in curl python3 samtools minimap2; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAW=https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts
# Downloaded on its own this fetches its helpers beside itself; in a checkout
# they are already there.
HELPERS=(hprc_gene_rows.py assembly_gene_rows.py assembly_gene_rows.tsv amy2b_rows.py)
for h in "${HELPERS[@]}"; do
  [ -f "$HERE/$h" ] || { curl -fsSL -o "$HERE/$h.part" "$RAW/$h"; mv "$HERE/$h.part" "$HERE/$h"; }
done

mkdir -p "$OUT"
cd "$OUT"
EFETCH='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&rettype=fasta&retmode=text'

fetch() { # <url> <file>
  [ -s "$2" ] || { curl -fsSL --retry 5 --retry-delay 3 -o "$2.part" "$1" && mv "$2.part" "$2"; }
}

# A transcript, for a gene the reference's own annotation lacks here. Its header
# gives the coding stretch, as GenBank's record does.
transcript() { # <accession> <gene> <first-last>
  fetch "$EFETCH&id=$1" "build/$1.fa"
  # without its poly(A) tail, which can align to a run of A's far from the gene
  { echo ">$2 CDS=$3"; tail -n +2 "build/$1.fa" | tr -d '\n' | sed -E 's/A{8,}$//'; echo; } >"build/$2.fa"
}

# Every assembly's stretch of a locus, one FASTA each
slices() { # <locus> <reference>
  mkdir -p "build/$1.slices"
  awk -v locus="$1" '$1 == locus' "$HERE/assembly_gene_rows.tsv" |
    while read -r _ name accession contig length start end strand; do
      # Each contig goes by its accession, since one genes.bed holds the genes of
      # every assembly; the reference's by the name its annotation has.
      [ "$name" = "$2" ] || contig=$accession
      local file="build/$1.slices/$name.fa" side=1 place="$contig:$start-$end"
      # one that runs the other way is read, and numbered, from its other end
      [ "$strand" = + ] || {
        side=2
        place="${contig}_reversed:$((length - end + 1))-$((length - start + 1))"
      }
      [ -s "$file" ] && continue
      fetch "$EFETCH&id=$accession&seq_start=$start&seq_stop=$end&strand=$side" "$file.gb"
      sed "1s/.*/>$place length=$length/" "$file.gb" >"$file" && rm "$file.gb"
      # NCBI allows three requests a second
      sleep 0.4
    done
}

# Prints the genes in every assembly. A transcript, unless empty, is looked for in
# place of the annotated one.
count() { # <locus> <reference> <region> <transcript>
  local name="$1" reference="$2" region="$3" transcript="$4" dir="build/$1.slices" all=() genes=()
  echo "== $name"
  for f in "$dir"/*.fa; do
    [ "$f" = "$dir/$reference.fa" ] || all+=("$f")
  done
  [ ! -s build/genes.gff.gz ] || genes=(--genes build/genes.gff.gz)
  # 90%, since RFL1 beside a lost RPS5 matches TAIR10's at 96 to 97%
  python3 "$HERE/assembly_gene_rows.py" "$region" "${all[@]}" --list \
    --reference "$dir/$reference.fa" "${genes[@]}" --identity 0.9 \
    --transcripts "$transcript" --out "build/$name.list"
}

# Counts the genes in every assembly, then draws the rows named
locus() { # <locus> <reference> <region> <transcript> <row...>
  local name="$1" reference="$2" drawn="$3" transcript="$4" dir="build/$1.slices" rows=() genes=()
  count "$@"
  shift 4
  for r in "$@"; do rows+=("$dir/$r.fa"); done
  [ ! -s build/genes.gff.gz ] || genes=(--genes build/genes.gff.gz)
  python3 "$HERE/assembly_gene_rows.py" "$drawn" "${rows[@]}" \
    --reference "$dir/$reference.fa" "${genes[@]}" --identity 0.9 "${ROWS_OPTIONS[@]}" \
    --transcripts "$transcript" --out "build/$name"
}

mkdir -p build
ROWS_OPTIONS=()
case "$SPECIES" in
  mouse)
    fetch https://jbrowse.org/ucsc/mm39/ncbiRefSeq.gff.gz build/genes.gff.gz
    # mm39's annotation has Nnt only as C57BL/6J makes it, five exons short
    transcript NM_008710.3 Nnt 162-3422
    slices nnt mm39
    slices myo5a mm39
    locus nnt mm39 chr13:119,462,000-119,556,000 \
      build/Nnt.fa C57BL_6J_T2T C57BL_6NJ CAST_EiJ
    locus myo5a mm39 chr9:75,078,000-75,118,000 \
      "" DBA_2J C57BL_6NJ CAST_EiJ
    ;;
  dog)
    fetch https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz build/genes.gff.gz
    # the gene the retrogenes were copied from is at chr18:48.87 Mb
    transcript XM_038562502.1 FGF4 1-621
    for l in amy2b fgf4_18 fgf4_12; do slices $l canFam4; done
    count amy2b canFam4 chr6:47,355,000-47,410,000 ""
    python3 "$HERE/amy2b_rows.py" build/amy2b.slices build/amy2b
    locus fgf4_18 canFam4 chr18:20,719,000-20,729,000 \
      build/FGF4.fa Cairn_CA611.1 Alfie.1
    locus fgf4_12 canFam4 chr12:33,929,000-33,940,000 \
      build/FGF4.fa Beagle_D2023-6-2.1 Alfie.1
    ;;
  arabidopsis)
    fetch https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz build/genes.gff.gz
    [ -s rps5.fa.gz ] || fetch https://jbrowse.org/demos/gene_rows/arabidopsis/rps5.fa.gz rps5.fa.gz
    mkdir -p build/rps5.slices
    # records are named ACCESSION#CONTIG:START-END
    gzip -dc rps5.fa.gz | awk '/^>/ {
        split(substr($1, 2), name, "#"); file = "build/rps5.slices/" name[1] ".fa"
        print ">" name[2], $2 >file; next
      } { print >file }'
    locus rps5 TAIR10 Chr1:4,136,000-4,153,000 \
      "" KBS-Mac-74 TueWa1-2 Nyl-7 Col-0.6909
    ;;
  tomato)
    # RefSeq's names, but for the P450 the tutorial takes to be SlKLUH
    : >build/tomato.fa
    while read -r accession gene coding; do
      transcript "$accession" "$gene" "$coding"
      cat "build/$gene.fa" >>build/tomato.fa
      sleep 0.4
    done <<'TSV'
XM_004236019.5 LOC101259823 133-1509
XM_004236018.5 LOC101259522 244-1812
NM_001347340.1 LOC101259227 135-875
XM_004236016.5 SlKLUH 116-1666
NM_001324295.1 ABCB21 238-2154
XM_004236015.5 LOC101258639 308-1936
XM_004236013.4 LOC101257849 267-602
XM_004236011.5 LOC101257552 863-2227
TSV
    slices fw32 pimpinellifolium_LA2093
    # the repeat is 50 kb, so a ribbon that ends at a gap past 10 kb ends at a copy
    ROWS_OPTIONS=(--preset asm20 --gap 10000)
    locus fw32 pimpinellifolium_LA2093 chr3:60,581,000-60,663,000 \
      build/tomato.fa cerasiforme_BGV006768 TS-60 M82
    # the repeats, named by chromosome there and by accession here
    : >units.bed
    for row in pimpinellifolium_LA2093:chr3 cerasiforme_BGV006768:CM047143.1 \
      TS-60:CM175033.1 M82_GCA_057925105:CM175045.1; do
      fetch "https://jbrowse.org/demos/tomato/multiway/${row%:*}.copies.bed" "build/${row%:*}.copies.bed"
      # 200 bp off each end, so neighboring bars do not touch
      awk -v OFS='\t' -v contig="${row#*:}" '{ $1 = contig; $2 += 200; $3 -= 200 } 1' FS='\t' \
        "build/${row%:*}.copies.bed" >>units.bed
    done
    ;;
  fly)
    fetch https://jbrowse.org/ucsc/dm6/ncbiRefSeq.gff.gz build/genes.gff.gz
    slices cyp28d1 dm6
    locus cyp28d1 dm6 chr2L:5,197,000-5,222,000 \
      "" KSA2 RVC3_B4 Canton-S_A1 BOG1_A2 BER1_B1
    ;;
  *)
    echo "error: no species '$SPECIES'" >&2
    exit 1
    ;;
esac

echo "== config.json"
python3 - "$SPECIES" <<'PY'
import json
import sys

GREY = '#9a9a9a'
SPECIES = {
    'mouse': {
        'assembly': 'mm39',
        'aliases': ['GRCm39'],
        'uri': 'https://jbrowse.org/ucsc/mm39/mm39.chrom.sizes',
        'loci': {
            'nnt': {
                'name': 'Nnt',
                'labels': {
                    'mm39': 'mm39, a C57BL/6J mouse: 16 coding exons',
                    'C57BL_6J_T2T': 'C57BL/6J, assembled again: 16 coding exons',
                    'C57BL_6NJ': 'C57BL/6NJ: 21 coding exons',
                    'CAST_EiJ': 'CAST/EiJ, wild-derived: 21 coding exons',
                },
                'color': {'Nnt': '#d62728'},
            },
            'myo5a': {
                'name': 'Myo5a',
                'labels': {
                    'mm39': 'mm39, a C57BL/6J mouse',
                    'DBA_2J': 'DBA/2J, dilute coat',
                    'C57BL_6NJ': 'C57BL/6NJ',
                    'CAST_EiJ': 'CAST/EiJ, wild-derived',
                },
                'color': {'Myo5a': '#1f77b4'},
            },
        },
    },
    'dog': {
        'assembly': 'canFam4',
        'aliases': ['UU_Cfam_GSD_1.0'],
        'uri': 'https://jbrowse.org/ucsc/canFam4/canFam4.chrom.sizes',
        'rename': {'LOC607460': 'AMY2B'},
        'loci': {
            # amy2b_rows.py names and colors its own
            'amy2b': {},
            'fgf4_18': {
                'name': 'FGF4 on chromosome 18',
                'labels': {
                    'canFam4': 'canFam4, German Shepherd',
                    'Cairn_CA611.1': 'Cairn terrier',
                    'Alfie.1': 'Labrador Alfie',
                },
                'color': {'FGF4': '#d62728'},
            },
            'fgf4_12': {
                'name': 'FGF4 on chromosome 12',
                'labels': {
                    'canFam4': 'canFam4, German Shepherd',
                    'Beagle_D2023-6-2.1': 'Beagle',
                    'Alfie.1': 'Labrador Alfie',
                },
                'color': {'FGF4': '#d62728'},
            },
        },
    },
    'arabidopsis': {
        'assembly': 'TAIR10',
        'aliases': [],
        'uri': 'https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.fa.gz',
        'loci': {
            'rps5': {
                'name': 'RPS5',
                'labels': {
                    'TAIR10': 'TAIR10: has RPS5',
                    'KBS-Mac-74': 'KBS-Mac-74: no RPS5',
                    'TueWa1-2': 'TueWa1-2: has RPS5',
                    'Nyl-7': 'Nyl-7: no RPS5',
                    'Col-0.6909': 'Col-0, assembled again: has RPS5',
                },
                'color': {'RPS5': '#d62728', 'RFL1': '#1f77b4'},
            },
        },
    },
    'fly': {
        'assembly': 'dm6',
        'aliases': [],
        'uri': 'https://jbrowse.org/ucsc/dm6/dm6.chrom.sizes',
        'loci': {
            'cyp28d1': {
                'name': 'Cyp28d1',
                'labels': {
                    'dm6': 'dm6: one copy of each gene',
                    'KSA2': 'Founder A4: second Cyp28d1',
                    'RVC3_B4': 'Founder B4: second Cyp28d1 and part of a second Cyp28d2',
                    'Canton-S_A1': 'Founder A1: as B4, with a transposon in the second Cyp28d1',
                    'BOG1_A2': 'Founder A2: both genes twice',
                    'BER1_B1': 'Founder B1: both genes three times',
                },
                'color': {'Cyp28d1': '#d62728', 'Cyp28d2': '#1f77b4'},
            },
        },
    },
    'tomato': {
        'assembly': 'pimpinellifolium_LA2093',
        'display': 'Wild tomato (S. pimpinellifolium LA2093)',
        'aliases': [],
        'uri': 'https://jbrowse.org/demos/tomato/multiway/pimpinellifolium_LA2093.chrom.sizes',
        'loci': {
            'fw32': {
                'name': 'SlKLUH at fw3.2',
                'labels': {
                    'pimpinellifolium_LA2093': 'Wild tomato LA2093: 1 copy',
                    'cerasiforme_BGV006768': 'Cherry tomato BGV006768: 1 copy',
                    'TS-60': 'New Yorker, big-fruited: 2 copies',
                    'M82': 'M82, big-fruited: 3 copies',
                },
                'color': {'SlKLUH': '#d62728'},
                'repeats': 'The 50 kb repeat',
            },
        },
    },
}
look = SPECIES[sys.argv[1]]
reference, rename = look['assembly'], look.get('rename', {})

assemblies, genes, rows, repeats = {}, set(), [], []
for locus, shown in look['loci'].items():
    config = json.load(open(f'build/{locus}/config.json'))
    for assembly in config['assemblies']:
        known = assemblies.setdefault(assembly['name'], assembly)
        # an assembly drawn at two loci lists the contig of each
        contigs = known['sequence']['adapter']['features']
        contigs += [c for c in assembly['sequence']['adapter']['features'] if c not in contigs]
    for assembly in config['assemblies']:
        for line in open(f"build/{locus}/{assembly['name']}.genes.bed"):
            gene = line.rstrip('\n').split('\t')
            gene[3] = rename.get(gene[3], gene[3])
            genes.add(tuple(gene))
    open(f'{locus}.paf', 'w').write(open(f'build/{locus}/ribbons.paf').read())

    track = next(t for t in config['tracks'] if t['type'] == 'SyntenyTrack')
    track['adapter']['uri'] = f'{locus}.paf'
    if shown:
        track['trackId'] = f'{locus}_rows'
        track['name'] = f"{shown['name']}, one assembly per row"
        display = track['displays'][0]
        display['displayId'] = f'{locus}_rows-MultiWaySyntenyDisplay'
        display['rows']['labels'] = shown['labels']
        display['encoding']['color']['scale'] = {
            'domain': list(shown['color']),
            'range': list(shown['color'].values()),
            'unknown': GREY,
        }
        if 'repeats' in shown:
            display['laneTracks'] = [
                {
                    'name': '',
                    'tracks': ['units_{assembly}'],
                    'height': 8,
                    'marks': [{'mark': 'rect', 'encoding': {'color': {'value': '#f2a93b'}}}],
                }
            ]
            repeats += [
                {
                    'type': 'FeatureTrack',
                    'trackId': f"units_{assembly['name']}",
                    'name': f"{shown['repeats']} ({assembly['name']})",
                    'assemblyNames': [assembly['name']],
                    'adapter': {'type': 'BedAdapter', 'uri': 'units.bed'},
                }
                for assembly in config['assemblies']
            ]
    else:
        repeats += [t for t in config['tracks'] if t['trackId'].startswith('units_')]
        open('units.bed', 'w').write(open(f'build/{locus}/units.bed').read())
    rows.append((track, config['defaultSession']['views'][0]['loc']))
    print(track['trackId'], rows[-1][1])

# the reference's whole genome, in place of the contigs drawn
assemblies[reference] = {'name': reference, 'uri': look['uri']}
if 'display' in look:
    assemblies[reference]['displayName'] = look['display']
if look['aliases']:
    assemblies[reference]['aliases'] = look['aliases']

with open('genes.bed', 'w') as fh:
    for gene in sorted(genes, key=lambda g: (g[0], int(g[1]), int(g[2]))):
        fh.write('\t'.join(gene) + '\n')

first, loc = rows[0]
with open('config.json', 'w') as fh:
    json.dump(
        {
            '$schema': 'https://jbrowse.org/jb2/schema/v5/config.json',
            'assemblies': list(assemblies.values()),
            'tracks': [
                *(track for track, _ in rows),
                *(
                    {
                        'type': 'FeatureTrack',
                        'trackId': f'genes_{name}',
                        'name': f'Genes ({name})',
                        'assemblyNames': [name],
                        'adapter': {'type': 'BedAdapter', 'uri': 'genes.bed'},
                    }
                    for name in assemblies
                ),
                *repeats,
            ],
            'defaultSession': {
                'name': first['name'],
                'views': [
                    {
                        'type': 'LinearGenomeView',
                        'assembly': reference,
                        'loc': loc,
                        'tracks': [first['trackId']],
                    }
                ],
            },
        },
        fh,
        indent=2,
        ensure_ascii=False,
    )
    fh.write('\n')
PY

echo "Wrote $(pwd): config.json, genes.bed and a .paf per locus"
