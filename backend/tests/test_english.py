"""English VSTEP B1 module tests (ADR-040): content rules, blind-review consensus, importer, L/R exam + TTS,
Writing/Speaking submissions + audio upload/playback, error log, and B1 SRS flashcards."""
import json
from pathlib import Path

from fastapi.testclient import TestClient

from hub import api, db
from hub.modules.english import content, importer, router as en_router


def _write_vstep_fixtures(tmp_path: Path) -> tuple[Path, Path]:
    d = tmp_path / "vstep_b1"
    d.mkdir(parents=True)
    (d / "guide.json").write_text(json.dumps({
        "track": "VSTEP_B1", "title": "VSTEP.3-5 (B1 Target)",
        "sources": ["QĐ 729/QĐ-BGDĐT 2015"],
        "skills": [{"key": "listening", "parts": 3, "questions": 35, "minutes": 40}],
        "writing_criteria": ["Task Fulfillment", "Organization", "Vocabulary", "Grammar"],
        "speaking_criteria": ["Fluency", "Pronunciation", "Grammar", "Vocabulary", "Discourse Management"],
    }), encoding="utf-8")

    (d / "vocabulary_b1.json").write_text(json.dumps([
        {"id": "EN_C_B1_001", "topic": "work", "pos": "noun", "ipa": "/ˈded.laɪn/",
         "front": {"en": "deadline", "vi": "hạn chót"},
         "back": {"en": "A date or time by which something must be completed.", "vi": "Thời hạn phải hoàn thành công việc."},
         "example_en": "We met the project deadline.", "example_vi": "Chúng tôi đã kịp hạn chót dự án.",
         "source": "CEFR-B1", "audited": True}
    ]), encoding="utf-8")

    (d / "vocabulary_b2.json").write_text(json.dumps([
        {"id": "EN_C_B2_001", "level": "B2", "topic": "business_toeic", "pos": "verb", "ipa": "/ˈstriːm.laɪn/",
         "front": {"en": "streamline", "vi": "tinh gọn quy trình"},
         "back": {"en": "To make a process more efficient.", "vi": "Làm quy trình gọn gàng và hiệu quả hơn."},
         "example_en": "Automation helps streamline invoicing.", "example_vi": "Tự động hóa giúp tinh gọn việc xuất hóa đơn.",
         "source": "CEFR-B2", "audited": True}
    ]), encoding="utf-8")

    (d / "b2_playbook.json").write_text(json.dumps({
        "version": "B2-test", "title": "B2 Playbook", "subtitle": "VSTEP + TOEIC",
        "score_mapping": [], "roadmap": [], "writing_templates": [], "speaking_templates": [],
        "grammar_b2": [], "lr_tactics": {"listening": [], "reading": []},
    }), encoding="utf-8")

    (d / "tasks.json").write_text(json.dumps([
        {"id": "EN_W_T1_01", "skill": "writing", "part": "task1", "title": "Email explaining a delay",
         "prompt_en": "Write an email (>=120 words) to your manager explaining why the API release is delayed by 2 days.",
         "prompt_vi": "Viết email (>=120 từ) giải thích cho quản lý lý do bản phát hành API bị trễ 2 ngày.",
         "min_words": 120, "target_minutes": 20, "weight": "1/3", "work_context": True,
         "cues": ["Reason for delay", "Mitigation plan", "New target date"]},
        {"id": "EN_S_P1_01", "skill": "speaking", "part": "part1", "title": "Daily routine & work",
         "prompt_en": "Tell me about your typical workday and how you practice English.",
         "prompt_vi": "Hãy nói về một ngày làm việc điển hình của bạn và cách bạn luyện tiếng Anh.",
         "prep_seconds": 0, "speak_seconds": 180, "cues": ["Morning tasks", "Team meetings", "Study habit"]},
    ]), encoding="utf-8")

    (d / "listening_reading.json").write_text(json.dumps({
        "passages": [{"passage_id": "EN_P_01", "part": 1, "text": "Remote work improves focus when communication rules are clear.",
                      "translation_vi": "Làm việc từ xa giúp tập trung hơn khi quy tắc giao tiếp rõ ràng."}],
        "questions": [
            {"id": "EN_Q_L_001", "section": "listening", "part": 1,
             "question_en": "What time does the sprint review start?",
             "options": [{"id": "A", "en": "9:00 AM"}, {"id": "B", "en": "10:30 AM"},
                         {"id": "C", "en": "2:00 PM"}, {"id": "D", "en": "4:00 PM"}],
             "answer": "B", "transcript": "Woman: Good morning! Remember our sprint review moves from 9:00 AM to 10:30 AM today.",
             "explanation_vi": "Người nói báo chuyển lịch họp từ 9:00 sang 10:30.",
             "option_explanations": {"A": "Giờ cũ.", "B": "Đúng: 10:30 AM.", "C": "Không nhắc.", "D": "Không nhắc."},
             "audited": True},
            {"id": "EN_Q_R_001", "section": "reading", "part": 1, "passage_id": "EN_P_01",
             "question_en": "According to the passage, what makes remote work effective?",
             "options": [{"id": "A", "en": "Working longer hours"}, {"id": "B", "en": "Clear communication rules"},
                         {"id": "C", "en": "Avoiding video calls"}, {"id": "D", "en": "No deadlines"}],
             "answer": "B",
             "explanation_vi": "Đoạn văn nêu rõ 'when communication rules are clear'.",
             "option_explanations": {"A": "Sai.", "B": "Đúng.", "C": "Sai.", "D": "Sai."},
             "audited": True},
        ],
    }), encoding="utf-8")

    rev = tmp_path / "review.json"
    rev.write_text(json.dumps({
        "EN_Q_L_001": {"solver_a": ["B"], "solver_b": ["B"]},
        "EN_Q_R_001": {"solver_a": ["B"], "solver_b": ["B"]},
    }), encoding="utf-8")
    return d, rev


