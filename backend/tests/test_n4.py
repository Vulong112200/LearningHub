"""JLPT N4 multi-level support tests (ADR-039): N5/N4 isolation, N4 knowledge importer, SRS, lesson drills,
and JLPT N4 readiness scoring (pass 90/180, floors 38/19). Self-contained (:memory: DB + tmp_path fixtures)."""
import json
from pathlib import Path

from fastapi.testclient import TestClient

from hub import api, db
from hub.ingestion import knowledge


def _write_n4_fixtures(tmp_path: Path) -> tuple[Path, Path]:
    norm = tmp_path / "normalized"
    rev = norm / "ai_review"
    for sub in ("kanji", "supplements", "grammar", "grammar_questions/n4", "reading_questions/n4", "ai_review"):
        (norm / sub).mkdir(parents=True, exist_ok=True)

    (norm / "kanji" / "kanji_n5.json").write_text(json.dumps({"entries": [
        {"kanji": "日", "han_viet": "NHẬT", "meaning_vi": "ngày", "onyomi": ["ニチ"], "kunyomi": ["ひ"],
         "stroke_count": 4, "example_words": [{"word": "日本", "reading": "にほん", "meaning_vi": "Nhật Bản"}],
         "audited": True}
    ]}), encoding="utf-8")

    (norm / "kanji" / "kanji_n4.json").write_text(json.dumps({"entries": [
        {"id": "KAN_N4_001", "kanji": "届", "han_viet": "GIỚI", "meaning_vi": "đến nơi, gửi tới",
         "onyomi": ["カイ"], "kunyomi": ["とど.ける", "とど.く"], "stroke_count": 8,
         "example_words": [
             {"word": "届ける", "reading": "とどける", "meaning_vi": "gửi tới"},
             {"word": "届く", "reading": "とどく", "meaning_vi": "được giao tới"},
         ], "audited": True},
    ]}), encoding="utf-8")

    (norm / "supplements" / "vocabulary_n4.json").write_text(json.dumps({"entries": [
        {"key": "minna26_todokeru", "origin": "minna_n4", "source_id": knowledge.N4_SOURCE_ID,
         "raw": {"word": "届ける", "reading": "とどける", "lesson": 26}, "raw_locator": "L26:1",
         "word": "届ける", "reading": "とどける", "romaji": "todokeru", "han_viet": "GIỚI",
         "meaning_vi": "gửi tới, giao tới", "part_of_speech": "v1", "lesson_number": 26,
         "deck": "Minna_N4_Bai26", "topic": ["communication"],
         "example_jp": "にもつを届けます。", "example_romaji": "nimotsu wo todokemasu.",
         "example_vi": "Tôi giao hành lý.", "audited": True},
    ]}), encoding="utf-8")

    (norm / "grammar" / "grammar_n4.json").write_text(json.dumps({"entries": [
        {"id": "GRA_N4_001", "pattern": "～んです", "lesson_number": 26,
         "grammar_name_vi": "Giải thích / nhấn mạnh lý do", "meaning_vi": "là vì…; tại sao lại…",
         "formation": "Thể thông thường + んです（なAdj・Nだ → な）",
         "explanation_vi": "Dùng để giải thích lý do hoặc hỏi xác nhận hoàn cảnh.",
         "usage": ["Hội thoại lịch sự khi giải thích nguyên nhân"],
         "restrictions": [], "formality": "lịch sự", "similar_patterns": [], "common_mistakes": [],
         "examples": [
             {"jp": "あたまがいたいんです。", "hiragana": "あたまがいたいんです。", "romaji": "atama ga itai n desu.", "vi": "Là vì tôi bị đau đầu."},
             {"jp": "どうしたんですか。", "hiragana": "どうしたんですか。", "romaji": "doushita n desu ka.", "vi": "Có chuyện gì vậy?"},
         ], "origin": "ai", "audited": True},
        {"id": "GRA_N4_002", "pattern": "～てみる", "lesson_number": None,
         "grammar_name_vi": "Thử làm gì", "meaning_vi": "thử làm V",
         "formation": "Vて + みる", "explanation_vi": "Làm thử để xem kết quả.",
         "usage": [], "restrictions": [], "formality": "chung", "similar_patterns": [], "common_mistakes": [],
         "examples": [
             {"jp": "たべてみます。", "hiragana": "たべてみます。", "romaji": "tabete mimasu.", "vi": "Tôi sẽ ăn thử."},
             {"jp": "きてみてもいいですか。", "hiragana": "きてみてもいいですか。", "romaji": "kite mite mo ii desu ka.", "vi": "Tôi mặc thử được không?"},
         ], "origin": "ai", "audited": True},
    ]}), encoding="utf-8")

    (norm / "grammar_questions" / "n4" / "grammar_questions_n4.json").write_text(json.dumps({"entries": [
        {"question_id": "Q_N4_GQ_001", "grammar_id": "GRA_N4_001", "mondai_type": "grammar_form",
         "question_text": "あたまが（　　）んです。",
         "options": ["いたい", "いたく", "いたくて", "いたかったら"], "answer": 1,
         "explanation_vi": "Trước んです dùng thể thông thường (いたい).",
         "option_explanations": {"1": "Đúng: tính từ い thể thông thường + んです.", "2": "Sai dạng.", "3": "Sai dạng.", "4": "Sai nghĩa."},
         "audited": True},
        {"question_id": "Q_N4_GQ_002", "grammar_id": "GRA_N4_002", "mondai_type": "sentence_composition",
         "question_text": "このくつを ＿＿ ★ ＿＿ ＿＿ か。",
         "options": ["はいて", "みても", "いい", "です"], "answer": 2,
         "star_position": 2, "expected_sequence": [1, 2, 3, 4],
         "explanation_vi": "はいて みても いい です か。",
         "option_explanations": {"1": "Vて", "2": "★ vị trí 2", "3": "いい", "4": "です"},
         "audited": True},
    ]}), encoding="utf-8")

    (rev / "grammar_questions_n4_review.json").write_text(json.dumps({
        "Q_N4_GQ_001": {"solver_a": 1, "solver_b": 1},
        "Q_N4_GQ_002": {"solver_a": 2, "solver_b": 2},
    }), encoding="utf-8")

    (norm / "reading_questions" / "n4" / "reading_questions_n4.json").write_text(json.dumps({"entries": [
        {"passage_id": "PSG_N4_001", "mondai_type": "reading_short",
         "text": "きのう ともだちに にほんごの ほんを 届けて もらいました。",
         "translation_vi": "Hôm qua bạn tôi đã mang sách tiếng Nhật tới giúp tôi.",
         "audited": True,
         "questions": [{
             "question_id": "Q_N4_RD_001",
             "question_text": "だれが ほんを 届けましたか。",
             "options": ["わたし", "ともだち", "せんせい", "かぞく"], "answer": 2,
             "explanation_vi": "ともだちに 届けて もらいました = bạn mang tới cho.",
             "option_explanations": {"1": "Sai.", "2": "Đúng.", "3": "Sai.", "4": "Sai."},
         }]}
    ]}), encoding="utf-8")

    (rev / "reading_questions_n4_review.json").write_text(json.dumps({
        "Q_N4_RD_001": {"solver_a": 2, "solver_b": 2},
    }), encoding="utf-8")

    return norm, rev


