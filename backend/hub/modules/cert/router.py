"""REST /api/cert/* — Multi-certification module (ADR-038+): exam guide, bilingual lessons with progress tracking,
SRS flashcards, skill mastery stats, unseen-first weighted mock / fixed non-overlapping mock sets, and data-driven
capstone lab suggestions. Works automatically for any track registered with subject='cert' in profiles.PROFILES."""
import json
import os
import random
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ... import repo
from ...api import _latest_score, _sections_for, attempt_view, get_conn, AttemptStart
from ...learning import profiles, srs
from ..progress import store as progress_store
from . import content

router = APIRouter(prefix="/api/cert", tags=["cert"])


def _cert_track(track: str) -> str:
    if track not in profiles.PROFILES or profiles.PROFILES[track].get("subject") != "cert":
        raise HTTPException(404, f"Không có module chứng chỉ cho track '{track}'")
    return track


def _guide_opt(track: str) -> dict | None:
    return content.load_json(content.track_dir(track) / "exam_guide.json")


def _guide(track: str) -> dict:
    g = _guide_opt(track)
    if not g:
        raise HTTPException(404, f"Thiếu exam_guide.json cho {track}")
    return g


def _seen_question_ids(conn, track: str) -> set[str]:
    return {r[0] for r in conn.execute(
        "SELECT DISTINCT aa.question_id FROM attempt_answers aa "
        "JOIN exam_attempts ea ON ea.attempt_id=aa.attempt_id "
        "WHERE ea.track=? AND aa.answer IS NOT NULL", (track,))}


def _skill_stats(conn, track: str) -> dict[str, dict]:
    """Per-skill accuracy across all answered questions of a cert track."""
    buckets: dict[str, dict] = {}
    rows = conn.execute(
        "SELECT q.extra_json, aa.is_correct FROM attempt_answers aa "
        "JOIN exam_attempts ea ON ea.attempt_id=aa.attempt_id "
        "JOIN questions q ON q.question_id=aa.question_id "
        "WHERE ea.track=? AND aa.is_correct IS NOT NULL", (track,),
    )
    for extra_raw, is_ok in rows:
        extra = json.loads(extra_raw) if extra_raw else {}
        for sid in extra.get("skill_ids") or []:
            b = buckets.setdefault(sid, {"attempts": 0, "correct": 0})
            b["attempts"] += 1
            if is_ok:
                b["correct"] += 1
    out: dict[str, dict] = {}
    for sid, b in buckets.items():
        acc = round(100 * b["correct"] / b["attempts"], 1) if b["attempts"] else None
        out[sid] = {**b, "accuracy": acc, "status": "weak" if (acc is not None and acc < 72) else "solid"}
    return out


def weighted_sample(by_section: dict[str, list[dict]], weights: dict[str, int], limit: int,
                    rng: random.Random | None = None, seen_ids: set[str] | None = None) -> list[dict]:
    """Sample up to `limit` questions across domains proportionally to `weights` (e.g. 30/26/22/22).
    When `seen_ids` is provided, unseen questions in each domain are prioritized ahead of previously seen ones.
    If a domain has fewer questions than its quota, its shortfall is filled from remaining domains."""
    r = rng or random
    pools: dict[str, list[dict]] = {}
    for k, v in by_section.items():
        if not v:
            continue
        if seen_ids:
            unseen = [q for q in v if q.get("question_id") not in seen_ids]
            seen = [q for q in v if q.get("question_id") in seen_ids]
            pools[k] = r.sample(unseen, len(unseen)) + r.sample(seen, len(seen))
        else:
            pools[k] = r.sample(v, len(v))
    total_avail = sum(len(v) for v in pools.values())
    target = min(limit, total_avail)
    if target <= 0:
        return []
    total_w = sum(weights.get(k, 0) for k in pools) or len(pools)
    picked: list[dict] = []
    # 1. floor quota per domain
    remainders: list[tuple[float, str]] = []
    for k in sorted(pools):
        w = weights.get(k, 1 if total_w == len(pools) else 0)
        exact = target * w / total_w
        n = min(len(pools[k]), int(exact))
        picked += pools[k][:n]
        pools[k] = pools[k][n:]
        remainders.append((exact - int(exact), k))
    # 2. distribute rounding remainder to highest fractional parts, then any domain with questions left
    remainders.sort(reverse=True)
    for _, k in remainders:
        if len(picked) < target and pools[k]:
            picked.append(pools[k].pop(0))
    leftovers = [q for k in sorted(pools) for q in pools[k]]
    if len(picked) < target and leftovers:
        if seen_ids:
            unseen_l = [q for q in leftovers if q.get("question_id") not in seen_ids]
            seen_l = [q for q in leftovers if q.get("question_id") in seen_ids]
            ordered_l = r.sample(unseen_l, len(unseen_l)) + r.sample(seen_l, len(seen_l))
            picked += ordered_l[:target - len(picked)]
        else:
            picked += r.sample(leftovers, min(target - len(picked), len(leftovers)))
    r.shuffle(picked)
    return picked


