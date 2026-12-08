"""REST /api/en/* — English VSTEP B1 module (ADR-040): L/R exam launcher + TTS, Writing, Speaking + audio, SRS."""
import json
import os
import random
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from ... import repo
from ...api import _latest_score, _sections_for, attempt_view, get_conn, AttemptStart
from ...db import ROOT
from ...learning import profiles, srs
from ..cert.router import _srs_summary, _card_row
from . import content

router = APIRouter(prefix="/api/en", tags=["english"])
TRACK = "VSTEP_B1"
USER_AUDIO_DIR = ROOT / "data" / "user_audio"
MAX_AUDIO_BYTES = 20 * 1024 * 1024


def round_half(scores: dict[str, float]) -> float | None:
    if not scores:
        return None
    avg = sum(scores.values()) / len(scores)
    return round(avg * 2) / 2


def _sub_row(r: dict) -> dict:
    r["rubric_scores"] = json.loads(r.pop("rubric_scores_json")) if r.get("rubric_scores_json") else None
    r["has_audio"] = bool(r.get("audio_path"))
    return r


@router.get("/overview")
def overview(conn=Depends(get_conn)):
    t_row = next((t for t in repo.list_tracks(conn) if t["track"] == TRACK), None)
    track_info = {**(t_row or {}), **profiles.summary(TRACK)}
    q_counts = {r[0]: {"total": r[1], "verified": r[2] or 0} for r in conn.execute(
        "SELECT q.section, COUNT(*), SUM(q.verification_status='verified') FROM questions q "
        "JOIN exams e ON e.exam_id=q.exam_id WHERE e.track=? AND q.verification_status!='rejected' GROUP BY 1", (TRACK,))}
    sub_stats = {r[0]: {"count": r[1], "latest_score": r[2]} for r in conn.execute(
        "SELECT skill, COUNT(*), (SELECT overall_score FROM en_submissions s2 WHERE s2.track=? AND s2.skill=s1.skill "
        "AND s2.overall_score IS NOT NULL ORDER BY s2.id DESC LIMIT 1) FROM en_submissions s1 "
        "WHERE s1.track=? GROUP BY 1", (TRACK, TRACK))}
    errors = repo.rows(conn.execute(
        "SELECT id, skill, category, pattern, correction, note_vi, count, created_at "
        "FROM en_error_log WHERE track=? ORDER BY count DESC, id DESC LIMIT 20", (TRACK,)))
    latest = _latest_score(conn, TRACK)
    lvl_rows = conn.execute(
        "SELECT COALESCE(json_extract(data_json, '$.level'), 'B1'), COUNT(*) FROM cards "
        "WHERE track=? AND verification_status!='rejected' GROUP BY 1", (TRACK,)).fetchall()
    cards_by_level = {r[0]: r[1] for r in lvl_rows}
    tag_rows = conn.execute(
        "SELECT COALESCE(json_extract(q.extra_json, '$.exam_tag'), 'vstep'), COUNT(*) FROM questions q "
        "JOIN exams e ON e.exam_id=q.exam_id WHERE e.track=? AND q.verification_status!='rejected' GROUP BY 1", (TRACK,)).fetchall()
    questions_by_tag = {r[0]: r[1] for r in tag_rows}
    return {
        "track": track_info,
        "guide": content.load_json(content.EN_DIR / "guide.json"),
        "srs": _srs_summary(conn, TRACK),
        "cards_by_level": cards_by_level,
        "questions": q_counts,
        "questions_by_tag": questions_by_tag,
        "submissions": sub_stats,
        "latest_lr": latest["by_section"],
        "attempts": repo.list_attempts(conn, limit=10, track=TRACK),
        "errors": errors,
        "exam": repo.exam_stats(conn, TRACK),
    }


@router.get("/playbook")
def playbook():
    data = content.load_json(content.EN_DIR / "b2_playbook.json")
    if not data:
        raise HTTPException(404, "Chưa có dữ liệu Cẩm nang B2")
    return data