def test_n4_check_import_and_isolation(tmp_path):
    norm, rev = _write_n4_fixtures(tmp_path)
    chk = knowledge.check_n4(norm)
    assert chk["errors"] == []
    assert chk["counts"] == {
        "kanji": 1, "vocabulary": 1, "grammar": 2,
        "grammar_questions": 2, "reading_passages": 1, "reading_questions": 1,
    }

    conn = db.connect(":memory:")
    # Seed one N5 vocab, grammar, kanji, and SRS card to prove N4 never mixes with N5
    conn.execute("INSERT INTO vocabulary (id, word, reading, meaning_vi, lesson_number, level, verification_status) "
                 "VALUES ('VOC_N5_TEST','みず','みず','nước',1,'N5','verified')")
    conn.execute("INSERT INTO grammar (id, pattern, lesson_number, meaning_vi, formation, data_json, origin, level, verification_status) "
                 "VALUES ('GRA_000001','～は～です',1,'là','N1 は N2 です','{}','ai','N5','verified')")
    conn.execute("INSERT INTO kanji (id, kanji, han_viet, meaning_vi, level, verification_status) "
                 "VALUES ('KAN_000001','水','THỦY','nước','N5','verified')")
    conn.execute("INSERT INTO srs_cards (entity_type, entity_id, direction, track) VALUES ('vocabulary','VOC_N5_TEST','jp_vi','JLPT_N5')")
    conn.commit()

    res = knowledge.import_n4(conn, norm_dir=norm, review_dir=rev)
    assert res["kanji"]["kanji"] == 1
    assert res["vocab"]["added"] == 1
    assert res["grammar"]["grammar"] == 2
    assert res["grammar_questions"]["verified"] == 2
    assert res["reading_questions"]["verified"] == 1
    assert res["srs_added"] >= 5

    api.set_conn(conn)
    c = TestClient(api.app)

    assert c.get("/api/vocabulary?level=N4").json()["total"] == 1
    assert c.get("/api/vocabulary?level=N5").json()["total"] == 1
    assert [d["lesson_number"] for d in c.get("/api/vocabulary/decks?level=N4").json()] == [26]
    assert len(c.get("/api/grammar?level=N4").json()) == 2
    assert len(c.get("/api/kanji?level=N4").json()) == 1

    dash_n4 = c.get("/api/stats/dashboard?track=JLPT_N4").json()
    assert dash_n4["level"] == "N4"
    assert dash_n4["grammar_by_status"]["verified"] == 2
    assert dash_n4["kanji_by_status"]["verified"] == 1
    assert dash_n4["cards_by_status"]["new"] == 1

    # N4 SRS due cards scoped strictly to JLPT_N4
    due_n4 = c.get("/api/srs/due?track=JLPT_N4&entity=vocabulary").json()
    assert [x["word"] for x in due_n4] == ["届ける"]
    due_n5 = c.get("/api/srs/due?track=JLPT_N5&entity=vocabulary").json()
    assert [x["word"] for x in due_n5] == ["みず"]

    # Intensive SRS uses tracks.exam_date for JLPT_N4
    c.patch("/api/tracks/JLPT_N4", json={"exam_date": "2027-07-04"})
    ans = c.post(f"/api/srs/cards/{due_n4[0]['card_id']}/answer?intensive=true", json={"rating": "good"}).json()
    assert ans["track"] == "JLPT_N4" and ans["reps"] == 1

    # Lesson stats & drill across Minna 26 and N4 supplement (51)
    gl = c.get("/api/stats/grammar-lessons?track=JLPT_N4").json()
    assert {x["lesson"] for x in gl} == {26, 51}

    assert c.post("/api/attempts", json={"track": "JLPT_N4", "topic": "numbers"}).status_code == 422
    assert c.post("/api/attempts", json={"track": "JLPT_N4", "lessons": [1]}).status_code == 422

    att = c.post("/api/attempts", json={"mode": "practice", "track": "JLPT_N4", "lessons": [26, 51], "limit": 10}).json()
    assert att["track"] == "JLPT_N4" and len(att["questions"]) == 2
    assert "N4 bổ sung" in att["title"]

    c.put(f"/api/attempts/{att['attempt_id']}/answers/Q_N4_GQ_001", json={"answer": ["1"]})
    c.put(f"/api/attempts/{att['attempt_id']}/answers/Q_N4_GQ_002", json={"answer": ["1"]})
    done = c.post(f"/api/attempts/{att['attempt_id']}/submit").json()
    assert done["result"]["correct"] == 1
    assert done["result"]["readiness"]["thresholds"]["total"] == 90

    wp = c.get("/api/stats/weak-points?track=JLPT_N4").json()
    assert len(wp["points"]) == 1 and wp["points"][0]["grammar_id"] == "GRA_N4_002"
    conn.close()
