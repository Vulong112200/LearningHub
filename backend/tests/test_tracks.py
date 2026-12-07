"""Learning tracks (ADR-037): one hub, several exams. Track-scoped queries, exam profiles (timing, scoring, readiness),
multiple-response questions, and the migration of databases from before tracks existed.

These tests build their own small database, so they do not need the local raw data (data/raw, transcribed papers)."""
import json
import re
import shutil
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from hub import api, db, repo
from hub.learning import exam as examlib
from hub.learning import profiles

AWS = "AWS_DVA_C03"


def _exam(conn, exam_id, track, title):
    conn.execute("INSERT INTO exams (exam_id, title, level, exam_type, source_type, is_official, data_json, track, "
                 "verification_status) VALUES (?,?,?,?,?,?,?,?,?)",
                 (exam_id, title, profiles.get(track)["level"], "question_bank", "AI_GENERATED", 0, "{}", track, "verified"))


def _q(conn, qid, exam_id, section, correct, n_options=4, extra=None, answer_type="single_choice"):
    conn.execute(
        "INSERT INTO questions (question_id, exam_id, section, section_id, mondai_no, mondai_type, number, question_text, "
        "options, correct_answer, answer_type, extra_json, explanation_vi, explanation_origin, verification_status) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (qid, exam_id, section, section, 1, section, 1, f"Câu {qid}",
         json.dumps([{"option_id": str(i), "text": f"Lựa chọn {i}"} for i in range(1, n_options + 1)]),
         json.dumps(correct), answer_type, json.dumps(extra or {}), f"Giải thích {qid}", "AI_GENERATED", "verified"))


@pytest.fixture
def hub():
    conn = db.connect(":memory:")
    _exam(conn, "BANK_N5_T", "JLPT_N5", "N5 test bank")
    _q(conn, "Q_N5_V1", "BANK_N5_T", "vocabulary", ["1"])
    _q(conn, "Q_N5_V2", "BANK_N5_T", "vocabulary", ["2"])
    _q(conn, "Q_N5_L1", "BANK_N5_T", "listening", ["3"])
    _exam(conn, "BANK_AWS_T", AWS, "AWS test bank")
    _q(conn, "Q_AWS_D1", "BANK_AWS_T", "development", ["2"], extra={"task_id": "1.2", "references": [
        {"title": "Lambda", "url": "https://docs.aws.amazon.com/lambda/latest/dg/welcome.html"}]})
    _q(conn, "Q_AWS_S1", "BANK_AWS_T", "security", ["1", "4"], n_options=5, answer_type="multiple_choice",
       extra={"task_id": "2.1", "select_count": 2})
    _q(conn, "Q_AWS_T1", "BANK_AWS_T", "troubleshooting", ["3"], extra={"task_id": "4.1"})
    conn.commit()
    api.set_conn(conn)
    yield TestClient(api.app), conn
    conn.close()


# ---------------------------------------------------------------- profiles / pure scoring
def test_every_track_has_a_profile_and_a_row():
    conn = db.connect(":memory:")
    assert {t["track"] for t in repo.list_tracks(conn)} == set(profiles.PROFILES)
    for t, p in profiles.PROFILES.items():
        assert p["sources"] and all(u.startswith("https://") for u in p["sources"]), t
        assert p["readiness"]["kind"] in ("jlpt", "scaled", "band10")
    aws = profiles.get(AWS)
    assert sum(s["weight"] for s in aws["sections"]) == 100 and aws["single_block"]["questions"] == 65


def test_jlpt_n5_defaults_unchanged():
    assert examlib.CURRENT_TIMING_MIN == {"vocabulary": 20, "grammar_reading": 40, "listening": 30}
    assert examlib.SECTION_ORDER == ("vocabulary", "grammar_reading", "listening")
    by = {"vocabulary": {"total": 10, "correct": 5}, "listening": {"total": 10, "correct": 5}}
    assert examlib.readiness(by) == {**examlib.readiness(by, "JLPT_N5")}
    r = examlib.readiness(by)
    assert (r["language_knowledge_reading"], r["listening"], r["total"]) == (60, 30, 90)
    assert r["thresholds"] == {"total": 80, "language_knowledge_reading": 38, "listening": 19} and r["likely_pass"]