@router.get("/cards/due")
def cards_due(topic: str | None = None, level: Literal["B1", "B2"] | None = None,
              new_limit: int = Query(20, ge=0, le=500), shuffle: bool = False,
              intensive: bool = False, limit: int = Query(500, ge=1, le=1000), conn=Depends(get_conn)):
    from datetime import timedelta
    base = ("SELECT c.*, x.section, x.unit, x.front_en, x.front_vi, x.back_en, x.back_vi, x.data_json, "
            "x.verification_status FROM srs_cards c JOIN cards x ON x.id=c.entity_id AND c.entity_type='card' "
            "WHERE c.track=? AND c.direction='front_back' AND x.verification_status!='rejected' ")
    args: list = [TRACK]
    if topic:
        base += "AND x.unit=? "
        args.append(topic)
    if level:
        base += "AND COALESCE(json_extract(x.data_json, '$.level'), 'B1')=? "
        args.append(level)
    t = repo.now()
    ladder = ("OR c.last_studied<=CASE " + " ".join(
        f"WHEN c.reps<={r} THEN '{repo.iso(t - timedelta(days=srs.intensive_gap(r)))}'"
        for r in range(1, len(srs.INTENSIVE_STEPS))) +
        f" ELSE '{repo.iso(t - timedelta(days=srs.INTENSIVE_MAX))}' END") if intensive else ""
    due = repo.rows(conn.execute(base + f"AND c.due_at IS NOT NULL AND (c.due_at<=? {ladder}) ORDER BY c.due_at LIMIT ?",
                                 [*args, repo.iso(t), limit]))
    new_today = conn.execute(
        "SELECT COUNT(*) FROM srs_cards WHERE entity_type='card' AND direction='front_back' AND track=? "
        "AND first_studied>=?",
        (TRACK, repo.iso(t.replace(hour=0, minute=0, second=0, microsecond=0))),
    ).fetchone()[0]
    rem = max(0, new_limit - new_today)
    new = repo.rows(conn.execute(base + f"AND c.due_at IS NULL ORDER BY {'RANDOM()' if shuffle else 'x.position, x.id'} LIMIT ?",
                                 [*args, rem])) if rem else []
    out = []
    for r in due + new:
        data = json.loads(r.get("data_json") or "{}")
        row = _card_row(r)
        row.update({k: data.get(k) for k in ("level", "pos", "ipa", "example_en", "example_vi", "source")})
        out.append(row)
    return out


@router.get("/cards/cram")
def cards_cram(source: Literal["studied", "weak", "all"] = "all", n: int = Query(50, ge=1, le=500),
               topic: str | None = None, level: Literal["B1", "B2"] | None = None, conn=Depends(get_conn)):
    base = ("SELECT c.*, x.section, x.unit, x.front_en, x.front_vi, x.back_en, x.back_vi, x.data_json, "
            "x.verification_status FROM srs_cards c JOIN cards x ON x.id=c.entity_id AND c.entity_type='card' "
            "WHERE c.track=? AND c.direction='front_back' AND x.verification_status!='rejected' ")
    args: list = [TRACK]
    if topic:
        base += "AND x.unit=? "
        args.append(topic)
    if level:
        base += "AND COALESCE(json_extract(x.data_json, '$.level'), 'B1')=? "
        args.append(level)
    where, order = repo.CRAM_SOURCES[source]
    out = []
    for r in repo.rows(conn.execute(base + where + f"ORDER BY {order} LIMIT ?", [*args, n])):
        data = json.loads(r.get("data_json") or "{}")
        row = _card_row(r)
        row.update({k: data.get(k) for k in ("level", "pos", "ipa", "example_en", "example_vi", "source")})
        out.append(row)
    return out