def build_mock_sets(questions: list[dict], weights: dict[str, int], track: str,
                    mock_size: int = 65) -> list[list[dict]]:
    """Deterministically partition `questions` into non-overlapping domain-weighted mock sets of `mock_size`."""
    if len(questions) < mock_size:
        return []
    rng = random.Random(f"fixed-mock:{track}")
    by_dom: dict[str, list[dict]] = {}
    for q in sorted(questions, key=lambda x: x["question_id"]):
        by_dom.setdefault(q["section"], []).append(q)
    for k in by_dom:
        rng.shuffle(by_dom[k])
    n_sets = len(questions) // mock_size
    sets: list[list[dict]] = []
    for _ in range(n_sets):
        picked = weighted_sample(by_dom, weights, mock_size, rng=rng)
        used = {q["question_id"] for q in picked}
        by_dom = {k: [q for q in v if q["question_id"] not in used] for k, v in by_dom.items()}
        sets.append(picked)
    return sets


def _srs_summary(conn, track: str) -> dict:
    by = {r[0]: r[1] for r in conn.execute(
        "SELECT c.status, COUNT(*) FROM srs_cards c JOIN cards x ON x.id=c.entity_id AND c.entity_type='card' "
        "WHERE c.track=? AND x.verification_status!='rejected' GROUP BY 1", (track,))}
    due_now = conn.execute(
        "SELECT COUNT(*) FROM srs_cards c JOIN cards x ON x.id=c.entity_id AND c.entity_type='card' "
        "WHERE c.track=? AND x.verification_status!='rejected' AND c.due_at IS NOT NULL AND c.due_at<=?",
        (track, repo.iso())).fetchone()[0]
    return {
        "total": sum(by.values()),
        "new": by.get("new", 0),
        "learning": by.get("learning", 0),
        "reviewing": by.get("reviewing", 0),
        "mastered": by.get("mastered", 0),
        "due_now": due_now,
    }


def _card_row(r: dict) -> dict:
    data = json.loads(r.pop("data_json")) if r.get("data_json") else {}
    r["skill_id"] = data.get("skill_id")
    r["references"] = data.get("references", [])
    return r


@router.get("/tracks")
def list_cert_tracks(conn=Depends(get_conn)):
    """All registered certification tracks with content availability and study progress."""
    t_rows = {t["track"]: t for t in repo.list_tracks(conn)}
    out = []
    for tr in content.cert_tracks():
        prof = profiles.summary(tr)
        row = t_rows.get(tr, {})
        lessons = conn.execute(
            "SELECT COUNT(*) FROM lessons WHERE track=? AND verification_status!='rejected'", (tr,)
        ).fetchone()[0]
        lessons_done = conn.execute(
            "SELECT COUNT(*) FROM lesson_progress lp JOIN lessons l ON l.id=lp.lesson_id "
            "WHERE lp.track=? AND l.verification_status!='rejected'", (tr,)
        ).fetchone()[0]
        cards = conn.execute(
            "SELECT COUNT(*) FROM cards WHERE track=? AND verification_status!='rejected'", (tr,)
        ).fetchone()[0]
        q_tot, q_ver = conn.execute(
            "SELECT COUNT(*), COALESCE(SUM(q.verification_status='verified'), 0) "
            "FROM questions q JOIN exams e ON e.exam_id=q.exam_id "
            "WHERE e.track=? AND q.verification_status!='rejected'", (tr,)
        ).fetchone()
        has_guide = _guide_opt(tr) is not None
        out.append({
            **row, **prof,
            "has_content": has_guide or lessons > 0 or cards > 0 or q_tot > 0,
            "lessons": lessons, "lessons_completed": lessons_done,
            "cards": cards, "questions": q_tot, "verified_questions": q_ver,
        })
    return out


