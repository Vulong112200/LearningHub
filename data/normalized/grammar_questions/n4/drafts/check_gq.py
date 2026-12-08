"""Check an authored N4 grammar question batch: importer rules + duplicate text."""
import json, sys
import pathlib as _pl
ROOT = _pl.Path(__file__).resolve().parents[5]   # repo root (drafts → n4 → grammar_questions → normalized → data → root)
sys.path.insert(0, str(ROOT / "backend"))
from hub.ingestion.knowledge import check_grammar_question, jp_key
R = str(ROOT / "data" / "normalized") + "/"
g = {x["id"] for x in json.load(open(R + "grammar/grammar_n4.json", encoding="utf-8"))["entries"] if x.get("audited")}
kk = {k["kanji"] for f in ("kanji_n5", "kanji_n4") for k in json.load(open(R + f"kanji/{f}.json", encoding="utf-8"))["entries"]}
n5q = {jp_key(q["question_text"]) for q in json.load(open(R + "grammar_questions/grammar_questions.json", encoding="utf-8"))["entries"]}
qs = json.load(open(sys.argv[1], encoding="utf-8"))
qs = qs["entries"] if isinstance(qs, dict) else qs
probs, seen = 0, {}
for q in qs:
    iss = [i for i in check_grammar_question(q, g, kk, n5q) if i[1] in ("error", "warning")]
    k = jp_key(q.get("question_text", ""))
    if k in seen:
        iss.append(("duplicate", "error", f"trùng câu {seen[k]}", None))
    seen[k] = q.get("question_id")
    for c, s, m, _ in iss:
        probs += 1
        print(q.get("question_id"), c, m)
ids = [q.get("question_id") for q in qs]
if len(ids) != len(set(ids)):
    probs += 1; print("duplicate question_id")
print("questions:", len(qs), "problems:", probs)