def test_n4_uses_its_own_pass_mark():
    by = {"vocabulary": {"total": 10, "correct": 7}, "listening": {"total": 10, "correct": 3}}   # 84 + 18
    n5, n4 = examlib.readiness(by, "JLPT_N5"), examlib.readiness(by, "JLPT_N4")
    assert n5["total"] == n4["total"] == 102
    assert n5["likely_pass"] is False and n4["likely_pass"] is False                     # listening below 19
    by["listening"]["correct"] = 4                                                         # 84 + 24 = 108
    assert examlib.readiness(by, "JLPT_N4")["likely_pass"] is True
    by["vocabulary"]["correct"] = 5; by["listening"]["correct"] = 3.5                      # 60 + 21 = 81
    assert examlib.readiness(by, "JLPT_N5")["likely_pass"] is True and examlib.readiness(by, "JLPT_N4")["likely_pass"] is False


def test_scaled_and_band10_readiness():
    r = examlib.readiness({"development": {"total": 40, "correct": 30}, "security": {"total": 25, "correct": 19}}, AWS)
    assert r["kind"] == "scaled" and r["total"] == round(100 + 900 * 49 / 65) and r["likely_pass"] is True
    assert "không phải điểm thi chính thức" in r["label"]
    assert examlib.readiness({}, AWS)["total"] is None
    v = examlib.readiness({"listening": {"total": 35, "correct": 18}, "reading": {"total": 40, "correct": 18}}, "VSTEP_B1")
    assert v["skills"] == {"listening": 5.0, "reading": 4.5} and v["total"] == 5.0 and v["band"] == "B1"
    assert v["likely_pass"] is True
    low = examlib.readiness({"reading": {"total": 40, "correct": 10}}, "VSTEP_B1")
    assert low["band"] is None and low["likely_pass"] is False


def test_multiple_response_needs_every_correct_option():
    assert examlib.is_correct(["4", "1"], ["1", "4"]) is True
    assert examlib.is_correct(["1"], ["1", "4"]) is False
    assert examlib.is_correct(["1", "4", "5"], ["1", "4"]) is False


# ---------------------------------------------------------------- API scoping
def test_exam_lists_and_tracks_endpoint_are_scoped(hub):
    c, _ = hub
    n5 = c.get("/api/exams").json()
    aws = c.get(f"/api/exams?track={AWS}").json()
    assert {b["section"] for b in n5["bank"]} == {"vocabulary", "listening"}
    assert {b["section"] for b in aws["bank"]} == {"development", "security", "troubleshooting"}
    assert c.get("/api/exams?track=NOPE").status_code == 422
    t = c.get("/api/tracks").json()
    assert {x["track"] for x in t} == set(profiles.PROFILES) and t[0]["track"] == "JLPT_N5"
    assert t[0]["exam_date"] is None and t[0]["weekly_target_hours"] is None          # unset stays unset, never 0
    r = c.patch(f"/api/tracks/{AWS}", json={"exam_date": "2027-05-29", "weekly_target_hours": 6}).json()
    assert r["exam_date"] == "2027-05-29" and r["weekly_target_hours"] == 6 and r["subject"] == "cert"
    assert c.patch(f"/api/tracks/{AWS}", json={"exam_date": None}).json()["exam_date"] is None