@router.get("/{track}/overview")
def overview(track: str, conn=Depends(get_conn)):
    _cert_track(track)
    g = _guide_opt(track)
    t_row = next((t for t in repo.list_tracks(conn) if t["track"] == track), None)
    prof = profiles.get(track)
    track_info = {**(t_row or {}), **profiles.summary(track)}
    l_by_task = {r[0]: (r[1], r[2]) for r in conn.execute(
        "SELECT l.unit, COUNT(*), SUM(lp.lesson_id IS NOT NULL) FROM lessons l "
        "LEFT JOIN lesson_progress lp ON lp.lesson_id=l.id "
        "WHERE l.track=? AND l.verification_status!='rejected' GROUP BY 1", (track,))}
    c_by_task = {r[0]: r[1] for r in conn.execute(
        "SELECT unit, COUNT(*) FROM cards WHERE track=? AND verification_status!='rejected' GROUP BY 1", (track,))}
    q_by_task = {r[0]: (r[1], r[2]) for r in conn.execute(
        "SELECT json_extract(q.extra_json,'$.task_id'), COUNT(*), SUM(q.verification_status='verified') "
        "FROM questions q JOIN exams e ON e.exam_id=q.exam_id "
        "WHERE e.track=? AND q.verification_status!='rejected' GROUP BY 1", (track,))}
    latest = _latest_score(conn, track)
    skill_stats = _skill_stats(conn, track)

    domains = []
    totals = {"lessons": 0, "lessons_completed": 0, "cards": 0, "questions": 0, "verified_questions": 0, "skills": 0}
    if g:
        for dm in g["domains"]:
            tasks = []
            dl = dlc = dc = dq = dvq = 0
            for t in dm["tasks"]:
                tid = t["id"]
                lc, lcomp = l_by_task.get(tid, (0, 0))
                cc = c_by_task.get(tid, 0)
                qc, vqc = q_by_task.get(tid, (0, 0))
                dl += lc; dlc += lcomp or 0; dc += cc; dq += qc; dvq += vqc or 0
                totals["skills"] += len(t["skills"])
                tasks.append({"id": tid, "title": t["title"], "skills": t["skills"],
                              "lessons": lc, "lessons_completed": lcomp or 0,
                              "cards": cc, "questions": qc, "verified_questions": vqc or 0})
            totals["lessons"] += dl; totals["lessons_completed"] += dlc
            totals["cards"] += dc; totals["questions"] += dq; totals["verified_questions"] += dvq
            domains.append({
                "key": dm["key"], "number": dm["number"], "weight": dm["weight"],
                "title": dm["title"], "source_url": dm.get("source_url"),
                "lessons": dl, "lessons_completed": dlc, "cards": dc, "questions": dq, "verified_questions": dvq,
                "performance": latest["by_section"].get(dm["key"]),
                "tasks": tasks,
            })
    else:
        for i, s in enumerate(prof["sections"], 1):
            domains.append({
                "key": s["key"], "number": i, "weight": s.get("weight", 0),
                "title": {"en": s["name"], "vi": s["name"]}, "source_url": None,
                "lessons": 0, "lessons_completed": 0, "cards": 0, "questions": 0, "verified_questions": 0,
                "performance": latest["by_section"].get(s["key"]),
                "tasks": [],
            })

    # Fixed non-overlapping mock sets metadata
    mock_size = (prof.get("single_block") or {}).get("questions", 65)
    weights = {s["key"]: s.get("weight", 0) for s in prof["sections"]}
    all_qs = repo.questions_where(conn, track=track)
    fixed_sets = build_mock_sets(all_qs, weights, track, mock_size=mock_size)
    attempts = repo.list_attempts(conn, limit=30, track=track)
    mock_latest: dict[int, dict] = {}
    for r in conn.execute(
        "SELECT attempt_id, config_json, submitted_at, result_json FROM exam_attempts "
        "WHERE track=? AND submitted_at IS NOT NULL ORDER BY submitted_at DESC", (track,)
    ):
        cfg = json.loads(r["config_json"]) if r["config_json"] else {}
        ms = (cfg.get("filter") or {}).get("mock_set")
        if isinstance(ms, int) and ms not in mock_latest:
            res = json.loads(r["result_json"]) if r["result_json"] else {}
            mock_latest[ms] = {
                "attempt_id": r["attempt_id"],
                "submitted_at": r["submitted_at"],
                "correct": res.get("correct"),
                "total": res.get("total"),
                "scaled": (res.get("readiness") or {}).get("total"),
            }
    mock_sets = [
        {"set_no": i, "questions": len(s), "latest": mock_latest.get(i)}
        for i, s in enumerate(fixed_sets, 1)
    ]

    weak_skills = [sid for sid, st in skill_stats.items() if st["status"] == "weak"]

    return {
        "has_content": g is not None,
        "track": track_info,
        "guide": {k: g.get(k) for k in ("exam_code", "source_url", "retrieved_at", "note_vi", "intro", "validates",
                                        "target_candidate", "out_of_scope_tasks", "response_types", "scoring",
                                        "in_scope_services")} if g else None,
        "domains": domains,
        "totals": totals,
        "srs": _srs_summary(conn, track),
        "exam": repo.exam_stats(conn, track),
        "attempts": attempts[:15],
        "labs": progress_store.labs(conn, track),
        "suggested_labs": content.load_labs(track),
        "skill_stats": skill_stats,
        "weak_skills_count": len(weak_skills),
        "mock_sets": mock_sets,
    }


