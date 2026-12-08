"""Progress module tests (ADR-038): pure weekly/checklist/export logic + /api/progress/* CRUD and export.

Self-contained (:memory: DB), so it runs without local raw data."""
import csv
import io
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from hub import api, db, repo
from hub.modules.progress import logic


@pytest.fixture
def client():
    conn = db.connect(":memory:")
    api.set_conn(conn)
    yield TestClient(api.app), conn
    conn.close()


# ---------------------------------------------------------------- pure logic
def test_week_helpers_and_null_targets_stay_null():
    d = date(2026, 12, 9)  # Wednesday
    assert logic.week_start(d) == date(2026, 12, 7)
    assert logic.iso_week_label("2026-12-07") == "2026-W50"
    ws = logic.weeks_back(d, 3)
    assert ws == [date(2026, 11, 23), date(2026, 11, 30), date(2026, 12, 7)]
    assert logic.days_left(None, d) is None
    assert logic.days_left("2026-12-19", d) == 10
    assert logic.days_left("2026-12-06", d) == -3

    auto = logic.auto_minutes_by_day([
        {"track": "AWS_DVA_C03", "t": "2026-12-07T09:00:00+07:00"},
        {"track": "AWS_DVA_C03", "t": "2026-12-07T09:04:00+07:00"},   # +4 min
        {"track": "AWS_DVA_C03", "t": "2026-12-07T10:00:00+07:00"},   # >5 min gap -> new session
        {"track": "AWS_DVA_C03", "t": "2026-12-07T10:03:00+07:00"},   # +3 min -> total 7 min
    ])
    assert auto == {("AWS_DVA_C03", "2026-12-07"): 7}
    manual = [{"id": 1, "track": "AWS_DVA_C03", "date": "2026-12-08", "minutes": 53, "kind": "video", "note": "Udemy"}]

    rows_no_target = logic.week_rows(ws, auto, manual, "AWS_DVA_C03", None)
    assert rows_no_target[-1]["auto_minutes"] == 7
    assert rows_no_target[-1]["manual_minutes"] == 53
    assert rows_no_target[-1]["total_minutes"] == 60
    assert rows_no_target[-1]["target_minutes"] is None
    assert rows_no_target[-1]["adherence"] is None

    rows_with_target = logic.week_rows(ws, auto, manual, "AWS_DVA_C03", 2.0)
    assert rows_with_target[-1]["target_minutes"] == 120
    assert rows_with_target[-1]["adherence"] == 50

    ents = logic.study_session_entities(auto, manual)
    assert [e["source"] for e in ents] == ["auto", "manual"]


def test_mock_stable_and_checklist_missing_never_zero():
    practice = [{"mode": "practice", "readiness": {"likely_pass": True}}] * 5
    assert logic.mock_stable(practice)["value"] is None
    two_pass = [{"mode": "exam", "readiness": {"likely_pass": True}}] * 2
    assert logic.mock_stable(two_pass)["value"] is None
    three_pass = [{"mode": "exam", "readiness": {"likely_pass": True}}] * 3
    assert logic.mock_stable(three_pass)["value"] is True
    mixed = [{"mode": "exam", "readiness": {"likely_pass": True}},
             {"mode": "exam", "readiness": {"likely_pass": False}},
             {"mode": "exam", "readiness": {"likely_pass": True}}]
    assert logic.mock_stable(mixed)["value"] is False

    cl = logic.checklist(logic.mock_stable(two_pass), None, 0)
    assert [item["value"] for item in cl] == [None, None, None]
    cl2 = logic.checklist(logic.mock_stable(three_pass), True, 2)
    assert [item["value"] for item in cl2] == [True, True, True]


# ---------------------------------------------------------------- API CRUD + export
def test_overview_defaults_keep_missing_values_null(client):
    c, _ = client
    ov = c.get("/api/progress/overview?weeks=4").json()
    assert len(ov["weeks"]) == 4 and ov["review"] is None
    aws = next(t for t in ov["tracks"] if t["track"] == "AWS_DVA_C03")
    assert aws["exam_date"] is None and aws["days_left"] is None
    assert aws["weekly_target_hours"] is None and aws["self_explain"] is None
    assert aws["weeks"][-1]["target_minutes"] is None and aws["weeks"][-1]["adherence"] is None
    assert [x["value"] for x in aws["checklist"]] == [None, None, None]


