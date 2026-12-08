"""Certification module tests (ADR-038): official exam guide integrity, content rule checks, blind-review consensus,
controlled JSON importer, bilingual lessons, SRS flashcards, weighted mock & exam attempt flow.

Self-contained (uses isolated :memory: DB and tmp_path JSON fixtures)."""
import json
import random
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from hub import api, db
from hub.modules.cert import content, importer, router as cert_router

AWS = "AWS_DVA_C03"
DOC_LAMBDA = "https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html"
DOC_IAM = "https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html"
DOC_DEPLOY = "https://docs.aws.amazon.com/codedeploy/latest/userguide/welcome.html"
DOC_CW = "https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/AnalyzingLogData.html"


def _sample_lesson(lid="AWS_L_1_2_01", **over):
    base = {
        "id": lid,
        "skill_ids": ["1.2.2"],
        "title": {"en": "Configuring Lambda functions", "vi": "Cấu hình hàm Lambda"},
        "points": [{
            "en": "Timeout defaults to 3 seconds and can be set up to 900 seconds.",
            "vi": "Timeout mặc định 3 giây và tối đa 900 giây.",
            "quote": {"text": "Lambda runs your code for a set amount of time before timing out.", "url": DOC_LAMBDA},
            "references": [{"title": "Configure Lambda timeout", "url": DOC_LAMBDA}],
            "volatile": True,
        }],
        "exam_tips": [{"en": "Match SQS VisibilityTimeout to at least 6x Lambda timeout.",
                       "vi": "Đặt SQS VisibilityTimeout tối thiểu gấp 6 lần timeout của Lambda."}],
        "glossary": [{"term": "timeout", "vi": "thời gian chạy tối đa của một lần gọi"}],
        "audited": True,
    }
    base.update(over)
    return base


def _sample_card(cid="AWS_C_1_2_001", **over):
    base = {
        "id": cid, "task_id": "1.2", "skill_id": "1.2.2",
        "front": {"en": "What is the max timeout of AWS Lambda?", "vi": "Timeout tối đa của AWS Lambda là bao nhiêu?"},
        "back": {"en": "900 seconds (15 minutes).", "vi": "900 giây (15 phút)."},
        "references": [{"title": "Configure Lambda timeout", "url": DOC_LAMBDA}],
        "audited": True,
    }
    base.update(over)
    return base


def _sample_question(qid="AWS_Q_1_2_001", task_id="1.2", skill="1.2.2", select_count=1, ref=DOC_LAMBDA, **over):
    if select_count == 1:
        opts = [
            {"id": "A", "en": "Set timeout to 900 seconds", "vi": "Đặt timeout 900 giây"},
            {"id": "B", "en": "Set timeout to 1800 seconds", "vi": "Đặt timeout 1800 giây"},
            {"id": "C", "en": "Use S3 lifecycle", "vi": "Dùng S3 lifecycle"},
            {"id": "D", "en": "Use Route 53", "vi": "Dùng Route 53"},
        ]
        ans = ["A"]
        q_en = f"Scenario {qid}: A Lambda function needs 10 minutes. What should a developer configure?"
        q_vi = f"Tình huống {qid}: Hàm Lambda cần chạy 10 phút. Lập trình viên cần cấu hình gì?"
    else:
        opts = [
            {"id": "A", "en": "Attach an IAM execution role", "vi": "Gắn IAM execution role"},
            {"id": "B", "en": "Use STS temporary credentials", "vi": "Dùng credential tạm của STS"},
            {"id": "C", "en": "Hardcode access keys in code", "vi": "Ghi cứng access key trong mã"},
            {"id": "D", "en": "Share root user password", "vi": "Chia sẻ mật khẩu root"},
            {"id": "E", "en": "Disable CloudTrail logging", "vi": "Tắt CloudTrail"},
        ]
        ans = ["A", "B"]
        q_en = f"Scenario {qid}: Which TWO practices secure AWS calls? (Choose TWO.)"
        q_vi = f"Tình huống {qid}: Hai cách nào bảo mật lời gọi AWS? (Chọn HAI.)"
    base = {
        "id": qid, "task_id": task_id, "skill_ids": [skill], "difficulty": 2,
        "question": {"en": q_en, "vi": q_vi},
        "select_count": select_count,
        "options": opts,
        "answer": ans,
        "option_explanations": {o["id"]: {"en": f"Note {o['id']}", "vi": f"Giải thích {o['id']}"} for o in opts},
        "explanation": {"en": "Key AWS rule.", "vi": "Quy tắc chính của AWS."},
        "references": [{"title": "Official AWS Docs", "url": ref}],
        "audited": True,
    }
    base.update(over)
    return base


