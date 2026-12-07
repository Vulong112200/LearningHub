"""REST /api/cert/* — Certification module (ADR-038): exam guide, bilingual lessons, SRS flashcards, weighted mock /
domain practice, and capstone lab suggestions. Works for any track registered in content.TRACK_DIRS (starting with
AWS_DVA_C03)."""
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

# Suggested capstone labs from ROADMAP §3 Phase 2 (Java/Spring Boot developer profile). Learners log real evidence in
# lab_evidence (/api/progress/labs); these are only prompts linked to exam-guide tasks.
SUGGESTED_LABS: dict[str, list[dict]] = {
    "AWS_DVA_C03": [
        {"key": "api_lambda", "task_ref": "1.2",
         "title": "Serverless API: API Gateway + Lambda + DynamoDB + SQS DLQ",
         "summary_vi": "Dựng API bất đồng bộ bằng Lambda, Event Source Mapping, DynamoDB (partition/sort key + GSI) và DLQ/Destinations."},
        {"key": "spring_ecs_rds", "task_ref": "3.3",
         "title": "Spring Boot trên ECS Fargate + ALB + RDS PostgreSQL + S3",
         "summary_vi": "Đóng gói Docker lên ECR, triển khai ECS Fargate sau ALB, lưu tệp trên S3 dùng presigned URL, nối RDS trong private subnet."},
        {"key": "iam_secrets_kms", "task_ref": "2.1",
         "title": "IAM least privilege + Secrets Manager + KMS + Parameter Store",
         "summary_vi": "Bỏ credential cứng: dùng IAM role, đọc DB password từ Secrets Manager (xoay khoá), mã hoá bằng KMS, cấu hình theo môi trường qua Parameter Store / AppConfig."},
        {"key": "cicd_pipeline", "task_ref": "3.3",
         "title": "CI/CD tự động: CodeBuild + CodeDeploy (Blue/Green hoặc Canary) + CodePipeline",
         "summary_vi": "Tự động build, chạy unit/integration test, triển khai theo chiến lược canary/blue-green và rollback khi CloudWatch Alarm báo lỗi."},
        {"key": "observability", "task_ref": "4.2",
         "title": "Observability: Structured Logs + CloudWatch Logs Insights + X-Ray + Custom Metrics",
         "summary_vi": "Ghi JSON log có correlation ID, truy vấn bằng Logs Insights, bật X-Ray tracing xuyên API Gateway/Lambda/DynamoDB và đặt alarm."},
    ],
}


def _cert_track(track: str) -> str:
    if track not in content.TRACK_DIRS or track not in profiles.PROFILES:
        raise HTTPException(404, f"Không có module chứng chỉ cho track '{track}'")
    return track


def _guide(track: str) -> dict:
    g = content.load_json(content.TRACK_DIRS[track] / "exam_guide.json")
    if not g:
        raise HTTPException(404, f"Thiếu exam_guide.json cho {track}")
    return g


def weighted_sample(by_section: dict[str, list[dict]], weights: dict[str, int], limit: int,
                    rng: random.Random | None = None) -> list[dict]:
    """Sample up to `limit` questions across domains proportionally to `weights` (e.g. 30/26/22/22).
    If a domain has fewer questions than its quota, its shortfall is filled from remaining domains."""
    r = rng or random
    pools = {k: r.sample(v, len(v)) for k, v in by_section.items() if v}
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
        picked += r.sample(leftovers, min(target - len(picked), len(leftovers)))
    r.shuffle(picked)
    return picked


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


