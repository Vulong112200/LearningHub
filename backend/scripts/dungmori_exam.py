"""Dungmori MJT mock exam -> Hub past-exam workflow (ADR-036). Everything it writes is local-only (data/raw/, gitignored).

  build <exam_id>    data/raw/SRC_DM_N5_<id>/rs.html (the learner's own result page, saved by hand or curl)
                     -> exam_<id>.json, img/, mondai.pdf, PAST_EXAM_WORK/EXAM_N5_DM_<id>.json (transcription),
                        keys.json[SRC_DM_N5_<id>] (Dungmori key), user_answers.json (what the learner picked).
                     Listening question text/script is not in the page: fill it from Whisper ASR (YT_BRIEF.md);
                     a rebuild keeps those listening fields.
  attempt <exam_id>  replay user_answers.json into the running Hub as one submitted exam attempt.

Then: 2 blind AI solvers (SOLVE_BRIEF.md) -> scripts/merge_past_exams.py DM_<id> -> hub import -> attempt.
Usage: .venv/Scripts/python -X utf8 scripts/dungmori_exam.py build 1271"""
import html as H
import json, re, sys, urllib.request
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "data" / "raw" / "PAST_EXAM_WORK"
API = "http://127.0.0.1:8000/api"
SECTIONS = [
    ("SEC_01", "言語知識（文字・語彙）", "vocabulary", "V", [
        (1, "kanji_reading", "漢字読み"), (2, "orthography", "表記"), (3, "contextual", "文脈規定"),
        (4, "paraphrase", "言い換え類義")]),
    ("SEC_02", "言語知識（文法）・読解", "grammar_reading", "G", [
        (1, "grammar_form", "文の文法1"), (2, "sentence_composition", "文の文法2"), (3, "text_grammar", "文章の文法"),
        (4, "reading_short", "内容理解（短文）"), (5, "reading_mid", "内容理解（中文）"),
        (6, "information_retrieval", "情報検索")]),
    ("SEC_03", "聴解", "listening", "L", [
        (1, "task_based", "課題理解"), (2, "point_comprehension", "ポイント理解"), (3, "verbal_expression", "発話表現"),
        (4, "quick_response", "即時応答")]),
]
FULLWIDTH = str.maketrans("０１２３４５６７８９", "0123456789")
LISTEN_KEEP = ("question_text", "transcript", "options", "review_notes")


def text(s: str) -> str:
    """Dungmori HTML -> plain text: furigana dropped (as in the other transcriptions), paragraphs kept."""
    s = re.sub(r"<rt>.*?</rt>", "", s or "", flags=re.S)
    s = re.sub(r"<br\s*/?>|</p>|</tr>", "\n", s)
    s = H.unescape(re.sub(r"<[^>]+>", "", s)).replace("\xa0", " ").replace("​", "")
    return "\n".join(line.strip() for line in s.splitlines() if line.strip())


def star(s: str) -> tuple[str, int]:
    """'X____ _____ __★__ _____Y' -> ('X＿＿ ＿＿ ★ ＿＿Y', 3): Hub's ★ notation + 1-based star position."""
    s = re.sub(r"_{2,}", "＿＿", re.sub(r"_+★_+", "★", s))
    return s, 1 + re.sub(r"[^＿★]", "", s.replace("＿＿", "＿")).index("★")


def strip_no(s: str) -> str:
    return re.sub(r"^\s*\d+\s*[.．]\s*", "", s)


def add_image_page(doc, path: Path) -> int:
    pix = pymupdf.Pixmap(str(path))
    page = doc.new_page(width=595, height=595 * pix.height / pix.width)
    page.insert_image(page.rect, filename=str(path))
    return doc.page_count


def add_text_page(doc, lines: list[str]) -> int:
    page = doc.new_page(width=595, height=300)
    page.insert_textbox(pymupdf.Rect(40, 40, 555, 280), "\n".join(lines), fontname="japan", fontsize=14)
    return doc.page_count


def fetch(url: str, dest: Path) -> None:
    if not dest.exists():
        req = urllib.request.Request(url.replace(" ", "%20"), headers={"User-Agent": "Mozilla/5.0"})
        dest.write_bytes(urllib.request.urlopen(req, timeout=60).read())


