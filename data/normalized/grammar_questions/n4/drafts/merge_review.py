"""Fold solver outputs into ai_review/grammar_questions_n4_review.json and list mismatches.
usage: merge_review.py <merged.json> [redo]   (redo = read solve_redo_* files)"""
import json, sys, pathlib
import pathlib as _pl
ROOT = _pl.Path(__file__).resolve().parents[5]   # repo root (drafts → n4 → grammar_questions → normalized → data → root)
d = pathlib.Path(sys.argv[1]).parent
pre = "redo_" if len(sys.argv) > 2 else ""
qs = {q["question_id"]: q for q in json.load(open(sys.argv[1], encoding="utf-8"))["entries"]}
load = lambda n: json.load(open(d / f"solve_{pre}{n}.json", encoding="utf-8")) if (d / f"solve_{pre}{n}.json").exists() else {}
A = {**load("A1"), **load("A2")}
B = {**load("B1"), **load("B2")}
rp = ROOT / "data/normalized/ai_review/grammar_questions_n4_review.json"
rev = json.load(open(rp, encoding="utf-8")) if rp.exists() else {}
bad = []
for qid in sorted(set(A) | set(B)):
    a, b, q = A.get(qid, {}), B.get(qid, {}), qs[qid]
    rev[qid] = {"solver_a": a.get("answer"), "solver_b": b.get("answer"), "seq_a": a.get("seq"), "seq_b": b.get("seq"),
                "alt_a": a.get("alt") or [], "alt_b": b.get("alt") or [], "issue_a": a.get("issue"), "issue_b": b.get("issue")}
    if not (q["answer"] == a.get("answer") == b.get("answer")) or a.get("alt") or b.get("alt") or a.get("issue") or b.get("issue"):
        bad.append(qid)
        print(qid, "key", q["answer"], "A", a.get("answer"), a.get("alt"), a.get("issue"), "| B", b.get("answer"), b.get("alt"), b.get("issue"))
json.dump(dict(sorted(rev.items())), open(rp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
missing = [q for q in qs if not qs[q].get("excluded") and q not in rev]
print("solved:", len(set(A) | set(B)), "flagged:", len(bad), "unsolved in review:", len(missing))
