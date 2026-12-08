"""Import controlled VSTEP B1 English content into SQLite (ADR-040)."""
import json
from pathlib import Path

from ... import repo
from ..cert import importer as cert_imp
from . import content

TRACK = "VSTEP_B1"
BANK_EXAM = "BANK_VSTEP_B1_LR"


def import_vstep(conn, data_dir: Path | None = None, review_path: Path | None = None) -> dict:
    data = content.load_vstep(data_dir)
    reviews = cert_imp._load_reviews(review_path if review_path is not None else content.REVIEW_PATH)
    now = repo.iso()
    stats = {"track": TRACK, "cards": 0, "srs_added": 0, "tasks": 0, "passages": 0,
             "questions": 0, "verified_questions": 0, "needs_review_questions": 0}

    # 1. B1 vocabulary cards -> cards + srs_cards (front_back)
    for pos, c in enumerate(data["cards"], 1):
        if c.get("excluded"):
            conn.execute("UPDATE cards SET verification_status='rejected', updated_at=? WHERE id=?", (now, c["id"]))
            continue
        iss = content.check_card(c)
        ok = bool(c.get("audited")) and not any(s in ("error", "warning") for _, s, _ in iss)
        status, vby = ("verified", "ai") if ok else ("needs_review", None)
        payload = json.dumps({
            "level": c.get("level") or ("B2" if "_B2_" in c["id"] else "B1"),
            "pos": c.get("pos"), "ipa": c.get("ipa"),
            "example_en": c.get("example_en"), "example_vi": c.get("example_vi"),
            "source": c.get("source"), "review_log": c.get("review_log", []),
        }, ensure_ascii=False)
        conn.execute(
            "INSERT INTO cards (id, track, section, unit, position, front_en, front_vi, back_en, back_vi, data_json, "
            "verification_status, verified_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (id) DO UPDATE SET track=excluded.track, section=excluded.section, unit=excluded.unit, "
            "position=excluded.position, front_en=excluded.front_en, front_vi=excluded.front_vi, "
            "back_en=excluded.back_en, back_vi=excluded.back_vi, data_json=excluded.data_json, "
            "verification_status=excluded.verification_status, verified_by=excluded.verified_by, updated_at=excluded.updated_at",
            (c["id"], TRACK, "vocabulary", c["topic"], pos, c["front"]["en"], c["front"]["vi"],
             c["back"]["en"], c["back"]["vi"], payload, status, vby, now))
        stats["cards"] += 1
    stats["srs_added"] = cert_imp.ensure_cert_cards(conn, TRACK)

    # 2. Writing & Speaking tasks -> en_tasks
    for t in data["tasks"]:
        if t.get("excluded"):
            continue
        payload = json.dumps({
            "min_words": t.get("min_words"),
            "target_minutes": t.get("target_minutes"),
            "prep_seconds": t.get("prep_seconds"),
            "speak_seconds": t.get("speak_seconds"),
            "weight": t.get("weight"),
            "exam_tag": t.get("exam_tag") or ("both" if t.get("work_context") else "vstep"),
            "level": t.get("level") or "B2",
            "cues": t.get("cues", []),
            "outline_tips": t.get("outline_tips", []),
            "template_en": t.get("template_en") or "",
            "b2_checklist": t.get("b2_checklist", []),
            "work_context": bool(t.get("work_context")),
        }, ensure_ascii=False)
        conn.execute(
            "INSERT INTO en_tasks (id, track, skill, part, title, prompt_en, prompt_vi, data_json, verification_status, updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO UPDATE SET track=excluded.track, skill=excluded.skill, "
            "part=excluded.part, title=excluded.title, prompt_en=excluded.prompt_en, prompt_vi=excluded.prompt_vi, "
            "data_json=excluded.data_json, verification_status=excluded.verification_status, updated_at=excluded.updated_at",
            (t["id"], TRACK, t["skill"], t["part"], t["title"], t["prompt_en"], t["prompt_vi"], payload, "verified", now))
        stats["tasks"] += 1

    # 3. Listening & Reading bank -> exams + passages + questions
    passages = data["lr"].get("passages") or []
    questions = data["lr"].get("questions") or []
    pids = {p["passage_id"] for p in passages}
    if questions:
        conn.execute(
            "INSERT INTO exams (exam_id, title, level, exam_type, source_type, is_official, duration_minutes, "
            "data_json, track, verification_status) VALUES (?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (exam_id) DO UPDATE SET title=excluded.title, level=excluded.level, track=excluded.track",
            (BANK_EXAM, "Ngân hàng Listening & Reading B2 (VSTEP · TOEIC · AI_GENERATED)", "B2", "question_bank",
             "AI_GENERATED", 0, None, json.dumps({"track": TRACK}, ensure_ascii=False), TRACK, "verified"))
    for p in passages:
        conn.execute("INSERT OR REPLACE INTO passages (passage_id, exam_id, text, source_page, image_asset_id) "
                     "VALUES (?,?,?,?,?)", (p["passage_id"], BANK_EXAM, p["text"], None, None))
        stats["passages"] += 1
    p_trans = {p["passage_id"]: p.get("translation_vi") for p in passages}

    for pos, q in enumerate(questions, 1):
        qid = q["id"]
        if q.get("excluded"):
            conn.execute("UPDATE questions SET verification_status='rejected' WHERE question_id=?", (qid,))
            continue
        iss = content.check_question(q, pids)
        agreed, rev_status = cert_imp.question_consensus([q["answer"]], reviews.get(qid))
        if rev_status == "missing":
            iss.append(("blind_review_missing", "warning", "Chưa có kết quả 2 AI giải mù độc lập"))
        elif rev_status == "disputed":
            iss.append(("blind_review_disputed", "warning", "2 AI giải mù chưa khớp đáp án"))
        ok = bool(q.get("audited")) and agreed and not any(s in ("error", "warning") for _, s, _ in iss)
        status, vby = ("verified", "ai") if ok else ("needs_review", None)
        opts = [{"option_id": o["id"], "text": o["en"]} for o in q["options"]]
        extra = {
            "part": q.get("part"),
            "has_tts": q["section"] == "listening",
            "option_explanations": q.get("option_explanations", {}),
            "passage_translation_vi": p_trans.get(q.get("passage_id")),
            "skill_tag": q.get("skill_tag"),
            "exam_tag": q.get("exam_tag") or "vstep",
            "level": q.get("level") or "B1-B2",
        }
        conn.execute(
            "INSERT INTO questions (question_id, exam_id, section, section_id, mondai_no, mondai_type, number, "
            "passage_id, question_text, instruction, options, correct_answer, answer_type, extra_json, explanation_vi, "
            "explanation_origin, transcript, level, source_ids, extraction_method, verification_status, verified_by) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (question_id) DO UPDATE SET exam_id=excluded.exam_id, section=excluded.section, "
            "section_id=excluded.section_id, mondai_no=excluded.mondai_no, mondai_type=excluded.mondai_type, "
            "number=excluded.number, passage_id=excluded.passage_id, question_text=excluded.question_text, "
            "instruction=excluded.instruction, options=excluded.options, correct_answer=excluded.correct_answer, "
            "extra_json=excluded.extra_json, explanation_vi=excluded.explanation_vi, transcript=excluded.transcript, "
            "verification_status=excluded.verification_status, verified_by=excluded.verified_by",
            (qid, BANK_EXAM, q["section"], q["section"], q.get("part"), f"vstep_{q['section']}_p{q.get('part') or 1}",
             pos, q.get("passage_id"), q["question_en"], q.get("instruction"),
             json.dumps(opts, ensure_ascii=False), json.dumps([q["answer"]]), "single_choice",
             json.dumps(extra, ensure_ascii=False), q["explanation_vi"], "AI_GENERATED", q.get("transcript"),
             q.get("level") or "B1-B2", "[]", "vstep_json", status, vby))
        repo.replace_issues(conn, "question", qid, [(c, s, m, None) for c, s, m in iss])
        stats["questions"] += 1
        stats["verified_questions" if status == "verified" else "needs_review_questions"] += 1

    conn.commit()
    return stats