def test_sessions_labs_scores_self_explain_and_reviews(client):
    c, _ = client
    today = repo.now().date()
    monday = logic.week_start(today).isoformat()
    tomorrow = (today + timedelta(days=1)).isoformat()

    # sessions
    assert c.post("/api/progress/sessions", json={
        "track": "AWS_DVA_C03", "date": tomorrow, "minutes": 30, "kind": "video",
    }).status_code == 422
    sid = c.post("/api/progress/sessions", json={
        "track": "AWS_DVA_C03", "date": today.isoformat(), "minutes": 90, "kind": "lab", "note": "Lambda + SQS",
    }).json()["id"]
    assert len(c.get("/api/progress/sessions?track=AWS_DVA_C03").json()) == 1

    # labs
    assert c.post("/api/progress/labs", json={
        "track": "AWS_DVA_C03", "title": "Bad URL", "url": "ftp://example.com", "done_at": today.isoformat(),
    }).status_code == 422
    lid = c.post("/api/progress/labs", json={
        "track": "AWS_DVA_C03", "title": "Serverless API", "task_ref": "1.2",
        "url": "https://github.com/example/lab", "done_at": today.isoformat(),
    }).json()["id"]

    # external scores
    assert c.post("/api/progress/scores", json={
        "track": "AWS_DVA_C03", "date": today.isoformat(), "kind": "official_practice",
        "score": 1100, "max_score": 1000,
    }).status_code == 422
    sc_id = c.post("/api/progress/scores", json={
        "track": "AWS_DVA_C03", "date": today.isoformat(), "kind": "real_exam",
        "score": 780, "max_score": 1000, "passed": True, "note": "AWS Skill Builder / Exam",
    }).json()["id"]

    # self-explain
    assert c.put("/api/progress/self-explain/AWS_DVA_C03", json={"value": True}).json()["value"] is True

    # weekly review
    tuesday = (logic.week_start(today) + timedelta(days=1)).isoformat()
    assert c.put(f"/api/progress/reviews/{tuesday}", json={"workload": "normal"}).status_code == 422
    assert c.put(f"/api/progress/reviews/{monday}", json={"priorities": ["a", "b", "c", "d"]}).status_code == 422
    rev = c.put(f"/api/progress/reviews/{monday}", json={
        "highlights": "Xong lab Lambda", "workload": "high", "priorities": ["IAM", "DynamoDB"],
    }).json()
    assert rev["week"] == monday and rev["workload"] == "high" and rev["priorities"] == ["IAM", "DynamoDB"]
    assert len(c.get("/api/progress/reviews").json()) == 1

    # overview reflects everything
    c.patch("/api/tracks/AWS_DVA_C03", json={"weekly_target_hours": 3})
    ov = c.get("/api/progress/overview?weeks=4").json()
    aws = next(t for t in ov["tracks"] if t["track"] == "AWS_DVA_C03")
    assert aws["weeks"][-1]["manual_minutes"] == 90
    assert aws["weeks"][-1]["adherence"] == 50
    cl = {x["key"]: x["value"] for x in aws["checklist"]}
    assert cl["self_explain"] is True and cl["lab"] is True and cl["mock_stable"] is None
    assert ov["review"]["highlights"] == "Xong lab Lambda"

    # export JSON & CSV
    exp = c.get("/api/progress/export?format=json").json()
    assert set(exp) >= {"StudySession", "ExamAttempt", "Certification", "Review", "exported_at", "timezone"}
    assert len(exp["StudySession"]) == 1 and exp["StudySession"][0]["minutes"] == 90
    assert len(exp["ExamAttempt"]) == 1 and exp["ExamAttempt"][0]["estimated_score"] == 780
    cert_aws = next(x for x in exp["Certification"] if x["id"] == "AWS_DVA_C03")
    assert cert_aws["result_score"] == 780 and cert_aws["result_passed"] is True
    assert exp["Review"][0]["study_hours"]["AWS_DVA_C03"]["actual_hours"] == 1.5

    assert c.get("/api/progress/export?format=csv").status_code == 422
    for ent in ("StudySession", "ExamAttempt", "Certification", "Review"):
        resp = c.get(f"/api/progress/export?format=csv&entity={ent}")
        assert resp.status_code == 200 and resp.text.startswith("\ufeff")
        rows = list(csv.DictReader(io.StringIO(resp.text.lstrip("\ufeff"))))
        assert len(rows) >= 1

    # delete works
    assert c.delete(f"/api/progress/sessions/{sid}").status_code == 200
    assert c.delete(f"/api/progress/sessions/{sid}").status_code == 404
    assert c.delete(f"/api/progress/labs/{lid}").status_code == 200
    assert c.delete(f"/api/progress/scores/{sc_id}").status_code == 200


def test_personal_roadmap_get_put_validation_and_reset(client):
    c, _ = client
    rm = c.get("/api/progress/roadmap").json()
    assert len(rm["phases"]) >= 7
    assert len(rm["milestones"]) >= 10
    assert any(f["current_vnd"] is None for f in rm["funds"])

    # update milestone status + decision + fund
    rm["milestones"][0]["status"] = "done"
    rm["decisions"][0]["status"] = "decided"
    rm["decisions"][0]["decision"] = "Công ty hỗ trợ 100% lệ phí AWS"
    rm["funds"][0]["current_vnd"] = 50_000_000
    saved = c.put("/api/progress/roadmap", json=rm).json()
    assert saved["milestones"][0]["status"] == "done"
    assert saved["decisions"][0]["status"] == "decided"
    assert saved["funds"][0]["current_vnd"] == 50_000_000

    # persisted on re-read
    again = c.get("/api/progress/roadmap").json()
    assert again["milestones"][0]["status"] == "done"
    assert again["funds"][0]["current_vnd"] == 50_000_000

    # duplicate milestone id rejected
    bad = dict(again)
    bad["milestones"] = [again["milestones"][0], again["milestones"][0]]
    assert c.put("/api/progress/roadmap", json=bad).status_code == 422

    # reset restores default seed
    reset = c.post("/api/progress/roadmap/reset").json()
    assert reset["milestones"][0]["status"] == "in_progress"
    assert reset["funds"][0]["current_vnd"] is None
