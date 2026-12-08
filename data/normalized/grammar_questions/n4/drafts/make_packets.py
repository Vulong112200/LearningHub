"""Stripped blind packets for N4 grammar questions: round A = contiguous halves, round B = odd/even.
usage: make_packets.py <merged.json> [qid ...]   (qids = only these, for re-solves; prefix files with 'redo_')"""
import json, sys
src, only = sys.argv[1], set(sys.argv[2:])
qs = json.load(open(src, encoding="utf-8"))["entries"]
qs = [q for q in qs if not q.get("excluded") and (not only or q["question_id"] in only)]
strip = lambda q: {"id": q["question_id"], "type": "文の文法1 (chọn từ cho （　　）)" if q["mondai_type"] == "grammar_form"
                   else f"文の文法2 (ghép 4 mảnh vào 4 ô, chọn mảnh ở ô ★ = ô {q['star_position']})",
                   "question": q["question_text"], "options": {str(i): o for i, o in enumerate(q["options"], 1)}}
pre = "redo_" if only else ""
out = src.rsplit("/", 1)[0] if "/" in src else "."
h = (len(qs) + 1) // 2
for name, part in ((f"{pre}A1", qs[:h]), (f"{pre}A2", qs[h:]), (f"{pre}B1", qs[0::2]), (f"{pre}B2", qs[1::2])):
    if part:
        json.dump([strip(q) for q in part], open(f"{out}/blind_{name}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(name, len(part))