def build(exam_no: str) -> None:
    src = ROOT / "data" / "raw" / f"SRC_DM_N5_{exam_no}"
    page = (src / "rs.html").read_text(encoding="utf-8")
    dec = json.JSONDecoder()
    qs, rs = (dec.raw_decode(page[page.index(f"var {n} = ") + len(f"var {n} = "):])[0] for n in ("qs", "rs"))
    (src / "exam.json").write_text(json.dumps({"qs": qs, "rs": rs}, ensure_ascii=False, indent=1), encoding="utf-8")
    (src / "img").mkdir(exist_ok=True)
    eid = f"DM_{exam_no}"
    out_path = WORK / f"EXAM_N5_{eid}.json"
    old = {q["question_id"]: q for q in json.loads(out_path.read_text(encoding="utf-8"))["questions"]} \
        if out_path.exists() else {}

    doc = pymupdf.open()
    add_text_page(doc, [f"Dungmori MJT N5  (exam {exam_no})", "",     # built-in CJK font: no Vietnamese diacritics
                        "受験者の結果ページのデータから作成", "個人用・非公開 (ADR-036)"])
    questions, passages, keys, picks = [], [], {"vocabulary": [], "grammar_reading": [], "listening": {}}, {}
    for (sec_id, _, section, letter, _), part, dk in zip(SECTIONS, ("listQuestions1", "listQuestions2", "listQuestions3"),
                                                          ("data_1", "data_2", "data_3")):
        chosen = {int(k): v for k, v in json.loads(rs[dk] or "{}").items()}
        mondai, number, passage, pending_img = 0, 0, None, None
        for q in sorted(qs[part], key=lambda x: x["position"]):
            raw, plain = q["content"], text(q["content"])
            img = re.search(r'<img[^>]+src="([^"]+)"', raw)
            if q["is_content"]:
                m = re.search(r"^問題\s*([0-9０-９]+)", plain, re.M)
                if m:
                    mondai, number = int(m.group(1).translate(FULLWIDTH)), 0
                    passage = None
                    continue
                if section == "listening":
                    continue                                     # backup audio links
                if img:
                    pending_img = img.group(1)
                body = plain if not img else ""
                if re.fullmatch(r"[(（][0-9０-９]+[)）]", body.strip()):   # "(2)" label before its table
                    passage = {"label": body.strip(), "text": ""}
                    continue
                if passage and not passage["text"] and passage.get("label"):
                    passage["text"] = passage.pop("label") + "\n" + body
                else:
                    passage = {"text": body}
                passage["passage_id"] = f"PSG_{eid}_{len(passages) + 1:02d}"
                passages.append(passage)
                continue
            number += 1
            ans = sorted(q["answers"], key=lambda a: a["position"])
            seikai = next(i for i, a in enumerate(ans, 1) if a["is_true"])
            pick = next((i for i, a in enumerate(ans, 1) if a["id"] == chosen.get(q["id"])), None)
            tail = f"L{mondai}_{number}" if section == "listening" else f"{letter}{len(keys[section]) + 1:02d}"
            qid = f"Q_{eid}_{tail}"
            item = {"question_id": qid, "section_id": sec_id, "mondai_no": mondai, "number": number, "source_page": 1,
                    "options": [strip_no(text(a["content"])) for a in ans]}
            if section == "listening":
                keys["listening"].setdefault(str(mondai), []).append(seikai)
                pictures = [o for o in item["options"] if o.strip() in {"1", "2", "3", "4"}] == item["options"]
                if img:
                    p = src / "img" / re.sub(r"[()]", "_", img.group(1).rsplit("/", 1)[1])
                    fetch(img.group(1), p)
                    item["source_page"] = add_image_page(doc, p)
                    item["has_illustration"] = True
                else:
                    item["source_page"] = add_text_page(doc, [f"問題{mondai}　{number}番", "（えは ありません）"])
                    item["has_illustration"] = False
                if pictures and mondai <= 2:
                    item["options_are_pictures"] = True
                elif pictures:
                    item["options_audio_only"] = True
                    item["options"] = [""] * len(item["options"])     # spoken options: filled from ASR
                item.update(question_text="", transcript="")
                item.update({k: old[qid][k] for k in LISTEN_KEEP if k in old.get(qid, {})})
            else:
                keys[section].append(seikai)
                item["number"] = len(keys[section])                  # printed number runs across mondai
                target = re.search(r"<u>(.*?)</u>", raw, re.S)
                if target and section == "vocabulary":
                    item["target"] = text(target.group(1))
                qt = strip_no(plain)
                if "★" in qt:
                    qt, pos = star(qt)
                    item.update(answer_type="sentence_ordering", star_position=pos)
                item["question_text"] = qt or f"［{len(keys[section])}］"     # text_grammar blanks: "14." only
                if passage and mondai >= 3:
                    item["passage_id"] = passage["passage_id"]
                if pending_img and mondai == 6:
                    p = src / "img" / re.sub(r"[()]", "_", pending_img.rsplit("/", 1)[1])
                    fetch(pending_img, p)
                    passage["image_page"] = item["source_page"] = add_image_page(doc, p)
                    passage["text"] = passage["text"] or "（情報検索の表：画像を見てください）"
                    pending_img = None
            picks[qid] = pick
            questions.append(item)
    for p in passages:
        p.setdefault("source_page", p.get("image_page", 1))
    doc.save(src / "mondai.pdf")
    sections = [{"section_id": s, "name": n, "section": sec,
                 "mondai": [{"mondai_no": no, "mondai_type": t, "label": lab, "instruction": ""} for no, t, lab in ms]}
                for s, n, sec, _, ms in SECTIONS]
    used = {(q["section_id"], q["mondai_no"]) for q in questions}
    for s in sections:
        s["mondai"] = [m for m in s["mondai"] if (s["section_id"], m["mondai_no"]) in used]
    instr = {}
    for part, sec_id in zip(("listQuestions1", "listQuestions2", "listQuestions3"), ("SEC_01", "SEC_02", "SEC_03")):
        for q in qs[part]:
            m = re.search(r"^(問題\s*([0-9０-９]+).*)$", text(q["content"]), re.M) if q["is_content"] else None
            if m:
                instr[(sec_id, int(m.group(2).translate(FULLWIDTH)))] = m.group(1)
    for s in sections:
        for m in s["mondai"]:
            m["instruction"] = instr.get((s["section_id"], m["mondai_no"]), "")
    data = {"exam_id": f"EXAM_N5_{eid}", "title": rs["exam"]["name"], "level": "N5",
            "duration_minutes": rs["exam"]["maximum_time"], "sections": sections,
            "passages": [{k: p[k] for k in ("passage_id", "source_page", "text", "image_page") if k in p}
                         for p in passages],
            "questions": questions,
            "transcription_notes": f"Chép tự động từ dữ liệu trang kết quả Dungmori (exam {exam_no}) bằng "
                                   "scripts/dungmori_exam.py: chữ chính xác theo web, furigana bỏ. mondai.pdf: p1 bìa, "
                                   "các trang sau là hình của đề (tranh nghe, bảng 情報検索) và trang chữ cho câu nghe "
                                   "không có tranh. Câu nghe: câu hỏi + script từ Whisper ASR (web không có script)."}
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    all_keys = json.loads((WORK / "keys.json").read_text())
    all_keys[f"SRC_DM_N5_{exam_no}"] = {**keys, "page": f"Đáp án Dungmori (is_true trong dữ liệu đề {exam_no})"}
    (WORK / "keys.json").write_text(json.dumps(all_keys, ensure_ascii=False, indent=1))
    (src / "user_answers.json").write_text(json.dumps(picks, indent=1), encoding="utf-8")
    wrong = sum(1 for q in questions if picks[q["question_id"]] != _key(keys, q))
    print(f"{eid}: {len(questions)} câu, {len(passages)} đoạn, {doc.page_count} trang; người học sai {wrong}")