class EnAttemptStart(BaseModel):
    mode: Literal["exam", "practice"] = "practice"
    section: Literal["listening", "reading"] | None = None
    part: int | None = Field(None, ge=1, le=4)
    exam_tag: Literal["vstep", "toeic"] | None = None
    mistakes_only: bool = False
    limit: int = Field(75, ge=1, le=200)
    timing: Literal["none", "current", "custom"] = "none"
    time_limit_min: int | None = Field(None, ge=1, le=300)


@router.post("/attempts", status_code=201)
def start_attempt(body: EnAttemptStart, conn=Depends(get_conn)):
    if body.timing == "custom" and not body.time_limit_min:
        raise HTTPException(422, "timing=custom cần time_limit_min")
    ids = repo.mistake_question_ids(conn, TRACK) if body.mistakes_only else None
    qs = repo.questions_where(conn, track=TRACK, section=body.section, ids=ids)
    if body.part is not None:
        qs = [q for q in qs if q["mondai_no"] == body.part]
    if body.exam_tag is not None:
        def _q_tag(q: dict) -> str:
            ex = q.get("extra")
            if ex is None and q.get("extra_json"):
                ex = json.loads(q["extra_json"])
            return (ex or {}).get("exam_tag", "vstep")
        qs = [q for q in qs if _q_tag(q) == body.exam_tag]
    if not qs:
        raise HTTPException(404, "Chưa có câu hỏi phù hợp")
    groups: dict[str, list[dict]] = {}
    for q in qs:
        groups.setdefault(q["passage_id"] or q["question_id"], []).append(q)
    if body.mode == "exam" and not body.mistakes_only and body.limit >= len(qs):
        picked = qs
    else:
        picked = []
        for g in random.sample(list(groups.values()), len(groups)):
            if len(picked) >= body.limit:
                break
            picked += g
        picked = sorted(picked, key=lambda q: (0 if q["section"] == "listening" else 1, q["mondai_no"] or 0, q["number"] or 0))
    order = profiles.section_order(TRACK)
    picked = sorted(picked, key=lambda q: (order.index(q["section"]) if q["section"] in order else 9, q["mondai_no"] or 0, q["number"] or 0))
    tag_label = "TOEIC B2" if body.exam_tag == "toeic" else ("VSTEP B2" if body.exam_tag == "vstep" else "Tiếng Anh B2")
    parts = ["Ôn câu sai" if body.mistakes_only else ("Thi thử" if body.mode == "exam" else "Luyện tập"),
             tag_label,
             profiles.section_name(TRACK, body.section) if body.section else "Listening + Reading",
             f"Part {body.part}" if body.part else ""]
    title = " · ".join(p for p in parts if p) + f" ({len(picked)} câu)"
    cfg = AttemptStart(mode=body.mode, track=TRACK, section=body.section, mistakes_only=body.mistakes_only,
                       limit=len(picked), timing=body.timing, time_limit_min=body.time_limit_min)
    attempt_id = f"ATT_{repo.now():%Y%m%d_%H%M%S}_{os.urandom(2).hex()}"
    config = {"filter": {**body.model_dump(), "track": TRACK}, "sections": _sections_for(picked, cfg, None, TRACK)}
    repo.create_attempt(conn, attempt_id, None, title, body.mode, config, TRACK)
    conn.commit()
    return attempt_view(conn, attempt_id)


@router.get("/tts/{question_id}")
def tts_script(question_id: str, conn=Depends(get_conn)):
    """Audio playback script for browser Web Speech API on VSTEP Listening items (never stored in exam-mode prompt)."""
    r = conn.execute(
        "SELECT q.transcript, q.section, e.track FROM questions q JOIN exams e USING (exam_id) WHERE q.question_id=?",
        (question_id,),
    ).fetchone()
    if not r or r["track"] != TRACK or r["section"] != "listening" or not r["transcript"]:
        raise HTTPException(404, "Không có script TTS cho câu này")
    return {"question_id": question_id, "text": r["transcript"], "lang": "en-US", "label": "TTS (giọng máy trình duyệt)"}


