#!/usr/bin/env python3
"""Split one assembled molecule where it switches reference chromosome.

Usage: split_mixed_molecule.py PAF FASTA

PAF aligns the molecule (the one sequence in FASTA, named sample#hap#contig)
to the whole reference, e.g. `minimap2 -x asm5 dm6.pansn.fa A4_HiFi.chr3.fa`.
Minigraph-Cactus assigns each contig to one reference chromosome, so a molecule
holding two (chromosome 3 as one piece where the reference has arms 3L and 3R,
a translocation, an insertion from another chromosome) loses all but one.

The backbone is the primary alignments with at least MIN_MATCHES matching
bases, which leaves out transposon and satellite hits. Consecutive backbone
blocks on one reference chromosome form a run, and a run under MIN_RUN
matching bases is dropped, so a stray duplicate does not split anything. Each
boundary between runs is cut in the middle of the longest stretch no alignment
touches between them. Orientation is kept as it is.

A piece is named after the reference chromosome it aligns to:
  - the molecule's own name, numbered _1, _2 when it comes back more than once
  - that chromosome's name when it extends the molecule's (chr3 -> chr3L)
  - <chromosome>_in_<molecule> otherwise (chr2L_in_chr4)

Writes the pieces to stdout as FASTA, and one tab-separated line per piece to
stderr: name, start, end, reference chromosome, backbone matching bases, the
fraction of that chromosome the piece's backbone spans, and for each piece
after the first, the gap between the backbone runs its start was cut in and
the unaligned stretch inside it.
"""

import sys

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


def read_paf(path, query):
    hits = []
    for line in open(path):
        f = line.rstrip("\n").split("\t")
        if f[0] == query:
            hits.append(
                {
                    "qs": int(f[2]),
                    "qe": int(f[3]),
                    "target": f[5].split("#")[-1],
                    "tlen": int(f[6]),
                    "ts": int(f[7]),
                    "te": int(f[8]),
                    "matches": int(f[9]),
                    "backbone": "tp:A:P" in f[12:]
                    and int(f[11]) >= 20
                    and int(f[9]) >= MIN_MATCHES,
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
    own = targets.count(molecule)
    names, seen = [], 0
    for t in targets:
        if t == molecule:
            seen += 1
            names.append(f"{t}_{seen}" if own > 1 else t)
        else:
            names.append(t if t.startswith(molecule) else f"{t}_in_{molecule}")
    return names


def wrap(seq):
    return "\n".join(seq[i : i + WRAP] for i in range(0, len(seq), WRAP))


def main():
    paf, fasta = sys.argv[1:3]
    name, seq = read_fasta(fasta)
    hits = read_paf(paf, name)
    runs = backbone_runs(hits)
    if not runs:
        sys.exit(f"{paf}: no backbone alignment of {name}")
    cuts, gaps = [], [""]
    for left, right in zip(runs, runs[1:]):
        gap = (max(b["qe"] for b in left), right[0]["qs"])
        free = longest_free_stretch(hits, *gap)
        cuts.append(sum(free) // 2)
        gaps.append(f"{gap[0]}-{gap[1]}\t{free[0]}-{free[1]}")
    bounds = [0] + cuts + [len(seq)]
    prefix, molecule = name[: name.rfind("#") + 1], name[name.rfind("#") + 1 :]
    names = piece_names(molecule, [r[0]["target"] for r in runs])
    for run, piece, start, end, gap in zip(runs, names, bounds, bounds[1:], gaps):
        print(f">{prefix}{piece}\n{wrap(seq[start:end])}")
        matches = sum(b["matches"] for b in run)
        spanned = round(coverage(run) / run[0]["tlen"], 4)
        print(f"{prefix}{piece}\t{start}\t{end}\t{run[0]['target']}\t{matches}\t{spanned}\t{gap}", file=sys.stderr)


main()
