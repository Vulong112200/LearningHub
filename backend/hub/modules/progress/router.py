"""REST /api/progress/* — the Progress module (ADR-038): study time per week × track (in-app time is estimated from
activity, outside time is entered by hand), exam countdown, mock trend, phase-change checklist, weekly review, lab
evidence, outside scores, and export as JSON/CSV with the entity names of the learner's management spec."""
import csv
import io
import json
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from ... import repo
from ...api import TrackId, get_conn
from ...learning import profiles
from . import logic, roadmap, store

router = APIRouter(prefix="/api/progress", tags=["progress"])


def _today() -> date:
    return repo.now().date()


def _auto(conn, since: date) -> dict:
    return logic.auto_minutes_by_day(repo.activity(conn, since.isoformat()))


@router.get("/overview")
def overview(weeks: int = Query(8, ge=1, le=52), conn=Depends(get_conn)):
    today = _today()
    ws = logic.weeks_back(today, weeks)
    auto = _auto(conn, ws[0])
    manual = store.sessions(conn, ws[0].isoformat())
    out = []
    for t in repo.list_tracks(conn):
        if t["track"] not in profiles.PROFILES:
            continue
        trend = repo.attempt_trend(conn, limit=30, track=t["track"])
        stable = logic.mock_stable(trend)
        labs = store.labs(conn, t["track"])
        p = profiles.get(t["track"])
        out.append({
            **t, "level": p["level"], "provider": p.get("provider"), "readiness_kind": p["readiness"]["kind"],
            "days_left": logic.days_left(t["exam_date"], today),
            "weeks": logic.week_rows(ws, auto, manual, t["track"], t["weekly_target_hours"]),
            "mock_trend": [a for a in trend if a["mode"] == "exam"][-12:],
            "practice_count": sum(1 for a in trend if a["mode"] == "practice"),
            "external_scores": store.scores(conn, t["track"]),
            "labs": labs,
            "self_explain": store.self_explain(conn, t["track"]),
            "checklist": logic.checklist(stable, store.self_explain(conn, t["track"]), len(labs)),
        })
    this_week = logic.week_start(today).isoformat()
    return {"today": today.isoformat(), "this_week": this_week, "weeks": [w.isoformat() for w in ws],
            "tracks": out, "review": store.get_review(conn, this_week)}


# ---------- manual study sessions ----------
class SessionIn(BaseModel):
    track: TrackId
    date: date
    minutes: int = Field(ge=1, le=1440)
    kind: Literal["app", "video", "lab", "docs", "reading", "other"] = "other"
    note: str | None = Field(None, max_length=500)


@router.get("/sessions")
def sessions(days: int = Query(56, ge=1, le=3660), track: TrackId | None = None, conn=Depends(get_conn)):
    return store.sessions(conn, (_today() - timedelta(days=days - 1)).isoformat(), track)


@router.post("/sessions", status_code=201)
def add_session(body: SessionIn, conn=Depends(get_conn)):
    if body.date > _today():
        raise HTTPException(422, "Không ghi giờ học cho ngày trong tương lai")
    rid = store.add_session(conn, {**body.model_dump(), "date": body.date.isoformat()})
    conn.commit()
    return {"id": rid}


@router.delete("/sessions/{rid}")
def delete_session(rid: int, conn=Depends(get_conn)):
    if not store.delete_session(conn, rid):
        raise HTTPException(404)
    conn.commit()
    return {"ok": True}


# ---------- lab evidence ----------
class LabIn(BaseModel):
    track: TrackId
    title: str = Field(min_length=1, max_length=200)
    task_ref: str | None = Field(None, max_length=50)
    url: str | None = Field(None, pattern=r"^https?://", max_length=500)
    note: str | None = Field(None, max_length=1000)
    done_at: date


@router.post("/labs", status_code=201)
def add_lab(body: LabIn, conn=Depends(get_conn)):
    rid = store.add_lab(conn, {**body.model_dump(), "done_at": body.done_at.isoformat()})
    conn.commit()
    return {"id": rid}


@router.delete("/labs/{rid}")
def delete_lab(rid: int, conn=Depends(get_conn)):
    if not store.delete_lab(conn, rid):
        raise HTTPException(404)
    conn.commit()
    return {"ok": True}