# ---------- Writing & Speaking tasks / submissions / error log ----------
@router.get("/tasks")
def list_tasks(skill: Literal["writing", "speaking"] | None = None, conn=Depends(get_conn)):
    sql, args = "SELECT * FROM en_tasks WHERE track=? AND verification_status!='rejected'", [TRACK]
    if skill:
        sql += " AND skill=?"
        args.append(skill)
    out = []
    for r in repo.rows(conn.execute(sql + " ORDER BY skill, part, id", args)):
        r.update(json.loads(r.pop("data_json")))
        out.append(r)
    return out


class SubmissionIn(BaseModel):
    task_id: str | None = None
    skill: Literal["writing", "speaking"]
    content_text: str | None = Field(None, max_length=20000)
    duration_seconds: int | None = Field(None, ge=0, le=7200)
    rubric_scores: dict[str, float] | None = None
    overall_score: float | None = Field(None, ge=0, le=10)
    feedback_vi: str | None = Field(None, max_length=8000)
    graded_by: Literal["self", "claude"] | None = "self"


class SubmissionPatch(BaseModel):
    content_text: str | None = Field(None, max_length=20000)
    rubric_scores: dict[str, float] | None = None
    overall_score: float | None = Field(None, ge=0, le=10)
    feedback_vi: str | None = Field(None, max_length=8000)
    graded_by: Literal["self", "claude"] | None = None


@router.get("/submissions")
def list_submissions(skill: Literal["writing", "speaking"] | None = None, limit: int = Query(50, le=200),
                     conn=Depends(get_conn)):
    sql = ("SELECT s.*, t.title AS task_title, t.part AS task_part FROM en_submissions s "
           "LEFT JOIN en_tasks t ON t.id=s.task_id WHERE s.track=?")
    args: list = [TRACK]
    if skill:
        sql += " AND s.skill=?"
        args.append(skill)
    return [_sub_row(r) for r in repo.rows(conn.execute(sql + " ORDER BY s.id DESC LIMIT ?", [*args, limit]))]


@router.post("/submissions", status_code=201)
def create_submission(body: SubmissionIn, conn=Depends(get_conn)):
    if body.task_id and not conn.execute("SELECT 1 FROM en_tasks WHERE id=?", (body.task_id,)).fetchone():
        raise HTTPException(404, "Không có đề bài này")
    words = len((body.content_text or "").split()) if body.content_text else 0
    overall = body.overall_score if body.overall_score is not None else round_half(body.rubric_scores or {})
    now = repo.iso()
    cur = conn.execute(
        "INSERT INTO en_submissions (track, task_id, skill, content_text, word_count, duration_seconds, "
        "rubric_scores_json, overall_score, feedback_vi, graded_by, created_at, updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (TRACK, body.task_id, body.skill, body.content_text, words, body.duration_seconds,
         json.dumps(body.rubric_scores) if body.rubric_scores else None, overall, body.feedback_vi,
         body.graded_by if overall is not None or body.feedback_vi else None, now, now),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM en_submissions WHERE id=?", (cur.lastrowid,)).fetchone())
    return _sub_row(row)


@router.patch("/submissions/{sub_id}")
def update_submission(sub_id: int, body: SubmissionPatch, conn=Depends(get_conn)):
    cur = conn.execute("SELECT * FROM en_submissions WHERE id=? AND track=?", (sub_id, TRACK)).fetchone()
    if not cur:
        raise HTTPException(404, "Không có bài nộp này")
    data = body.model_dump(exclude_unset=True)
    fields: dict = {"updated_at": repo.iso()}
    if "content_text" in data:
        fields["content_text"] = data["content_text"]
        fields["word_count"] = len((data["content_text"] or "").split()) if data["content_text"] else 0
    if "rubric_scores" in data:
        fields["rubric_scores_json"] = json.dumps(data["rubric_scores"]) if data["rubric_scores"] else None
        if "overall_score" not in data and data["rubric_scores"]:
            fields["overall_score"] = round_half(data["rubric_scores"])
    for k in ("overall_score", "feedback_vi", "graded_by"):
        if k in data:
            fields[k] = data[k]
    conn.execute(f"UPDATE en_submissions SET {','.join(f'{k}=?' for k in fields)} WHERE id=?", [*fields.values(), sub_id])
    conn.commit()
    return _sub_row(dict(conn.execute("SELECT * FROM en_submissions WHERE id=?", (sub_id,)).fetchone()))