def test_aws_attempt_is_one_block_with_pro_rata_time_and_multi_select(hub):
    c, conn = hub
    a = c.post("/api/attempts", json={"track": AWS, "mode": "exam", "timing": "current", "limit": 10}).json()
    assert a["track"] == AWS and len(a["sections"]) == 1
    assert {q["question_id"] for q in a["questions"]} == {"Q_AWS_D1", "Q_AWS_S1", "Q_AWS_T1"}   # no N5 question
    assert a["sections"][0]["duration_sec"] == round(130 * 60 * 3 / 65)
    multi = next(q for q in a["questions"] if q["question_id"] == "Q_AWS_S1")
    assert multi["answer_type"] == "multiple_choice" and multi["extra"]["select_count"] == 2
    assert "correct_answer" not in multi and "references" not in multi["extra"]               # exam mode hides
    aid = a["attempt_id"]
    assert c.put(f"/api/attempts/{aid}/answers/Q_AWS_S1", json={"answer": ["4", "1"]}).status_code == 200
    assert c.put(f"/api/attempts/{aid}/answers/Q_AWS_D1", json={"answer": ["2", "3"]}).status_code == 200
    res = c.post(f"/api/attempts/{aid}/submit").json()
    r = res["result"]
    assert r["per_question"] == {"Q_AWS_S1": "correct", "Q_AWS_D1": "incorrect", "Q_AWS_T1": "unanswered"}
    assert set(r["by_section"]) == {"development", "security", "troubleshooting"}
    assert r["readiness"]["kind"] == "scaled" and r["readiness"]["total"] == 400
    d1 = next(q for q in res["questions"] if q["question_id"] == "Q_AWS_D1")
    assert d1["extra"]["references"][0]["url"].startswith("https://docs.aws.amazon.com/")
    # mistakes stay inside their track
    assert c.get(f"/api/exams?track={AWS}").json()["mistakes"] == 1
    assert c.get("/api/exams").json()["mistakes"] == 0
    m = c.post("/api/attempts", json={"track": AWS, "mode": "practice", "mistakes_only": True}).json()
    assert [q["question_id"] for q in m["questions"]] == ["Q_AWS_D1"]
    assert [h["attempt_id"] for h in c.get(f"/api/attempts?track={AWS}").json()][-1] == aid
    assert c.get("/api/attempts").json() == []


def test_n5_attempt_keeps_jlpt_sections_and_timing(hub):
    c, _ = hub
    a = c.post("/api/attempts", json={"mode": "exam", "timing": "current", "limit": 10}).json()
    assert a["track"] == "JLPT_N5" and [s["section"] for s in a["sections"]] == ["vocabulary", "listening"]
    assert [s["duration_sec"] for s in a["sections"]] == [1200, 1800]
    assert {q["question_id"] for q in a["questions"]} == {"Q_N5_V1", "Q_N5_V2", "Q_N5_L1"}
    res = c.post(f"/api/attempts/{a['attempt_id']}/submit").json()
    assert res["result"]["readiness"]["kind"] == "jlpt"
    # a stored exam uses its own track even when the body does not say so
    b = c.post("/api/attempts", json={"exam_id": "BANK_AWS_T", "mode": "practice"}).json()
    assert b["track"] == AWS and len(b["sections"]) == 1


def test_invalid_section_or_japanese_only_filter_on_other_track(hub):
    c, _ = hub
    assert c.post("/api/attempts", json={"track": AWS, "section": "listening"}).status_code == 422
    assert c.post("/api/attempts", json={"track": AWS, "section": "security", "mode": "practice"}).status_code == 201
    assert c.post("/api/attempts", json={"track": AWS, "weak_points": True}).status_code == 422
    assert c.post("/api/attempts", json={"section": "development"}).status_code == 422


def test_activity_and_dashboard_split_by_track(hub):
    c, conn = hub
    a = c.post("/api/attempts", json={"track": AWS, "mode": "practice"}).json()
    c.put(f"/api/attempts/{a['attempt_id']}/answers/Q_AWS_T1", json={"answer": ["3"]})
    assert len(repo.activity(conn, track=AWS)) == 1 and repo.activity(conn, track="JLPT_N5") == []
    assert len(repo.activity(conn)) == 1
    assert c.get("/api/stats/dashboard").json()["done_today"] == 0
    assert c.get(f"/api/stats/dashboard?track={AWS}").json()["done_today"] == 1
    assert c.get(f"/api/stats/analytics?track={AWS}").json()["track"] == AWS