# ---------- scores from outside the app ----------
class ScoreIn(BaseModel):
    track: TrackId
    date: date
    kind: Literal["official_practice", "external_mock", "real_exam"]
    score: float = Field(ge=0)
    max_score: float = Field(gt=0)
    passed: bool | None = None
    note: str | None = Field(None, max_length=500)


@router.post("/scores", status_code=201)
def add_score(body: ScoreIn, conn=Depends(get_conn)):
    if body.score > body.max_score:
        raise HTTPException(422, "Điểm lớn hơn điểm tối đa")
    d = body.model_dump()
    d.update(date=body.date.isoformat(), passed=None if body.passed is None else int(body.passed))
    rid = store.add_score(conn, d)
    conn.commit()
    return {"id": rid}


@router.delete("/scores/{rid}")
def delete_score(rid: int, conn=Depends(get_conn)):
    if not store.delete_score(conn, rid):
        raise HTTPException(404)
    conn.commit()
    return {"ok": True}


# ---------- self assessment (phase checklist) ----------
class SelfExplain(BaseModel):
    value: bool | None


@router.put("/self-explain/{track}")
def put_self_explain(track: TrackId, body: SelfExplain, conn=Depends(get_conn)):
    store.set_self_explain(conn, track, body.value)
    conn.commit()
    return {"track": track, "value": body.value}


# ---------- weekly review ----------
class ReviewIn(BaseModel):
    highlights: str | None = Field(None, max_length=4000)
    done: str | None = Field(None, max_length=4000)
    unfinished: str | None = Field(None, max_length=4000)
    obstacles: str | None = Field(None, max_length=4000)
    priorities: list[str] = Field(default_factory=list, max_length=3)
    workload: Literal["light", "normal", "high"] | None = None
    note: str | None = Field(None, max_length=4000)


def _monday(week: str) -> str:
    try:
        d = date.fromisoformat(week)
    except ValueError:
        raise HTTPException(422, "Tuần phải là ngày YYYY-MM-DD")
    if d.weekday() != 0:
        raise HTTPException(422, "Tuần được ghi bằng ngày thứ Hai đầu tuần")
    return week


@router.get("/reviews")
def reviews(conn=Depends(get_conn)):
    return store.reviews(conn)


@router.get("/reviews/{week}")
def review(week: str, conn=Depends(get_conn)):
    return store.get_review(conn, _monday(week))


@router.put("/reviews/{week}")
def put_review(week: str, body: ReviewIn, conn=Depends(get_conn)):
    store.put_review(conn, _monday(week), body.model_dump())
    conn.commit()
    return store.get_review(conn, week)


# ---------- personal development roadmap (Personal_Development_System) ----------
class RoadmapMilestone(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    phase_id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=300)
    pillar: Literal["technical", "language", "management", "business", "life"]
    status: Literal["planned", "in_progress", "done", "blocked"] = "planned"
    target_date: str | None = Field(None, max_length=40)
    deliverable: str | None = Field(None, max_length=500)
    hub_href: str | None = Field(None, max_length=200)
    track: TrackId | None = None
    note: str | None = Field(None, max_length=1000)


class RoadmapDecision(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    category: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=300)
    status: Literal["open", "decided"] = "open"
    decision: str = Field(default="", max_length=1000)


class RoadmapFund(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=150)
    horizon: str = Field(default="", max_length=150)
    current_vnd: int | None = Field(None, ge=0)
    target_vnd: int | None = Field(None, ge=0)
    note: str = Field(default="", max_length=500)


class RoadmapIn(BaseModel):
    version: int = 2
    updated_at: str | None = None
    profile: dict
    vision: dict
    gantt_tracks: dict = Field(default_factory=dict)
    monthly_plans: dict = Field(default_factory=dict)
    phases: list[dict]
    milestones: list[RoadmapMilestone]
    decisions: list[RoadmapDecision] = Field(default_factory=list)
    funds: list[RoadmapFund] = Field(default_factory=list)


@router.get("/roadmap")
def get_roadmap(conn=Depends(get_conn)):
    return roadmap.get_roadmap(conn)