@router.post("/submissions/{sub_id}/audio")
async def upload_audio(sub_id: int, request: Request, conn=Depends(get_conn)):
    cur = conn.execute("SELECT * FROM en_submissions WHERE id=? AND track=?", (sub_id, TRACK)).fetchone()
    if not cur:
        raise HTTPException(404, "Không có bài nộp này")
    raw = await request.body()
    if not raw:
        raise HTTPException(400, "Tệp ghi âm rỗng")
    if len(raw) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Tệp ghi âm vượt quá 20 MB")
    USER_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    dest = USER_AUDIO_DIR / f"en_sub_{sub_id}.webm"
    dest.write_bytes(raw)
    try:
        rel = dest.relative_to(ROOT).as_posix()
    except ValueError:
        rel = str(dest)
    conn.execute("UPDATE en_submissions SET audio_path=?, updated_at=? WHERE id=?", (rel, repo.iso(), sub_id))
    conn.commit()
    return {"id": sub_id, "audio_path": rel, "size_bytes": len(raw)}


@router.get("/submissions/{sub_id}/audio")
def get_audio(sub_id: int, conn=Depends(get_conn)):
    cur = conn.execute("SELECT audio_path FROM en_submissions WHERE id=? AND track=?", (sub_id, TRACK)).fetchone()
    if not cur or not cur["audio_path"]:
        raise HTTPException(404, "Bài nộp chưa có file ghi âm")
    raw_p = Path(cur["audio_path"])
    p = (raw_p if raw_p.is_absolute() else (ROOT / raw_p)).resolve()
    if USER_AUDIO_DIR.resolve() not in p.parents or not p.is_file():
        raise HTTPException(404, "Tệp ghi âm không tồn tại")
    return FileResponse(p, media_type="audio/webm")


class ErrorIn(BaseModel):
    submission_id: int | None = None
    skill: Literal["writing", "speaking", "listening", "reading"]
    category: str = Field(min_length=1, max_length=60)
    pattern: str = Field(min_length=1, max_length=300)
    correction: str | None = Field(None, max_length=300)
    note_vi: str | None = Field(None, max_length=500)


@router.get("/errors")
def list_errors(skill: str | None = None, conn=Depends(get_conn)):
    sql, args = "SELECT * FROM en_error_log WHERE track=?", [TRACK]
    if skill:
        sql += " AND skill=?"
        args.append(skill)
    return repo.rows(conn.execute(sql + " ORDER BY count DESC, id DESC", args))


@router.post("/errors", status_code=201)
def add_error(body: ErrorIn, conn=Depends(get_conn)):
    cur = conn.execute(
        "INSERT INTO en_error_log (track, submission_id, skill, category, pattern, correction, note_vi, count, created_at) "
        "VALUES (?,?,?,?,?,?,?,1,?)",
        (TRACK, body.submission_id, body.skill, body.category, body.pattern, body.correction, body.note_vi, repo.iso()),
    )
    conn.commit()
    return dict(conn.execute("SELECT * FROM en_error_log WHERE id=?", (cur.lastrowid,)).fetchone())


@router.delete("/errors/{err_id}")
def delete_error(err_id: int, conn=Depends(get_conn)):
    cur = conn.execute("DELETE FROM en_error_log WHERE id=? AND track=?", (err_id, TRACK))
    if not cur.rowcount:
        raise HTTPException(404)
    conn.commit()
    return {"ok": True}