def _write_fixture_dir(tmp_path: Path) -> tuple[Path, Path]:
    d = tmp_path / "aws_dva_c03"
    for sub in ("topics", "flashcards", "questions"):
        (d / sub).mkdir(parents=True)
    shutil.copy(content.TRACK_DIRS[AWS] / "exam_guide.json", d / "exam_guide.json")
    (d / "topics" / "1_2.json").write_text(json.dumps({"task_id": "1.2", "lessons": [
        _sample_lesson("AWS_L_1_2_01"),
        _sample_lesson("AWS_L_1_2_02", excluded=True, exclude_reason="bỏ sau duyệt"),
    ]}), encoding="utf-8")
    (d / "flashcards" / "1_2.json").write_text(json.dumps([
        _sample_card("AWS_C_1_2_001"),
        _sample_card("AWS_C_1_2_002", front={"en": "Default Lambda timeout?", "vi": "Timeout mặc định của Lambda?"},
                     back={"en": "3 seconds.", "vi": "3 giây."}),
    ]), encoding="utf-8")
    qs = [
        _sample_question("AWS_Q_1_2_001", "1.2", "1.2.2", 1, DOC_LAMBDA),
        _sample_question("AWS_Q_2_1_001", "2.1", "2.1.7", 2, DOC_IAM),
        _sample_question("AWS_Q_3_3_001", "3.3", "3.3.4", 1, DOC_DEPLOY),
        _sample_question("AWS_Q_4_1_001", "4.1", "4.1.3", 1, DOC_CW),
        _sample_question("AWS_Q_4_1_002", "4.1", "4.1.3", 1, DOC_CW),  # will have disputed blind review
    ]
    (d / "questions" / "sample.json").write_text(json.dumps(qs), encoding="utf-8")
    rev = tmp_path / "review.json"
    rev.write_text(json.dumps({"reviews": {
        "AWS_Q_1_2_001": {"solvers": [["A"], ["A"]]},
        "AWS_Q_2_1_001": {"solvers": [["B", "A"], ["A", "B"]]},   # order-independent consensus
        "AWS_Q_3_3_001": {"solvers": [["A"], ["A"]]},
        "AWS_Q_4_1_001": {"solvers": [["A"], ["A"]]},
        "AWS_Q_4_1_002": {"solvers": [["A"], ["B"]]},             # disputed -> needs_review
    }}), encoding="utf-8")
    return d, rev


# ---------------------------------------------------------------- pure checks & sampling
def test_official_exam_guide_structure():
    g = content.load_json(content.TRACK_DIRS[AWS] / "exam_guide.json")
    assert g["exam_code"] == "DVA-C03"
    assert sum(dm["weight"] for dm in g["domains"]) == 100
    idx = content.guide_index(g)
    assert len(idx) == 12
    assert sum(len(t["skills"]) for t in idx.values()) == 72
    assert len(g["in_scope_services"]["categories"]) == 11


def test_content_rules_catch_errors():
    idx = content.guide_index(content.load_json(content.TRACK_DIRS[AWS] / "exam_guide.json"))
    assert content.check_lesson({**_sample_lesson(), "task_id": "1.2"}, idx) == []
    assert content.check_card(_sample_card(), idx) == []
    assert content.check_question(_sample_question(select_count=1), idx) == []
    assert content.check_question(_sample_question(qid="AWS_Q_2_1_001", task_id="2.1", skill="2.1.7", select_count=2), idx) == []

    bad_ref = _sample_card(references=[{"title": "Blog", "url": "https://example.com/aws"}])
    assert any(c == "unofficial_reference" for c, _, _ in content.check_card(bad_ref, idx))

    bad_multi = _sample_question(select_count=2, question={"en": "Pick two without suffix", "vi": "Chọn hai"})
    assert any(c == "missing_choose" for c, _, _ in content.check_question(bad_multi, idx))

    bad_vi = _sample_card(front={"en": "Only English", "vi": ""})
    assert any(c == "missing_translation" for c, _, _ in content.check_card(bad_vi, idx))


