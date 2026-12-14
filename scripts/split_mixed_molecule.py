#!/usr/bin/env python3
"""Split an assembled molecule where it switches reference chromosome, or name
an assembly's chromosomes after the reference chromosomes they align to.

Usage: split_mixed_molecule.py split PAF FASTA TABLE
       split_mixed_molecule.py rename PAF TABLE

PAF aligns the query to the whole reference, e.g.
`minimap2 -x asm5 dm6.pansn.fa A4_HiFi.chr3.fa`. Minigraph-Cactus assigns each
contig to one reference chromosome, so a molecule holding two (chromosome 3 as
one piece where the reference has arms 3L and 3R, a translocation, an insertion
from another chromosome) loses all but one.

The backbone is the primary alignments with at least MIN_MATCHES matching
bases, which leaves out transposon and satellite hits.

split: FASTA holds the one molecule, named sample#hap#contig. Consecutive
backbone blocks on one reference chromosome form a run, whatever their strand,
and a run under MIN_RUN matching bases is dropped, so a stray duplicate does
not split anything. Each boundary between runs is cut in the middle of the
longest stretch no alignment touches between them. Orientation is kept as it
is. A molecule that comes out as one piece is refused: it needs no split.
A piece is named after the reference chromosome it aligns to:
  - the molecule's own name
  - that chromosome's name when it is an arm of the molecule's, the molecule's
    name and a letter (chr3 -> chr3L, but not chr1 -> chr10)
  - <chromosome>_in_<molecule> otherwise (chr2L_in_chr4)
and a name that comes back more than once is numbered _1, _2 and so on.
Writes the pieces to stdout as FASTA, and TABLE with one tab-separated line per
piece: name, start, end, reference chromosome, backbone matching bases, the
fraction of that chromosome the piece's backbone spans, and for each piece
after the first, the gap between the backbone runs its start was cut in and
the unaligned stretch inside it.

rename: writes TABLE with one line per query contig: its name, the reference
chromosome with most of its backbone matching bases, and that share.
"""

import re
import sys
from collections import Counter, defaultdict

WRAP = 80
MIN_MATCHES = 10000
MIN_RUN = 100000


def read_fasta(path):
    name, chunks = None, []
    for line in open(path):
        if line.startswith(">"):
            if name is not None:
                sys.exit(f"{path}: more than one sequence")
            name = line[1:].split()[0]
        else:
            chunks.append(line.strip())
    return name, "".join(chunks)


def read_paf(path):
    hits = []
    for line in open(path):
        f = line.rstrip("\n").split("\t")
        hits.append(
            {
                "query": f[0],
                "qs": int(f[2]),
                "qe": int(f[3]),
                "target": f[5].split("#")[-1],
                "tlen": int(f[6]),
                "ts": int(f[7]),
                "te": int(f[8]),
                "matches": int(f[9]),
                "backbone": "tp:A:P" in f[12:] and int(f[11]) >= 20 and int(f[9]) >= MIN_MATCHES,
            }
        )
    return hits


def runs_of(blocks):
    runs = []
    for b in blocks:
        if runs and runs[-1][0]["target"] == b["target"]:
            runs[-1].append(b)
        else:
            runs.append([b])
    return runs


def backbone_runs(hits):
    blocks = sorted((h for h in hits if h["backbone"]), key=lambda b: b["qs"])
    runs = runs_of(blocks)
    while any(sum(b["matches"] for b in r) < MIN_RUN for r in runs) and len(runs) > 1:
        weakest = min(runs, key=lambda r: sum(b["matches"] for b in r))
        runs = runs_of([b for r in runs if r is not weakest for b in r])
    return runs


def longest_free_stretch(hits, start, end):
    free, at = (start, start), start
    for h in sorted(hits, key=lambda h: h["qs"]):
        if h["qs"] > at and min(h["qs"], end) - at > free[1] - free[0]:
            free = (at, min(h["qs"], end))
        at = max(at, h["qe"])
        if at >= end:
            break
    if end - at > free[1] - free[0]:
        free = (at, end)
    return free


def coverage(blocks):
    merged = []
    for s, e in sorted((b["ts"], b["te"]) for b in blocks):
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return sum(e - s for s, e in merged)


def piece_names(molecule, targets):
    arm = re.compile(re.escape(molecule) + "[A-Za-z]")
    names = [
        t if t == molecule or arm.fullmatch(t) else f"{t}_in_{molecule}"
        for t in targets
    ]
    counts, seen = Counter(names), Counter()
    numbered = []
    for n in names:
        seen[n] += 1
        numbered.append(f"{n}_{seen[n]}" if counts[n] > 1 else n)
    return numbered


def wrap(seq):
    return "\n".join(seq[i : i + WRAP] for i in range(0, len(seq), WRAP))


def split(paf, fasta, table):
    name, seq = read_fasta(fasta)
    hits = [h for h in read_paf(paf) if h["query"] == name]
    runs = backbone_runs(hits)
    if len(runs) < 2:
        sys.exit(f"{paf}: {name} aligns to one reference chromosome, so it needs no split")
    cuts, gaps = [], [""]
    for left, right in zip(runs, runs[1:]):
        gap = (max(b["qe"] for b in left), right[0]["qs"])
        free = longest_free_stretch(hits, *gap)
        cuts.append(sum(free) // 2)
        gaps.append(f"{gap[0]}-{gap[1]}\t{free[0]}-{free[1]}")
    bounds = [0] + cuts + [len(seq)]
    prefix, molecule = name[: name.rfind("#") + 1], name[name.rfind("#") + 1 :]
    names = piece_names(molecule, [r[0]["target"] for r in runs])
    with open(table, "w") as out:
        for run, piece, start, end, gap in zip(runs, names, bounds, bounds[1:], gaps):
            print(f">{prefix}{piece}\n{wrap(seq[start:end])}")
            matches = sum(b["matches"] for b in run)
            spanned = round(coverage(run) / run[0]["tlen"], 4)
            print(f"{prefix}{piece}\t{start}\t{end}\t{run[0]['target']}\t{matches}\t{spanned}\t{gap}", file=out)


def rename(paf, table):
    matches = defaultdict(Counter)
    for h in read_paf(paf):
        if h["backbone"]:
            matches[h["query"].split("#")[-1]][h["target"]] += h["matches"]
    with open(table, "w") as out:
        for query, by_target in matches.items():
            target, best = by_target.most_common(1)[0]
            print(f"{query}\t{target}\t{best / sum(by_target.values()):.4f}", file=out)


def main():
    mode, *args = sys.argv[1:]
    if mode == "split":
        split(*args)
    elif mode == "rename":
        rename(*args)
    else:
        sys.exit(f"unknown mode {mode}: split or rename")


if __name__ == "__main__":
    main()