def _key(keys, q):
    t = q["question_id"].rsplit("_", 2)
    if q["section_id"] == "SEC_03":
        return keys["listening"][str(q["mondai_no"])][q["number"] - 1]
    sec = "vocabulary" if q["section_id"] == "SEC_01" else "grammar_reading"
    return keys[sec][int(t[-1][1:]) - 1]


def call(method: str, path: str, body=None):
    req = urllib.request.Request(API + path, method=method, headers={"Content-Type": "application/json"},
                                 data=json.dumps(body).encode() if body is not None else None)
    return json.loads(urllib.request.urlopen(req, timeout=30).read() or b"null")


def attempt(exam_no: str) -> None:
    picks = json.loads((ROOT / "data" / "raw" / f"SRC_DM_N5_{exam_no}" / "user_answers.json").read_text())
    a = call("POST", "/attempts", {"mode": "exam", "exam_id": f"EXAM_N5_DM_{exam_no}", "timing": "none"})
    att = a["attempt_id"]
    for i, sec in enumerate(a["sections"]):
        for qid in sec["question_ids"]:
            if picks.get(qid):
                call("PUT", f"/attempts/{att}/answers/{qid}", {"answer": [str(picks[qid])]})
        if i + 1 < len(a["sections"]):
            call("POST", f"/attempts/{att}/advance")
    r = call("POST", f"/attempts/{att}/submit")["result"]
    print(att, f"{r['correct']}/{r['total']}", {k: f"{v['correct']}/{v['total']}" for k, v in r["by_section"].items()})


if __name__ == "__main__":
    {"build": build, "attempt": attempt}[sys.argv[1]](sys.argv[2])