def test_consensus_and_weighted_sample():
    assert importer.question_consensus(["A", "B"], {"solvers": [["B", "A"], ["A", "B"]]}) == (True, "agreed")
    assert importer.question_consensus(["A"], {"solvers": [["A"], ["C"]]}) == (False, "disputed")
    assert importer.question_consensus(["A"], None) == (False, "missing")

    pools = {
        "development": [{"id": f"d{i}", "section": "development"} for i in range(40)],
        "security": [{"id": f"s{i}", "section": "security"} for i in range(40)],
        "testing_deployment": [{"id": f"t{i}", "section": "testing_deployment"} for i in range(40)],
        "troubleshooting": [{"id": f"o{i}", "section": "troubleshooting"} for i in range(40)],
    }
    weights = {"development": 30, "security": 26, "testing_deployment": 22, "troubleshooting": 22}
    picked = cert_router.weighted_sample(pools, weights, 65, rng=random.Random(42))
    assert len(picked) == 65
    counts = {k: sum(1 for q in picked if q["section"] == k) for k in weights}
    assert counts["development"] >= counts["security"] >= counts["testing_deployment"]
    # shortfall in one domain is filled from others
    small = {**pools, "development": pools["development"][:2]}
    assert len(cert_router.weighted_sample(small, weights, 20, rng=random.Random(42))) == 20


# ---------------------------------------------------------------- importer + API
def test_cert_import_and_full_api_flow(tmp_path):
    data_dir, review_path = _write_fixture_dir(tmp_path)
    conn = db.connect(":memory:")
    res = importer.import_track(conn, AWS, data_dir=data_dir, review_path=review_path)
    assert res["lessons"]["verified"] == 1 and res["lessons"]["rejected"] == 1
    assert res["cards"]["verified"] == 2 and res["srs_added"] == 2
    assert res["questions"]["verified"] == 4 and res["questions"]["needs_review"] == 1

    # user-owned lesson is protected on re-import
    conn.execute("UPDATE lessons SET title_vi='Bản người học sửa', verified_by='user' WHERE id='AWS_L_1_2_01'")
    conn.commit()
    res2 = importer.import_track(conn, AWS, data_dir=data_dir, review_path=review_path)
    assert res2["lessons"]["skipped_user"] == 1 and res2["srs_added"] == 0
    assert conn.execute("SELECT title_vi FROM lessons WHERE id='AWS_L_1_2_01'").fetchone()[0] == "Bản người học sửa"

    api.set_conn(conn)
    c = TestClient(api.app)

    # overview & guide
    assert c.get("/api/cert/UNKNOWN/overview").status_code == 404
    ov = c.get(f"/api/cert/{AWS}/overview").json()
    assert ov["totals"]["lessons"] == 1 and ov["totals"]["cards"] == 2
    assert ov["totals"]["questions"] == 5 and ov["totals"]["verified_questions"] == 4
    assert ov["srs"]["total"] == 2 and ov["srs"]["new"] == 2
    assert len(ov["suggested_labs"]) >= 4

    # lessons list & detail
    ls = c.get(f"/api/cert/{AWS}/lessons?unit=1.2").json()
    assert len(ls) == 1 and ls[0]["id"] == "AWS_L_1_2_01"
    detail = c.get(f"/api/cert/{AWS}/lessons/AWS_L_1_2_01").json()
    assert detail["points"][0]["volatile"] is True and detail["glossary"][0]["term"] == "timeout"

    # SRS cards due, cram, answer (normal + intensive using track exam_date)
    due = c.get(f"/api/cert/{AWS}/cards/due").json()
    assert len(due) == 2 and due[0]["front_en"] and due[0]["front_vi"]
    c.patch(f"/api/tracks/{AWS}", json={"exam_date": "2027-05-29"})
    ans = c.post(f"/api/srs/cards/{due[0]['card_id']}/answer?intensive=true", json={"rating": "good"}).json()
    assert ans["reps"] == 1 and ans["track"] == AWS
    assert len(c.get(f"/api/cert/{AWS}/cards/cram?source=studied").json()) == 1

    # weighted mock exam: hides answers, exposes bilingual prompt, grades multi-select, reveals references on submit
    att = c.post(f"/api/cert/{AWS}/attempts", json={
        "mode": "exam", "weighted_mock": True, "limit": 65, "timing": "current",
    }).json()
    assert att["track"] == AWS and len(att["questions"]) == 5 and len(att["sections"]) == 1
    q_multi = next(q for q in att["questions"] if q["question_id"] == "AWS_Q_2_1_001")
    assert q_multi["answer_type"] == "multiple_choice" and q_multi["extra"]["select_count"] == 2
    assert q_multi["extra"]["question_vi"] and "correct_answer" not in q_multi and "explanation_en" not in q_multi["extra"]

    aid = att["attempt_id"]
    assert c.put(f"/api/attempts/{aid}/answers/AWS_Q_2_1_001", json={"answer": ["B", "A"]}).status_code == 200
    assert c.put(f"/api/attempts/{aid}/answers/AWS_Q_1_2_001", json={"answer": ["B"]}).status_code == 200
    done = c.post(f"/api/attempts/{aid}/submit").json()
    assert done["result"]["correct"] == 1 and done["result"]["incorrect"] == 1 and done["result"]["unanswered"] == 3
    assert done["result"]["readiness"]["kind"] == "scaled"
    rev_q = next(q for q in done["questions"] if q["question_id"] == "AWS_Q_2_1_001")
    assert rev_q["extra"]["explanation_en"] == "Key AWS rule." and rev_q["extra"]["references"][0]["url"] == DOC_IAM

    # mistake practice scoped to AWS
    m = c.post(f"/api/cert/{AWS}/attempts", json={"mode": "practice", "mistakes_only": True, "limit": 20}).json()
    assert [q["question_id"] for q in m["questions"]] == ["AWS_Q_1_2_001"]

    # lesson progress tracking & personal notes
    lp = c.put(f"/api/cert/{AWS}/lessons/AWS_L_1_2_01/progress", json={"completed": True, "note": "Cần nhớ 1800s"}).json()
    assert lp["completed"] is True and lp["note"] == "Cần nhớ 1800s"
    ov_after = c.get(f"/api/cert/{AWS}/overview").json()
    assert ov_after["totals"]["lessons_completed"] == 1
    assert c.put(f"/api/cert/{AWS}/lessons/AWS_L_1_2_01/progress", json={"completed": False}).json()["completed"] is False

    # skill mastery stats & skill-level practice filtering
    sk = c.get(f"/api/cert/{AWS}/skills/stats").json()
    assert sk["2.1.7"]["status"] == "solid" and sk["1.2.2"]["status"] == "weak"
    sk_att = c.post(f"/api/cert/{AWS}/attempts", json={"mode": "practice", "skill_id": "1.2.2", "limit": 10}).json()
    assert [q["question_id"] for q in sk_att["questions"]] == ["AWS_Q_1_2_001"]
    wk_att = c.post(f"/api/cert/{AWS}/attempts", json={"mode": "practice", "weak_skills_only": True, "limit": 10}).json()
    assert [q["question_id"] for q in wk_att["questions"]] == ["AWS_Q_1_2_001"]

    # multi-cert tracks endpoint & upcoming SAA-C03 overview (empty but valid, no 404)
    trs = c.get("/api/cert/tracks").json()
    assert {t["track"] for t in trs} >= {"AWS_DVA_C03", "AWS_SAA_C03"}
    saa_ov = c.get("/api/cert/AWS_SAA_C03/overview").json()
    assert saa_ov["has_content"] is False and len(saa_ov["domains"]) == 4
    conn.close()


