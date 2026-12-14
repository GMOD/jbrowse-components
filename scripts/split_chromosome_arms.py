#!/usr/bin/env python3
"""Split one assembled molecule into the reference's two arms.

Usage: split_chromosome_arms.py PAF FASTA LEFT_ARM RIGHT_ARM

PAF aligns the molecule (the one sequence in FASTA) to the reference's
LEFT_ARM and RIGHT_ARM, e.g. `minimap2 -x asm5 dm6.chr3LR.fa A4_HiFi.chr3.fa`.
The molecule is reverse-complemented first when most of its aligned bases sit
on the minus strand. The arms' backbone is the primary alignments with at least
MIN_MATCHES matching bases, which leaves out transposon and satellite hits. The
switch from LEFT_ARM to RIGHT_ARM is the point with the fewest backbone bases
on the wrong side, and the cut is the middle of the longest stretch no
alignment touches between the backbone blocks either side of it: the
centromeric gap.

Writes to stdout two FASTA records named <prefix>LEFT_ARM and <prefix>RIGHT_ARM,
where <prefix> is the molecule's PanSN prefix (sample#hap#). Prints the cut and
each arm's reference coverage to stderr as tab-separated key/value lines.
"""

import sys

COMPLEMENT = str.maketrans("ACGTNacgtn", "TGCANtgcan")
WRAP = 80
MIN_MATCHES = 10000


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
    blocks = []
    for line in open(path):
        f = line.rstrip("\n").split("\t")
        if f[0] == query:
            blocks.append(
                {
                    "qs": int(f[2]),
                    "qe": int(f[3]),
                    "strand": f[4],
                    "target": f[5],
                    "tlen": int(f[6]),
                    "ts": int(f[7]),
                    "te": int(f[8]),
                    "matches": int(f[9]),
                    "backbone": "tp:A:P" in f[12:]
                    and int(f[11]) >= 20
                    and int(f[9]) >= MIN_MATCHES,
                }
            )
    return blocks


def arm_of(target, left, right):
    return left if target.endswith(left) else right if target.endswith(right) else None


def coverage(blocks):
    merged = []
    for s, e in sorted((b["ts"], b["te"]) for b in blocks):
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return sum(e - s for s, e in merged)


def longest_free_stretch(blocks, start, end):
    free, at = (start, start), start
    for b in sorted(blocks, key=lambda b: b["qs"]):
        if b["qs"] > at and min(b["qs"], end) - at > free[1] - free[0]:
            free = (at, min(b["qs"], end))
        at = max(at, b["qe"])
        if at >= end:
            break
    if end - at > free[1] - free[0]:
        free = (at, end)
    return free


def wrap(seq):
    return "\n".join(seq[i : i + WRAP] for i in range(0, len(seq), WRAP))


def main():
    paf, fasta, left, right = sys.argv[1:5]
    name, seq = read_fasta(fasta)
    length = len(seq)
    hits = [b for b in read_paf(paf, name) if arm_of(b["target"], left, right)]
    blocks = [b for b in hits if b["backbone"]]
    if len(blocks) < 2:
        sys.exit(f"{paf}: under two backbone alignments of {name} to {left} or {right}")
    minus = sum(b["matches"] for b in blocks if b["strand"] == "-")
    plus = sum(b["matches"] for b in blocks if b["strand"] == "+")
    flipped = minus > plus
    if flipped:
        seq = seq.translate(COMPLEMENT)[::-1]
        for b in hits:
            b["qs"], b["qe"] = length - b["qe"], length - b["qs"]
    blocks.sort(key=lambda b: b["qs"])
    for b in hits:
        b["arm"] = arm_of(b["target"], left, right)

    def cost(i):
        before = sum(b["matches"] for b in blocks[:i] if b["arm"] == right)
        after = sum(b["matches"] for b in blocks[i:] if b["arm"] == left)
        return before + after

    best = min(range(1, len(blocks)), key=cost)
    gap_start = max(b["qe"] for b in blocks[:best])
    gap_end = blocks[best]["qs"]
    free_start, free_end = longest_free_stretch(hits, gap_start, gap_end)
    cut = (free_start + free_end) // 2

    prefix = name[: name.rfind("#") + 1]
    print(f">{prefix}{left}\n{wrap(seq[:cut])}")
    print(f">{prefix}{right}\n{wrap(seq[cut:])}")

    report = {
        "molecule": name,
        "length": length,
        "flipped": int(flipped),
        "gap_start": gap_start,
        "gap_end": gap_end,
        "free_start": free_start,
        "free_end": free_end,
        "cut": cut,
        "wrong_side_matches": cost(best),
    }
    for arm, lo, hi in ((left, 0, cut), (right, cut, length)):
        on = [b for b in blocks if b["arm"] == arm and lo <= b["qs"] and b["qe"] <= hi]
        tlen = next((b["tlen"] for b in blocks if b["arm"] == arm), 0)
        report[f"{arm}_length"] = hi - lo
        report[f"{arm}_ref_coverage"] = round(coverage(on) / tlen, 4) if tlen else 0
    for k, v in report.items():
        print(f"{k}\t{v}", file=sys.stderr)


main()
