# shellcheck shell=bash
# The commands of tutorials/population_cnv.md, on a few individuals' copy number,
# against the bigWigs and the Zarr store the page's tracks load

PANEL=https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv

check_bigwig() {
  # QuicK-mer2's table for the first 2 Mb of two chromosomes: the published
  # bigWig's, with the decoy and EBV rows that est writes
  local bw=$PANEL/PUR/HG00551.qm2.CN.1k.bw chrom
  for chrom in chr2 chr10; do
    bigWigToBedGraph -chrom=$chrom -start=0 -end=2000000 "$bw" $chrom.bedGraph
    printf '>%s\n' $chrom >>GRCh38_BSM.fa
    head -c 2000000 /dev/zero | tr '\0' N | fold -w 60 >>GRCh38_BSM.fa
    echo >>GRCh38_BSM.fa
  done
  { cat chr2.bedGraph chr10.bedGraph
    printf 'chrUn_KN707606v1_decoy\t0\t1000\t2.5\nchrEBV\t0\t1000\t31\n'; } >sample.qm2.CN.1k.bed
  run_fence 'bedGraphToBigWig needs byte order'
  bigWigToBedGraph sample.qm2.CN.1k.bw back.bedGraph
  [ "$(wc -l <back.bedGraph)" -gt 100 ]
  cat chr10.bedGraph chr2.bedGraph | cmp - back.bedGraph
  # the converter's table, over the bigWig just made
  run_fence 'for bw in *.bw'
  printf 'sample\tsample.qm2.CN.1k.bw\n' | cmp - samples.tsv
}

check_store() {
  # one from disk and the rest by URL, as the converter takes both
  curl -fsSO "$PANEL/PUR/HG01177.qm2.CN.1k.bw"
  while read -r name group; do
    local bw=$name.qm2.CN.1k.bw
    [ -f "$bw" ] || bw=$PANEL/$group/$bw
    printf '%s\t%s\t%s\n' "$name" "$group" "$bw"
  done >samples.tsv <<'PEOPLE'
HG01177 PUR
HG00553 PUR
HG01879 ACB
HG00637 PUR
PEOPLE
  run_fence 'npm install @gmod/bbi generic-filehandle2'
  run_fence 'node build_signal_zarr.ts'
  # each person's row, at both levels and in the lowest and highest arrays, is
  # the one in the store the page reads
  python3 - <<'PY'
import array
import gzip
import json
import subprocess

HOSTED = 'https://jbrowse.org/demos/1000g/qm2_cn_1kb.zarr/'


def hosted(path):
    return subprocess.run(['curl', '-fsS', HOSTED + path], check=True, capture_output=True).stdout


def mine(path):
    with open('qm2_cn_1kb.zarr/' + path, 'rb') as fh:
        return fh.read()


def matrix(read):
    return json.loads(read('zarr.json'))['attributes']['jbrowse_signal_matrix']


def row(chunk, index, width):
    return array.array('f', gzip.decompress(chunk))[index * width : (index + 1) * width]


a, b = matrix(mine), matrix(hosted)
assert a['levels'] == b['levels'], 'the stores cover other bins'
compared = 0
for level in a['levels']:
    bins = sum(r['numBins'] for r in level['refs'].values())
    for path in filter(None, [level['path'], level.get('minPath'), level.get('maxPath')]):
        for chunk in range(-(-bins // 256)):
            key = f'{path}/c/0/{chunk}'
            m, h = mine(key), hosted(key)
            for i, sample in enumerate(a['samples']):
                want = row(h, b['samples'].index(sample), 256)
                got = row(m, i, 256)
                assert got.tobytes() == want.tobytes(), (key, sample)
                compared += sum(v == v for v in got)
print(compared, 'bins the same')
assert compared > 4 * 4500
PY
}