@router.get("/{track}/guide")
def guide(track: str, conn=Depends(get_conn)):
    _cert_track(track)
    return _guide(track)


@router.get("/{track}/skills/stats")
def skills_stats(track: str, conn=Depends(get_conn)):
    _cert_track(track)
    return _skill_stats(conn, track)


@router.get("/{track}/lessons")
def list_lessons(track: str, section: str | None = None, unit: str | None = None, q: str | None = None,
                 conn=Depends(get_conn)):
    _cert_track(track)
    sql = ("SELECT l.id, l.track, l.section, l.unit, l.position, l.title_en, l.title_vi, l.data_json, "
           "l.verification_status, l.verified_by, lp.completed_at, lp.note AS learner_note "
           "FROM lessons l LEFT JOIN lesson_progress lp ON lp.lesson_id=l.id "
           "WHERE l.track=? AND l.verification_status!='rejected'")
    args: list = [track]
    if section:
        sql += " AND l.section=?"
        args.append(section)
    if unit:
        sql += " AND l.unit=?"
        args.append(unit)
    if q:
        sql += " AND (l.title_en LIKE ? OR l.title_vi LIKE ? OR l.data_json LIKE ?)"
        args += [f"%{q}%"] * 3
    out = []
    for r in repo.rows(conn.execute(sql + " ORDER BY l.section, l.unit, l.position, l.id", args)):
        d = json.loads(r.pop("data_json"))
        r["skill_ids"] = d.get("skill_ids", [])
        r["points_count"] = len(d.get("points", []))
        out.append(r)
    return out


@router.get("/{track}/lessons/{lesson_id}")
def lesson_detail(track: str, lesson_id: str, conn=Depends(get_conn)):
    _cert_track(track)
    r = conn.execute(
        "SELECT l.*, lp.completed_at, lp.note AS learner_note FROM lessons l "
        "LEFT JOIN lesson_progress lp ON lp.lesson_id=l.id WHERE l.track=? AND l.id=?",
        (track, lesson_id),
    ).fetchone()
    if not r:
        raise HTTPException(404, "Không có bài học này")
    d = dict(r)
    d.update(json.loads(d.pop("data_json")))
    d["issues"] = repo.issues_for(conn, "lesson", lesson_id)
    return d


class LessonProgressIn(BaseModel):
    completed: bool = True
    note: str | None = Field(None, max_length=2000)


