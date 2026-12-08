"""English (VSTEP B2 · TOEIC 4 skills) controlled content & pure checks (ADR-040)."""
import json
import re
from pathlib import Path

from ...db import ROOT

EN_DIR = ROOT / "data" / "normalized" / "english" / "vstep_b1"
REVIEW_PATH = ROOT / "data" / "normalized" / "ai_review" / "vstep_b1_questions_review.json"

_CARD_ID = re.compile(r"^EN_C_B[12]_\d{3}$")
_TASK_ID = re.compile(r"^EN_[WS]_[A-Z0-9]+_\d{2}$")
_Q_ID = re.compile(r"^EN_Q_[LR]_\d{3}$")


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def load_vstep(data_dir: Path | None = None) -> dict:
    d = data_dir or EN_DIR
    cards_b1 = [{**c, "level": c.get("level") or "B1"} for c in (load_json(d / "vocabulary_b1.json") or [])]
    cards_b2 = [{**c, "level": c.get("level") or "B2"} for c in (load_json(d / "vocabulary_b2.json") or [])]
    return {
        "guide": load_json(d / "guide.json"),
        "playbook": load_json(d / "b2_playbook.json"),
        "cards": cards_b1 + cards_b2,
        "tasks": load_json(d / "tasks.json") or [],
        "lr": load_json(d / "listening_reading.json") or {"passages": [], "questions": []},
    }


def check_card(c: dict) -> list:
    issues = []
    if not _CARD_ID.match(c.get("id", "")):
        issues.append(("bad_id", "error", f"id {c.get('id')} sai mẫu EN_C_B1_001 / EN_C_B2_001"))
    for fld in ("front", "back"):
        v = c.get(fld) or {}
        if not str(v.get("en") or "").strip() or not str(v.get("vi") or "").strip():
            issues.append(("missing_translation", "error", f"{fld}: cần cả 'en' và 'vi'"))
    if not str(c.get("topic") or "").strip():
        issues.append(("missing_topic", "error", "thiếu topic"))
    return issues


def check_task(t: dict) -> list:
    issues = []
    if not _TASK_ID.match(t.get("id", "")):
        issues.append(("bad_id", "error", f"id {t.get('id')} sai mẫu EN_W_T1_01 / EN_S_P1_01"))
    if t.get("skill") not in ("writing", "speaking"):
        issues.append(("bad_skill", "error", f"skill không hợp lệ: {t.get('skill')}"))
    for fld in ("title", "prompt_en", "prompt_vi"):
        if not str(t.get(fld) or "").strip():
            issues.append(("missing_field", "error", f"thiếu {fld}"))
    return issues


def check_question(q: dict, passage_ids: set[str]) -> list:
    issues = []
    if not _Q_ID.match(q.get("id", "")):
        issues.append(("bad_id", "error", f"id {q.get('id')} sai mẫu EN_Q_L_001 / EN_Q_R_001"))
    sec = q.get("section")
    if sec not in ("listening", "reading"):
        issues.append(("bad_section", "error", f"section phải là listening hoặc reading ({sec})"))
    if not str(q.get("question_en") or "").strip():
        issues.append(("missing_question", "error", "thiếu question_en"))
    opts = q.get("options") or []
    ids = [o.get("id") for o in opts]
    if len(opts) != 4 or ids != ["A", "B", "C", "D"]:
        issues.append(("bad_options", "error", f"cần đúng 4 lựa chọn A/B/C/D ({ids})"))
    if any(not str(o.get("en") or "").strip() for o in opts):
        issues.append(("empty_option", "error", "có lựa chọn rỗng"))
    if len({str(o.get("en") or "").strip().lower() for o in opts}) != len(opts):
        issues.append(("duplicate_option", "error", "trùng nội dung lựa chọn"))
    if q.get("answer") not in ("A", "B", "C", "D"):
        issues.append(("bad_answer", "error", f"answer phải là A/B/C/D ({q.get('answer')})"))
    expl = q.get("option_explanations") or {}
    if set(expl) != {"A", "B", "C", "D"} or any(not str(expl.get(k) or "").strip() for k in ("A", "B", "C", "D")):
        issues.append(("missing_option_explanations", "error", "cần giải thích tiếng Việt cho cả A/B/C/D"))
    if not str(q.get("explanation_vi") or "").strip():
        issues.append(("missing_explanation", "error", "thiếu explanation_vi"))
    if sec == "listening" and not str(q.get("transcript") or "").strip():
        issues.append(("missing_transcript", "error", "câu Listening cần transcript để phát TTS"))
    if sec == "reading" and q.get("passage_id") not in passage_ids:
        issues.append(("unknown_passage", "error", f"passage_id {q.get('passage_id')} không tồn tại"))
    return issues


def check_vstep(data_dir: Path | None = None) -> dict:
    data = load_vstep(data_dir)
    out: dict = {"cards": {}, "tasks": {}, "questions": {}, "counts": {}}
    seen_c, seen_t, seen_q = set(), set(), set()
    qtexts: dict[str, str] = {}
    for c in data["cards"]:
        if c.get("excluded"):
            continue
        iss = check_card(c)
        if c.get("id") in seen_c:
            iss.append(("duplicate_id", "error", f"id {c.get('id')} lặp"))
        seen_c.add(c.get("id"))
        if iss:
            out["cards"][c.get("id")] = iss
    for t in data["tasks"]:
        if t.get("excluded"):
            continue
        iss = check_task(t)
        if t.get("id") in seen_t:
            iss.append(("duplicate_id", "error", f"id {t.get('id')} lặp"))
        seen_t.add(t.get("id"))
        if iss:
            out["tasks"][t.get("id")] = iss
    passages = data["lr"].get("passages") or []
    pids = {p["passage_id"] for p in passages}
    for q in data["lr"].get("questions") or []:
        if q.get("excluded"):
            continue
        iss = check_question(q, pids)
        if q.get("id") in seen_q:
            iss.append(("duplicate_id", "error", f"id {q.get('id')} lặp"))
        seen_q.add(q.get("id"))
        key = re.sub(r"\W+", " ", str(q.get("question_en") or "").lower()).strip()
        if key in qtexts:
            iss.append(("duplicate_question", "error", f"trùng câu với {qtexts[key]}"))
        qtexts.setdefault(key, q.get("id"))
        if iss:
            out["questions"][q.get("id")] = iss
    out["counts"] = {"cards": len(seen_c), "tasks": len(seen_t), "passages": len(pids), "questions": len(seen_q)}
    return out