# ---------------------------------------------------------------- migration of older databases
def _old_schema() -> str:
    s = db.SCHEMA[:db.SCHEMA.index("-- Progress module (ADR-038)")]
    s = re.sub(r"\n\s*track TEXT NOT NULL DEFAULT 'JLPT_N5',[^\n]*", "", s)
    s = s.replace("result_json TEXT,\n  track TEXT NOT NULL DEFAULT 'JLPT_N5'\n", "result_json TEXT\n")
    s = s.replace("'jp_vi','vi_jp','front_back'", "'jp_vi','vi_jp'")
    s = s[:s.index("-- Learning tracks (ADR-037)")] + s[s.index("CREATE TABLE IF NOT EXISTS settings ("):]
    assert "track TEXT" not in s and "'front_back'" not in s
    return s


def test_migration_widens_srs_directions_and_keeps_cards(tmp_path):
    path = tmp_path / "old.sqlite"
    old = sqlite3.connect(path)
    old.executescript(_old_schema())
    old.execute("INSERT INTO srs_cards (card_id, entity_type, entity_id, direction, reps) VALUES (7,'kanji','KAN_1','jp_vi',2)")
    old.execute("INSERT INTO review_log (card_id, rating, reviewed_at) VALUES (7,'good','2026-12-01T10:00:00+07:00')")
    old.execute("INSERT INTO exam_attempts (attempt_id, title, mode, config_json, started_at) "
                "VALUES ('ATT_old','x','exam','{\"sections\":[]}','2026-12-01')")
    old.commit()
    old.close()
    conn = db.connect(path)
    card = repo.get_card(conn, 7)
    assert card["track"] == "JLPT_N5" and card["reps"] == 2
    assert conn.execute("SELECT track FROM exam_attempts").fetchone()[0] == "JLPT_N5"
    assert conn.execute("SELECT COUNT(*) FROM review_log JOIN srs_cards USING (card_id)").fetchone()[0] == 1
    conn.execute("INSERT INTO srs_cards (entity_type, entity_id, direction, track) VALUES ('card','AWS_1','front_back',?)",
                 (AWS,))
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    db.migrate(conn)                                                   # second run is a no-op
    assert conn.execute("SELECT COUNT(*) FROM srs_cards").fetchone()[0] == 2


REAL_DB = db.DEFAULT_DB


@pytest.mark.skipif(not Path(REAL_DB).exists(), reason="no local learner database")
def test_real_database_copy_migrates_without_changing_n5_results(tmp_path):
    """On a copy of the learner's own database: counts are unchanged, everything is JLPT N5, and re-scoring every
    submitted attempt with the track-aware code gives the stored result."""
    copy = tmp_path / "hub.sqlite"
    shutil.copy(REAL_DB, copy)
    raw = sqlite3.connect(copy)
    tables = ("srs_cards", "review_log", "exam_attempts", "attempt_answers", "questions", "exams", "vocabulary")
    before = {t: raw.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in tables}
    raw.close()
    conn = db.connect(copy)
    assert {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in tables} == before
    for t in ("srs_cards", "exam_attempts", "exams"):
        assert {r[0] for r in conn.execute(f"SELECT DISTINCT track FROM {t}")} <= set(profiles.PROFILES)
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    api.set_conn(conn)
    for a in conn.execute("SELECT attempt_id FROM exam_attempts WHERE submitted_at IS NOT NULL").fetchall():
        att = repo.get_attempt(conn, a[0])
        ids = [q for s in att["config"]["sections"] for q in s["question_ids"]]
        qs = api._scoring_questions(conn, ids)
        answers = {k: v["answer"] for k, v in repo.attempt_answers(conn, a[0]).items()}
        new = examlib.score(qs, answers, profiles.section_order(att["track"]))
        old = att["result"]
        assert {k: new[k] for k in ("total", "correct", "incorrect", "unanswered")} == \
               {k: old[k] for k in ("total", "correct", "incorrect", "unanswered")}, a[0]
        if old.get("readiness"):
            r = examlib.readiness(new["by_section"], att["track"])
            assert (r["total"], r["likely_pass"]) == (old["readiness"]["total"], old["readiness"]["likely_pass"]), a[0]
