"""Import controlled certification content (ADR-038) into SQLite: lessons, bilingual SRS cards, and scenario questions.

Rules (matching ADR-019/020):
- Lessons and cards are 'verified' (verified_by='ai') only when audited=true and automatic checks find no error/warning.
- Questions are 'verified' (verified_by='ai') only when audited=true, automatic checks are clean, AND two independent
  blind AI solvers agree with the key (recorded in data/normalized/ai_review/<track>_questions_review.json).
- Items edited or approved by the learner (verified_by in ('user', 'pending_user')) are never overwritten.
- Excluded items are marked 'rejected', never deleted, so attempt/SRS history stays intact.
"""
import json
import re
from pathlib import Path

from ... import repo
from ...learning import profiles
from . import content

USER_OWNED = ("user", "pending_user")
REVIEW_FILES = {t: content.review_file(t) for t in content.cert_tracks()}


def question_consensus(answer: list[str], review_entry: dict | None) -> tuple[bool, str]:
    """Check whether >= 2 independent blind AI solvers match `answer` (order-independent for multiple response).
    Returns (agreed, status) where status is 'agreed' | 'missing' | 'disputed'."""
    if not review_entry:
        return False, "missing"
    solvers = review_entry.get("solvers")
    if solvers is None and "solver_a" in review_entry and "solver_b" in review_entry:
        solvers = [review_entry["solver_a"], review_entry["solver_b"]]
    if not isinstance(solvers, list) or len(solvers) < 2:
        return False, "missing"
    expected = sorted(answer)
    for s in solvers:
        picked = [s] if isinstance(s, str) else list(s or [])
        if sorted(picked) != expected:
            return False, "disputed"
    return True, "agreed"


def _load_reviews(path: Path | None) -> dict:
    raw = content.load_json(path) if path else None
    if not isinstance(raw, dict):
        return {}
    return raw.get("reviews", raw) if isinstance(raw.get("reviews"), dict) else raw


def _has_blocking_issue(issues: list[tuple]) -> bool:
    return any(sev in ("error", "warning") for _, sev, _ in issues)


def _record_issues(conn, entity_type: str, entity_id: str, issues: list[tuple]) -> None:
    repo.replace_issues(conn, entity_type, entity_id, [(c, sev, msg, None) for c, sev, msg in issues])


def ensure_cert_cards(conn, track: str) -> int:
    """Create SRS rows (entity_type='card', direction='front_back') for every active card of a track."""
    return conn.execute(
        "INSERT OR IGNORE INTO srs_cards (entity_type, entity_id, direction, track) "
        "SELECT 'card', id, 'front_back', track FROM cards WHERE track=? AND verification_status!='rejected'",
        (track,),
    ).rowcount