@router.put("/roadmap")
def put_roadmap(body: RoadmapIn, conn=Depends(get_conn)):
    ids = [m.id for m in body.milestones]
    if len(ids) != len(set(ids)):
        raise HTTPException(422, "id cột mốc trong lộ trình phải khác nhau")
    saved = roadmap.save_roadmap(conn, body.model_dump())
    conn.commit()
    return saved


@router.post("/roadmap/reset")
def reset_roadmap(conn=Depends(get_conn)):
    data = roadmap.reset_roadmap(conn)
    conn.commit()
    return data


# ---------- export (entity names of 06_personal_management_system_spec.md §5) ----------
ENTITIES = ("StudySession", "ExamAttempt", "Certification", "Review")


def _entities(conn) -> dict:
    first = conn.execute("SELECT MIN(t) FROM (SELECT reviewed_at AS t FROM review_log UNION ALL "
                         "SELECT answered_at FROM attempt_answers WHERE answered_at IS NOT NULL)").fetchone()[0]
    auto = _auto(conn, logic.parse_day(first) if first else _today())
    manual = store.sessions(conn)
    certs = []
    for t in repo.list_tracks(conn):
        if t["track"] not in profiles.PROFILES:
            continue
        p = profiles.get(t["track"])
        real = [s for s in store.scores(conn, t["track"]) if s["kind"] == "real_exam"]
        certs.append({"id": t["track"], "name": p["title_vi"], "provider": p.get("provider"), "level": p["level"],
                      "exam_version": t["track"], "planned_exam_date": t["exam_date"],
                      "weekly_target_hours": t["weekly_target_hours"], "active": bool(t["active"]),
                      "result_score": real[-1]["score"] if real else None,
                      "result_passed": None if not real or real[-1]["passed"] is None else bool(real[-1]["passed"]),
                      "official_urls": " ".join(p["sources"])})
    reviews_out = []
    for r in store.reviews(conn, limit=1000):
        days = {(date.fromisoformat(r["week"]) + timedelta(days=i)).isoformat() for i in range(7)}
        hours = {}
        for t in certs:
            a = sum(v for (tr, d), v in auto.items() if tr == t["id"] and d in days)
            m = sum(s["minutes"] for s in manual if s["track"] == t["id"] and s["date"] in days)
            hours[t["id"]] = {"planned_hours": t["weekly_target_hours"], "actual_hours": round((a + m) / 60, 2)}
        reviews_out.append({"id": logic.iso_week_label(r["week"]), "type": "weekly", "week_start": r["week"],
                            **{k: r[k] for k in ("highlights", "done", "unfinished", "obstacles", "workload", "note")},
                            "priorities": r["priorities"], "study_hours": hours, "updated_at": r["updated_at"]})
    return {"StudySession": logic.study_session_entities(auto, manual), "ExamAttempt": store.exam_attempt_entities(conn),
            "Certification": certs, "Review": reviews_out}


@router.get("/export")
def export(format: Literal["json", "csv"] = "json", entity: Literal[ENTITIES] | None = None,  # type: ignore[valid-type]
           conn=Depends(get_conn)):
    data = _entities(conn)
    stamp = f"{repo.now():%Y%m%d-%H%M}"
    if format == "json":
        body = data if entity is None else {entity: data[entity]}
        return {"exported_at": repo.iso(), "timezone": "Asia/Ho_Chi_Minh",
                "note": "Giờ học trong app (source=auto) là ước tính từ hoạt động; ô trống = chưa nhập, không phải 0.",
                **body}
    if entity is None:
        raise HTTPException(422, "CSV cần chọn entity: " + ", ".join(ENTITIES))
    rows = data[entity]
    buf = io.StringIO()
    cols = list(dict.fromkeys(k for r in rows for k in r)) or ["id"]
    w = csv.DictWriter(buf, fieldnames=cols, extrasaction="ignore")
    w.writeheader()
    for r in rows:
        w.writerow({k: _cell(v) for k, v in r.items()})
    return Response("﻿" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{entity}-{stamp}.csv"'})


def _cell(v):
    return json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v