def test_multicert_id_isolation_and_fixed_mock_sets():
    # SAA-C03 requires SAA_C03_ prefix so PKs never collide with DVA-C03
    saa_idx = {"1.1": {"domain": "secure_architectures", "skills": {"1.1.1"}, "title": {"en": "T", "vi": "T"}}}
    bad_saa = {**_sample_lesson("AWS_L_1_1_01", skill_ids=["1.1.1"]), "task_id": "1.1"}
    good_saa = {**_sample_lesson("SAA_C03_L_1_1_01", skill_ids=["1.1.1"]), "task_id": "1.1"}
    assert any(c == "bad_id" for c, _, _ in content.check_lesson(bad_saa, saa_idx, track="AWS_SAA_C03"))
    assert content.check_lesson(good_saa, saa_idx, track="AWS_SAA_C03") == []

    # unseen_first & deterministic non-overlapping mock sets
    weights = {"development": 30, "security": 26, "testing_deployment": 22, "troubleshooting": 22}
    qs = [
        {"question_id": f"Q_{d}_{i:03d}", "section": d}
        for d in weights for i in range(40)
    ]
    sets = cert_router.build_mock_sets(qs, weights, "AWS_DVA_C03", mock_size=65)
    assert len(sets) == 2 and len(sets[0]) == 65 and len(sets[1]) == 65
    ids0 = {q["question_id"] for q in sets[0]}
    ids1 = {q["question_id"] for q in sets[1]}
    assert ids0.isdisjoint(ids1)

    by_dom = {d: [q for q in qs if q["section"] == d] for d in weights}
    seen = {q["question_id"] for q in qs if int(q["question_id"].split("_")[-1]) < 30}
    picked = cert_router.weighted_sample(by_dom, weights, 20, rng=random.Random(1), seen_ids=seen)
    assert all(q["question_id"] not in seen for q in picked)