def test_vstep_check_import_and_full_api(tmp_path, monkeypatch):
    d, rev = _write_vstep_fixtures(tmp_path)
    chk = content.check_vstep(d)
    assert chk["cards"] == {} and chk["tasks"] == {} and chk["questions"] == {}
    assert chk["counts"] == {"cards": 2, "tasks": 2, "passages": 1, "questions": 2}

    monkeypatch.setattr(content, "EN_DIR", d)
    monkeypatch.setattr(en_router, "USER_AUDIO_DIR", tmp_path / "user_audio")
    monkeypatch.setattr(en_router, "ROOT", tmp_path)

    conn = db.connect(":memory:")
    res = importer.import_vstep(conn, data_dir=d, review_path=rev)
    assert res["cards"] == 2 and res["srs_added"] == 2 and res["tasks"] == 2 and res["verified_questions"] == 2

    api.set_conn(conn)
    c = TestClient(api.app)

    ov = c.get("/api/en/overview").json()
    assert ov["srs"]["total"] == 2
    assert ov["cards_by_level"] == {"B1": 1, "B2": 1}
    assert ov["questions"]["listening"]["verified"] == 1
    assert ov["questions"]["reading"]["verified"] == 1

    pb = c.get("/api/en/playbook")
    assert pb.status_code == 200 and pb.json()["title"] == "B2 Playbook"

    # SRS card due + level filter + answer
    due_b2 = c.get("/api/en/cards/due?level=B2").json()
    assert len(due_b2) == 1 and due_b2[0]["front_en"] == "streamline" and due_b2[0]["level"] == "B2"
    due = c.get("/api/en/cards/due?level=B1").json()
    assert len(due) == 1 and due[0]["front_en"] == "deadline"
    c.post(f"/api/srs/cards/{due[0]['card_id']}/answer", json={"rating": "good"})
    assert len(c.get("/api/en/cards/cram?source=studied").json()) == 1

    # Exam mode hides transcript, while /api/en/tts provides playback text
    att = c.post("/api/en/attempts", json={"mode": "exam", "timing": "current", "limit": 10}).json()
    assert att["track"] == "VSTEP_B1" and len(att["questions"]) == 2
    lq = next(q for q in att["questions"] if q["question_id"] == "EN_Q_L_001")
    assert lq["extra"]["has_tts"] is True and "transcript" not in lq
    tts = c.get("/api/en/tts/EN_Q_L_001").json()
    assert "10:30 AM" in tts["text"]

    assert c.put(f"/api/attempts/{att['attempt_id']}/answers/EN_Q_L_001", json={"answer": ["B"]}).status_code == 200
    assert c.post(f"/api/attempts/{att['attempt_id']}/advance").status_code == 200
    assert c.put(f"/api/attempts/{att['attempt_id']}/answers/EN_Q_R_001", json={"answer": ["B"]}).status_code == 200
    done = c.post(f"/api/attempts/{att['attempt_id']}/submit").json()
    assert done["result"]["correct"] == 2 and done["result"]["readiness"]["kind"] == "band10"

    # Writing submission + PATCH feedback + error log
    tasks = c.get("/api/en/tasks?skill=writing").json()
    assert len(tasks) == 1
    sub = c.post("/api/en/submissions", json={
        "task_id": "EN_W_T1_01", "skill": "writing",
        "content_text": "Dear Manager, I am writing to inform you about the release schedule.",
        "rubric_scores": {"task_fulfillment": 5.0, "organization": 5.0, "vocabulary": 4.5, "grammar": 4.5},
    }).json()
    assert sub["word_count"] == 12 and sub["overall_score"] == 5.0  # avg 4.75 -> 5.0 (nearest 0.5)
    patched = c.patch(f"/api/en/submissions/{sub['id']}", json={"feedback_vi": "Cần mở rộng đủ 120 từ.", "graded_by": "claude"}).json()
    assert patched["graded_by"] == "claude"

    # Speaking submission + audio upload & stream
    sp = c.post("/api/en/submissions", json={"task_id": "EN_S_P1_01", "skill": "speaking", "duration_seconds": 45}).json()
    up = c.post(f"/api/en/submissions/{sp['id']}/audio", content=b"WEBM_FAKE_BYTES")
    assert up.status_code == 200
    assert c.get(f"/api/en/submissions/{sp['id']}/audio").content == b"WEBM_FAKE_BYTES"

    # Error log CRUD
    err = c.post("/api/en/errors", json={
        "submission_id": sub["id"], "skill": "writing", "category": "grammar",
        "pattern": "inform to you", "correction": "inform you", "note_vi": "inform + O (không có to)",
    }).json()
    assert len(c.get("/api/en/errors").json()) == 1
    assert c.delete(f"/api/en/errors/{err['id']}").status_code == 200
    conn.close()


def test_real_english_b2_dataset_is_clean():
    chk = content.check_vstep()
    assert chk["cards"] == {} and chk["tasks"] == {} and chk["questions"] == {}
    assert chk["counts"]["cards"] >= 400
    assert chk["counts"]["tasks"] >= 33
    assert chk["counts"]["questions"] >= 115
    pb = content.load_json(content.EN_DIR / "b2_playbook.json")
    assert pb and len(pb["grammar_b2"]) >= 12 and len(pb["writing_templates"]) >= 4 and len(pb["speaking_templates"]) >= 5