def import_track(conn, track: str = "AWS_DVA_C03", data_dir: Path | None = None,
                 review_path: Path | None = None) -> dict:
    """Sync controlled JSON files of a certification track into lessons, cards, srs_cards, exams and questions.
    Safe to re-run (idempotent)."""
    data = content.load_track(track, data_dir)
    if not data["guide"]:
        raise FileNotFoundError(f"Thiếu exam_guide.json cho track {track}")
    index = content.guide_index(data["guide"])
    prof = profiles.get(track)
    reviews = _load_reviews(review_path if review_path is not None else content.review_file(track))
    now = repo.iso()

    stats = {
        "track": track,
        "lessons": {"imported": 0, "verified": 0, "needs_review": 0, "rejected": 0, "skipped_user": 0},
        "cards": {"imported": 0, "verified": 0, "needs_review": 0, "rejected": 0, "skipped_user": 0},
        "questions": {"imported": 0, "verified": 0, "needs_review": 0, "rejected": 0, "skipped_user": 0},
        "srs_added": 0,
    }

    # ---------- lessons ----------
    seen_l: set[str] = set()
    for pos, x in enumerate(data["lessons"], 1):
        lid = x["id"]
        existing = conn.execute("SELECT verified_by FROM lessons WHERE id=?", (lid,)).fetchone()
        if existing and existing["verified_by"] in USER_OWNED:
            stats["lessons"]["skipped_user"] += 1
            continue
        task_id = x.get("task_id", "")
        section = index[task_id]["domain"] if task_id in index else "unknown"
        payload = json.dumps({
            "skill_ids": x.get("skill_ids", []),
            "points": x.get("points", []),
            "exam_tips": x.get("exam_tips", []),
            "glossary": x.get("glossary", []),
            "review_log": x.get("review_log", []),
        }, ensure_ascii=False)
        if x.get("excluded"):
            status, vby, issues = "rejected", None, []
        else:
            issues = content.check_lesson(x, index, track=track)
            if lid in seen_l:
                issues.append(("duplicate_id", "error", f"id {lid} lặp"))
            seen_l.add(lid)
            status = "verified" if x.get("audited") and not _has_blocking_issue(issues) else "needs_review"
            vby = "ai" if status == "verified" else None
        conn.execute(
            "INSERT INTO lessons (id, track, section, unit, position, title_en, title_vi, data_json, "
            "verification_status, verified_by, review_notes, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (id) DO UPDATE SET track=excluded.track, section=excluded.section, unit=excluded.unit, "
            "position=excluded.position, title_en=excluded.title_en, title_vi=excluded.title_vi, "
            "data_json=excluded.data_json, verification_status=excluded.verification_status, "
            "verified_by=excluded.verified_by, review_notes=excluded.review_notes, updated_at=excluded.updated_at",
            (lid, track, section, task_id, pos, (x.get("title") or {}).get("en", ""),
             (x.get("title") or {}).get("vi", ""), payload, status, vby, x.get("exclude_reason"), now),
        )
        _record_issues(conn, "lesson", lid, issues)
        stats["lessons"]["imported"] += 1
        stats["lessons"][status] += 1

    # ---------- cards ----------
    seen_c: set[str] = set()
    for pos, c in enumerate(data["cards"], 1):
        cid = c["id"]
        existing = conn.execute("SELECT verified_by FROM cards WHERE id=?", (cid,)).fetchone()
        if existing and existing["verified_by"] in USER_OWNED:
            stats["cards"]["skipped_user"] += 1
            continue
        task_id = c.get("task_id", "")
        section = index[task_id]["domain"] if task_id in index else "unknown"
        payload = json.dumps({
            "skill_id": c.get("skill_id"),
            "references": c.get("references", []),
            "review_log": c.get("review_log", []),
        }, ensure_ascii=False)
        if c.get("excluded"):
            status, vby, issues = "rejected", None, []
        else:
            issues = content.check_card(c, index, track=track)
            if cid in seen_c:
                issues.append(("duplicate_id", "error", f"id {cid} lặp"))
            seen_c.add(cid)
            status = "verified" if c.get("audited") and not _has_blocking_issue(issues) else "needs_review"
            vby = "ai" if status == "verified" else None
        conn.execute(
            "INSERT INTO cards (id, track, section, unit, position, front_en, front_vi, back_en, back_vi, data_json, "
            "verification_status, verified_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (id) DO UPDATE SET track=excluded.track, section=excluded.section, unit=excluded.unit, "
            "position=excluded.position, front_en=excluded.front_en, front_vi=excluded.front_vi, "
            "back_en=excluded.back_en, back_vi=excluded.back_vi, data_json=excluded.data_json, "
            "verification_status=excluded.verification_status, verified_by=excluded.verified_by, "
            "updated_at=excluded.updated_at",
            (cid, track, section, task_id, pos, (c.get("front") or {}).get("en", ""),
             (c.get("front") or {}).get("vi", ""), (c.get("back") or {}).get("en", ""),
             (c.get("back") or {}).get("vi", ""), payload, status, vby, now),
        )
        _record_issues(conn, "card", cid, issues)
        stats["cards"]["imported"] += 1
        stats["cards"][status] += 1

    stats["srs_added"] = ensure_cert_cards(conn, track)

    # ---------- questions ----------
    exam_id = f"BANK_{track}"
    if data["questions"]:
        conn.execute(
            "INSERT INTO exams (exam_id, title, level, exam_type, source_type, is_official, duration_minutes, "
            "data_json, track, verification_status) VALUES (?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (exam_id) DO UPDATE SET title=excluded.title, level=excluded.level, track=excluded.track",
            (exam_id, f"Ngân hàng câu hỏi {prof['title_vi']} (AI_GENERATED)", prof["level"], "question_bank",
             "AI_GENERATED", 0, None, json.dumps({"track": track}, ensure_ascii=False), track, "verified"),
        )
    seen_q: set[str] = set()
    qtexts: dict[str, str] = {}
    for pos, q in enumerate(data["questions"], 1):
        qid = q["id"]
        existing = conn.execute("SELECT verified_by FROM questions WHERE question_id=?", (qid,)).fetchone()
        if existing and existing["verified_by"] in USER_OWNED:
            stats["questions"]["skipped_user"] += 1
            continue
        task_id = q.get("task_id", "")
        section = index[task_id]["domain"] if task_id in index else "unknown"
        try:
            mondai_no = int(task_id.split(".")[1])
        except (IndexError, ValueError):
            mondai_no = 0
        select_count = q.get("select_count") or 1
        answer_type = "single_choice" if select_count == 1 else "multiple_choice"
        opts = [{"option_id": o["id"], "text": o.get("en", ""), "text_vi": o.get("vi", "")}
                for o in (q.get("options") or [])]
        opt_expl = q.get("option_explanations") or {}
        extra = {
            "select_count": select_count,
            "task_id": task_id,
            "skill_ids": q.get("skill_ids", []),
            "difficulty": q.get("difficulty", 2),
            "question_vi": (q.get("question") or {}).get("vi", ""),
            "explanation_en": (q.get("explanation") or {}).get("en", ""),
            "option_explanations": {k: (v.get("vi", "") if isinstance(v, dict) else str(v))
                                    for k, v in opt_expl.items()},
            "option_explanations_en": {k: (v.get("en", "") if isinstance(v, dict) else "")
                                       for k, v in opt_expl.items()},
            "references": q.get("references", []),
        }
        if q.get("excluded"):
            status, vby, issues = "rejected", None, []
        else:
            issues = content.check_question(q, index, track=track)
            if qid in seen_q:
                issues.append(("duplicate_id", "error", f"id {qid} lặp"))
            seen_q.add(qid)
            qkey = re.sub(r"\W+", " ", (q.get("question") or {}).get("en", "").lower()).strip()
            if qkey and qkey in qtexts:
                issues.append(("duplicate_question", "error", f"trùng đề với {qtexts[qkey]}"))
            if qkey:
                qtexts.setdefault(qkey, qid)
            agreed, rev_status = question_consensus(q.get("answer") or [], reviews.get(qid))
            if rev_status == "missing":
                issues.append(("blind_review_missing", "warning", "Chưa có kết quả 2 AI giải mù độc lập"))
            elif rev_status == "disputed":
                issues.append(("blind_review_disputed", "warning", "2 AI giải mù chưa khớp đáp án"))
            status = "verified" if (q.get("audited") and agreed and not _has_blocking_issue(issues)) else "needs_review"
            vby = "ai" if status == "verified" else None
        conn.execute(
            "INSERT INTO questions (question_id, exam_id, section, section_id, mondai_no, mondai_type, number, "
            "question_text, options, correct_answer, answer_type, extra_json, explanation_vi, explanation_origin, "
            "level, source_ids, extraction_method, verification_status, verified_by, review_notes) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (question_id) DO UPDATE SET exam_id=excluded.exam_id, section=excluded.section, "
            "section_id=excluded.section_id, mondai_no=excluded.mondai_no, mondai_type=excluded.mondai_type, "
            "number=excluded.number, question_text=excluded.question_text, options=excluded.options, "
            "correct_answer=excluded.correct_answer, answer_type=excluded.answer_type, "
            "extra_json=excluded.extra_json, explanation_vi=excluded.explanation_vi, "
            "explanation_origin=excluded.explanation_origin, level=excluded.level, "
            "verification_status=excluded.verification_status, verified_by=excluded.verified_by, "
            "review_notes=excluded.review_notes",
            (qid, exam_id, section, section, mondai_no, task_id, pos,
             (q.get("question") or {}).get("en", ""), json.dumps(opts, ensure_ascii=False),
             json.dumps(sorted(q.get("answer") or [])), answer_type, json.dumps(extra, ensure_ascii=False),
             (q.get("explanation") or {}).get("vi", ""), "AI_GENERATED", prof["level"], "[]",
             "cert_json", status, vby, q.get("exclude_reason")),
        )
        _record_issues(conn, "question", qid, issues)
        stats["questions"]["imported"] += 1
        stats["questions"][status] += 1

    conn.commit()
    return stats