@router.put("/{track}/lessons/{lesson_id}/progress")
def set_lesson_progress(track: str, lesson_id: str, body: LessonProgressIn, conn=Depends(get_conn)):
    _cert_track(track)
    exists = conn.execute("SELECT 1 FROM lessons WHERE track=? AND id=?", (track, lesson_id)).fetchone()
    if not exists:
        raise HTTPException(404, "Không có bài học này")
    if body.completed:
        now = repo.iso()
        note = body.note.strip() if body.note else None
        conn.execute(
            "INSERT INTO lesson_progress (lesson_id, track, completed_at, note) VALUES (?,?,?,?) "
            "ON CONFLICT (lesson_id) DO UPDATE SET completed_at=excluded.completed_at, note=excluded.note",
            (lesson_id, track, now, note),
        )
        conn.commit()
        return {"lesson_id": lesson_id, "completed": True, "completed_at": now, "note": note}
    conn.execute("DELETE FROM lesson_progress WHERE lesson_id=?", (lesson_id,))
    conn.commit()
    return {"lesson_id": lesson_id, "completed": False, "completed_at": None, "note": None}


@router.get("/{track}/cards/due")
def cards_due(track: str, section: str | None = None, unit: str | None = None,
              new_limit: int = Query(20, ge=0, le=500), shuffle: bool = False, intensive: bool = False,
              limit: int = Query(500, ge=1, le=1000), conn=Depends(get_conn)):
    _cert_track(track)
    base = ("SELECT c.*, x.section, x.unit, x.front_en, x.front_vi, x.back_en, x.back_vi, x.data_json, "
            "x.verification_status FROM srs_cards c JOIN cards x ON x.id=c.entity_id AND c.entity_type='card' "
            "WHERE c.track=? AND c.direction='front_back' AND x.verification_status!='rejected' ")
    args: list = [track]
    if section:
        base += "AND x.section=? "
        args.append(section)
    if unit:
        base += "AND x.unit=? "
        args.append(unit)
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
        (track, repo.iso(t.replace(hour=0, minute=0, second=0, microsecond=0))),
    ).fetchone()[0]
    rem = max(0, new_limit - new_today)
    new = repo.rows(conn.execute(base + f"AND c.due_at IS NULL ORDER BY {'RANDOM()' if shuffle else 'x.section, x.unit, x.position, x.id'} LIMIT ?",
                                 [*args, rem])) if rem else []
    return [_card_row(r) for r in due + new]


@router.get("/{track}/cards/cram")
def cards_cram(track: str, source: Literal["studied", "weak", "all"] = "all",
               n: int = Query(50, ge=1, le=500), section: str | None = None, unit: str | None = None,
               conn=Depends(get_conn)):
    _cert_track(track)
    base = ("SELECT c.*, x.section, x.unit, x.front_en, x.front_vi, x.back_en, x.back_vi, x.data_json, "
            "x.verification_status FROM srs_cards c JOIN cards x ON x.id=c.entity_id AND c.entity_type='card' "
            "WHERE c.track=? AND c.direction='front_back' AND x.verification_status!='rejected' ")
    args: list = [track]
    if section:
        base += "AND x.section=? "
        args.append(section)
    if unit:
        base += "AND x.unit=? "
        args.append(unit)
    where, order = repo.CRAM_SOURCES[source]
    return [_card_row(r) for r in repo.rows(conn.execute(base + where + f"ORDER BY {order} LIMIT ?", [*args, n]))]


class CertAttemptStart(BaseModel):
    mode: Literal["exam", "practice"] = "practice"
    weighted_mock: bool = False                      # 65-question domain-weighted exam
    mock_set: int | None = Field(None, ge=1, le=20)  # fixed non-overlapping mock set (1..N)
    section: str | None = Field(None, pattern=r"^[a-z_]{1,40}$")
    task_id: str | None = Field(None, pattern=r"^\d{1,2}\.\d{1,2}$")
    skill_id: str | None = Field(None, pattern=r"^\d{1,2}\.\d{1,2}\.\d{1,2}$")
    weak_skills_only: bool = False
    mistakes_only: bool = False
    unseen_first: bool = True
    limit: int = Field(20, ge=1, le=200)
    timing: Literal["none", "current", "custom"] = "none"
    time_limit_min: int | None = Field(None, ge=1, le=300)


