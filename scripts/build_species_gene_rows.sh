#!/usr/bin/env bash
#
# The demos behind website/docs/tutorials/pangenome_{mouse,dog,arabidopsis,fly}.md:
# one or two loci per species, each a stack of assemblies aligned row to row and
# drawn with the genes found in each row's own sequence.
#
# assembly_gene_rows.py, the script the fly page gives its reader, finds, counts
# and draws the genes. This fetches each assembly's stretch, names the rows to
# draw, and joins the loci of a species into one config. It also prints the genes
# in every assembly of the panel, which is where the pages' counts come from.
#
# Inputs: each stretch from GenBank, by the accession and range that
# assembly_gene_rows.tsv lists (found by running assembly_gene_rows.py on the
# whole assemblies of the species' graph build); for Arabidopsis, whose
# assemblies are not in GenBank, from rps5.fa.gz, cut from the 1001 Genomes data
# centre's; and the reference's genes at jbrowse.org.
#
# Requires: python3, samtools and minimap2
# Usage:    bash build_species_gene_rows.sh mouse|dog|arabidopsis|fly [outdir]
#
# The files of demos/gene_rows/<species> come from this script. To publish them:
#   scripts/deploy-demo.sh demos/gene_rows/mouse gene_rows/mouse

set -euo pipefail

SPECIES="${1:?usage: build_species_gene_rows.sh mouse|dog|arabidopsis|fly [outdir]}"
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
HELPERS=(hprc_gene_rows.py assembly_gene_rows.py assembly_gene_rows.tsv)
for h in "${HELPERS[@]}"; do
  [ -f "$HERE/$h" ] || { curl -fsSL -o "$HERE/$h.part" "$RAW/$h" && mv "$HERE/$h.part" "$HERE/$h"; }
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
  sed "1s/.*/>$2 CDS=$3/" "build/$1.fa" >"build/$2.fa"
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

# Prints the genes in every assembly, then draws the rows named. A transcript, unless
# empty, is looked for in place of the annotated one.
locus() { # <locus> <reference> <region to list> <region to draw> <transcript> <row...>
  local name="$1" reference="$2" listed="$3" drawn="$4" transcript="$5" dir="build/$1.slices"
  shift 5
  echo "== $name"
  local all=() rows=()
  for f in "$dir"/*.fa; do
    [ "$f" = "$dir/$reference.fa" ] || all+=("$f")
  done
  for r in "$@"; do rows+=("$dir/$r.fa"); done
  # 90%, since RFL1 beside a lost RPS5 matches TAIR10's at 96 to 97%
  python3 "$HERE/assembly_gene_rows.py" "$listed" "${all[@]}" --list \
    --reference "$dir/$reference.fa" --genes build/genes.gff.gz --identity 0.9 \
    --transcripts "$transcript" --out "build/$name.list"
  python3 "$HERE/assembly_gene_rows.py" "$drawn" "${rows[@]}" \
    --reference "$dir/$reference.fa" --genes build/genes.gff.gz --identity 0.9 \
    --transcripts "$transcript" --out "build/$name"
}

mkdir -p build
case "$SPECIES" in
  mouse)
    fetch https://jbrowse.org/ucsc/mm39/ncbiRefSeq.gff.gz build/genes.gff.gz
    # mm39's annotation has Nnt only as C57BL/6J makes it, five exons short
    transcript NM_008710.3 Nnt 162-3422
    slices nnt mm39
    slices myo5a mm39
    locus nnt mm39 chr13:119,462,000-119,556,000 chr13:119,462,000-119,556,000 \
      build/Nnt.fa C57BL_6J_T2T C57BL_6NJ CAST_EiJ
    locus myo5a mm39 chr9:75,078,000-75,118,000 chr9:75,078,000-75,118,000 \
      "" DBA_2J C57BL_6NJ CAST_EiJ
    ;;
  dog)
    fetch https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz build/genes.gff.gz
    # the gene the retrogenes were copied from is at chr18:48.87 Mb
    transcript XM_038562502.1 FGF4 1-621
    for l in amy2b fgf4_18 fgf4_12; do slices $l canFam4; done
    locus amy2b canFam4 chr6:47,355,000-47,410,000 chr6:47,365,000-47,402,000 \
      "" Wolf_GW.1 Basenji_China.1 Beagle_D2023-6-2.1 Alfie.1
    locus fgf4_18 canFam4 chr18:20,719,000-20,729,000 chr18:20,719,000-20,729,000 \
      build/FGF4.fa Cairn_CA611.1 Alfie.1
    locus fgf4_12 canFam4 chr12:33,929,000-33,940,000 chr12:33,929,000-33,940,000 \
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
    locus rps5 TAIR10 Chr1:4,136,000-4,153,000 Chr1:4,136,000-4,153,000 \
      "" KBS-Mac-74 TueWa1-2 Nyl-7 Col-0.6909
    ;;
  fly)
    fetch https://jbrowse.org/ucsc/dm6/ncbiRefSeq.gff.gz build/genes.gff.gz
    slices cyp28d1 dm6
    locus cyp28d1 dm6 chr2L:5,197,000-5,222,000 chr2L:5,197,000-5,222,000 \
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
                    'mm39': 'mm39, a C57BL/6J mouse',
                    'C57BL_6J_T2T': 'C57BL/6J, assembled again',
                    'C57BL_6NJ': 'C57BL/6NJ',
                    'CAST_EiJ': 'CAST/EiJ, wild-derived',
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
            'amy2b': {
                'name': 'AMY2B',
                'labels': {
                    'canFam4': 'canFam4, German Shepherd',
                    'Wolf_GW.1': 'Greenland wolf',
                    'Basenji_China.1': 'Basenji',
                    'Beagle_D2023-6-2.1': 'Beagle',
                    'Alfie.1': 'Labrador Alfie',
                },
                'color': {'AMY2B': '#d62728'},
            },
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
                    'TAIR10': 'TAIR10',
                    'KBS-Mac-74': 'KBS-Mac-74',
                    'TueWa1-2': 'TueWa1-2',
                    'Nyl-7': 'Nyl-7',
                    'Col-0.6909': 'Col-0, assembled again',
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
                    'dm6': 'dm6',
                    'KSA2': 'Founder A4',
                    'RVC3_B4': 'Founder B4',
                    'Canton-S_A1': 'Founder A1',
                    'BOG1_A2': 'Founder A2',
                    'BER1_B1': 'Founder B1',
                },
                'color': {'Cyp28d1': '#d62728', 'Cyp28d2': '#1f77b4'},
            },
        },
    },
}
look = SPECIES[sys.argv[1]]
reference, rename = look['assembly'], look.get('rename', {})

assemblies, genes, rows = {}, set(), []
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
    track['trackId'] = f'{locus}_rows'
    track['name'] = f"{shown['name']}, one assembly per row"
    track['adapter']['uri'] = f'{locus}.paf'
    display = track['displays'][0]
    display['displayId'] = f'{locus}_rows-MultiWaySyntenyDisplay'
    display['rows']['labels'] = shown['labels']
    display['encoding']['color']['scale'] = {
        'domain': list(shown['color']),
        'range': list(shown['color'].values()),
        'unknown': GREY,
    }
    rows.append((track, config['defaultSession']['views'][0]['loc']))
    print(track['trackId'], rows[-1][1])

# the reference's whole genome, in place of the contigs drawn
assemblies[reference] = {'name': reference, 'uri': look['uri']}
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