@router.get("/{track}/overview")
def overview(track: str, conn=Depends(get_conn)):
    _cert_track(track)
    g = _guide(track)
    t_row = next((t for t in repo.list_tracks(conn) if t["track"] == track), None)
    track_info = {**(t_row or {}), **profiles.summary(track)}
    l_by_task = {r[0]: (r[1], r[2]) for r in conn.execute(
        "SELECT unit, COUNT(*), SUM(verification_status='verified') FROM lessons "
        "WHERE track=? AND verification_status!='rejected' GROUP BY 1", (track,))}
    c_by_task = {r[0]: r[1] for r in conn.execute(
        "SELECT unit, COUNT(*) FROM cards WHERE track=? AND verification_status!='rejected' GROUP BY 1", (track,))}
    q_by_task = {r[0]: (r[1], r[2]) for r in conn.execute(
        "SELECT json_extract(q.extra_json,'$.task_id'), COUNT(*), SUM(q.verification_status='verified') "
        "FROM questions q JOIN exams e ON e.exam_id=q.exam_id "
        "WHERE e.track=? AND q.verification_status!='rejected' GROUP BY 1", (track,))}
    latest = _latest_score(conn, track)

    domains = []
    totals = {"lessons": 0, "cards": 0, "questions": 0, "verified_questions": 0, "skills": 0}
    for dm in g["domains"]:
        tasks = []
        dl = dc = dq = dvq = 0
        for t in dm["tasks"]:
            tid = t["id"]
            lc, _ = l_by_task.get(tid, (0, 0))
            cc = c_by_task.get(tid, 0)
            qc, vqc = q_by_task.get(tid, (0, 0))
            dl += lc; dc += cc; dq += qc; dvq += vqc or 0
            totals["skills"] += len(t["skills"])
            tasks.append({"id": tid, "title": t["title"], "skills": t["skills"],
                          "lessons": lc, "cards": cc, "questions": qc, "verified_questions": vqc or 0})
        totals["lessons"] += dl; totals["cards"] += dc; totals["questions"] += dq; totals["verified_questions"] += dvq
        domains.append({
            "key": dm["key"], "number": dm["number"], "weight": dm["weight"],
            "title": dm["title"], "source_url": dm.get("source_url"),
            "lessons": dl, "cards": dc, "questions": dq, "verified_questions": dvq,
            "performance": latest["by_section"].get(dm["key"]),
            "tasks": tasks,
        })

    return {
        "track": track_info,
        "guide": {k: g.get(k) for k in ("exam_code", "source_url", "retrieved_at", "note_vi", "intro", "validates",
                                        "target_candidate", "out_of_scope_tasks", "response_types", "scoring",
                                        "in_scope_services")},
        "domains": domains,
        "totals": totals,
        "srs": _srs_summary(conn, track),
        "exam": repo.exam_stats(conn, track),
        "attempts": repo.list_attempts(conn, limit=15, track=track),
        "labs": progress_store.labs(conn, track),
        "suggested_labs": SUGGESTED_LABS.get(track, []),
    }


@router.get("/{track}/guide")
def guide(track: str, conn=Depends(get_conn)):
    _cert_track(track)
    return _guide(track)


@router.get("/{track}/lessons")
def list_lessons(track: str, section: str | None = None, unit: str | None = None, q: str | None = None,
                 conn=Depends(get_conn)):
    _cert_track(track)
    sql = ("SELECT id, track, section, unit, position, title_en, title_vi, data_json, verification_status, verified_by "
           "FROM lessons WHERE track=? AND verification_status!='rejected'")
    args: list = [track]
    if section:
        sql += " AND section=?"
        args.append(section)
    if unit:
        sql += " AND unit=?"
        args.append(unit)
    if q:
        sql += " AND (title_en LIKE ? OR title_vi LIKE ? OR data_json LIKE ?)"
        args += [f"%{q}%"] * 3
    out = []
    for r in repo.rows(conn.execute(sql + " ORDER BY section, unit, position, id", args)):
        d = json.loads(r.pop("data_json"))
        r["skill_ids"] = d.get("skill_ids", [])
        r["points_count"] = len(d.get("points", []))
        out.append(r)
    return out


@router.get("/{track}/lessons/{lesson_id}")
def lesson_detail(track: str, lesson_id: str, conn=Depends(get_conn)):
    _cert_track(track)
    r = conn.execute("SELECT * FROM lessons WHERE track=? AND id=?", (track, lesson_id)).fetchone()
    if not r:
        raise HTTPException(404, "Không có bài học này")
    d = dict(r)
    d.update(json.loads(d.pop("data_json")))
    d["issues"] = repo.issues_for(conn, "lesson", lesson_id)
    return d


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
    weighted_mock: bool = False                      # 65-question domain-weighted exam (30/26/22/22)
    section: str | None = Field(None, pattern=r"^[a-z_]{1,40}$")
    task_id: str | None = Field(None, pattern=r"^\d+\.\d+$")
    mistakes_only: bool = False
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
    if not qs:
        raise HTTPException(404, "Chưa có câu hỏi phù hợp trong ngân hàng của môn này")

    if body.weighted_mock and not body.section and not body.task_id and not body.mistakes_only:
        by_dom: dict[str, list[dict]] = {}
        for q in qs:
            by_dom.setdefault(q["section"], []).append(q)
        weights = {s["key"]: s.get("weight", 0) for s in prof["sections"]}
        picked = weighted_sample(by_dom, weights, body.limit)
        title = f"Thi thử {prof['title_vi']} theo trọng số domain ({len(picked)} câu)"
    else:
        picked = random.sample(qs, min(body.limit, len(qs)))
        parts = ["Ôn câu sai" if body.mistakes_only else ("Thi thử" if body.mode == "exam" else "Luyện tập"),
                 prof["title_vi"],
                 profiles.section_name(track, body.section) if body.section else "",
                 f"Task {body.task_id}" if body.task_id else ""]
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