@router.post("/{track}/attempts", status_code=201)
def start_cert_attempt(track: str, body: CertAttemptStart, conn=Depends(get_conn)):
    _cert_track(track)
    prof = profiles.get(track)
    sections = profiles.section_order(track)
    if body.section and body.section not in sections:
        raise HTTPException(422, f"Domain '{body.section}' không thuộc {prof['title_vi']}")
    if body.timing == "custom" and not body.time_limit_min:
        raise HTTPException(422, "timing=custom cần time_limit_min")

    ids = repo.mistake_question_ids(conn, track) if body.mistakes_only else None
    qs = repo.questions_where(conn, track=track, section=body.section,
                              mondai_type=body.task_id, ids=ids)
    def _q_skills(q: dict) -> list[str]:
        ex = q.get("extra")
        if ex is None and q.get("extra_json"):
            ex = json.loads(q["extra_json"])
        return (ex or {}).get("skill_ids") or []

    if body.skill_id:
        qs = [q for q in qs if body.skill_id in _q_skills(q)]
    if body.weak_skills_only:
        weak = {sid for sid, st in _skill_stats(conn, track).items() if st["status"] == "weak"}
        qs = [q for q in qs if weak.intersection(_q_skills(q))]
    if not qs:
        raise HTTPException(404, "Chưa có câu hỏi phù hợp trong ngân hàng của môn này")

    weights = {s["key"]: s.get("weight", 0) for s in prof["sections"]}
    mock_size = (prof.get("single_block") or {}).get("questions", 65)
    seen = _seen_question_ids(conn, track) if (body.unseen_first and not body.mistakes_only) else None

    if body.mock_set is not None:
        sets = build_mock_sets(qs, weights, track, mock_size=mock_size)
        if body.mock_set < 1 or body.mock_set > len(sets):
            raise HTTPException(404, f"Không có bộ đề Mock #{body.mock_set} (hiện có {len(sets)} bộ)")
        picked = sets[body.mock_set - 1]
        title = f"Mock #{body.mock_set} · {prof['title_vi']} ({len(picked)} câu)"
    elif body.weighted_mock and not body.section and not body.task_id and not body.skill_id and not body.mistakes_only and not body.weak_skills_only:
        by_dom: dict[str, list[dict]] = {}
        for q in qs:
            by_dom.setdefault(q["section"], []).append(q)
        picked = weighted_sample(by_dom, weights, body.limit, seen_ids=seen)
        title = f"Thi thử {prof['title_vi']} theo trọng số domain ({len(picked)} câu)"
    else:
        if seen:
            unseen = [q for q in qs if q["question_id"] not in seen]
            old = [q for q in qs if q["question_id"] in seen]
            pool = random.sample(unseen, len(unseen)) + random.sample(old, len(old))
            picked = pool[:min(body.limit, len(pool))]
        else:
            picked = random.sample(qs, min(body.limit, len(qs)))
        parts = [
            "Ôn câu sai" if body.mistakes_only else ("Ôn Skill yếu" if body.weak_skills_only else ("Thi thử" if body.mode == "exam" else "Luyện tập")),
            prof["title_vi"],
            profiles.section_name(track, body.section) if body.section else "",
            f"Task {body.task_id}" if body.task_id else "",
            f"Skill {body.skill_id}" if body.skill_id else "",
        ]
        title = " · ".join(p for p in parts if p) + f" ({len(picked)} câu)"

    start_cfg = AttemptStart(
        mode=body.mode, track=track, section=body.section, mondai_type=body.task_id,
        mistakes_only=body.mistakes_only, limit=len(picked), timing=body.timing,
        time_limit_min=body.time_limit_min,
    )
    attempt_id = f"ATT_{repo.now():%Y%m%d_%H%M%S}_{os.urandom(2).hex()}"
    config = {"filter": {**body.model_dump(), "track": track}, "sections": _sections_for(picked, start_cfg, None, track)}
    repo.create_attempt(conn, attempt_id, None, title, body.mode, config, track)
    conn.commit()
    return attempt_view(conn, attempt_id)
