"""Mock exam scoring and timing (spec §4.3, §9.3). Pure functions, no DB.

Practice performance (raw counts) and the readiness estimate are kept apart: JLPT uses scaled scores, so the
estimate is a labelled linear approximation, never an official score.
"""
from datetime import datetime

from . import profiles

# JLPT N5 defaults kept for callers that predate tracks (ADR-037); other tracks read learning/profiles.py
CURRENT_TIMING_MIN = {s["key"]: s["minutes"] for s in profiles.PROFILES["JLPT_N5"]["sections"]}   # spec §4.1
SECTION_NAMES = {s["key"]: s["name"] for s in profiles.PROFILES["JLPT_N5"]["sections"]}
SECTION_ORDER = tuple(profiles.section_order("JLPT_N5"))
LANGUAGE_KNOWLEDGE = ("vocabulary", "grammar_reading")
PASS = {"total": 80, "language_knowledge_reading": 38, "listening": 19}
GRACE_SEC = 5                     # an answer clicked as the clock hits zero is still saved


def remaining_seconds(duration_sec: int | None, started_at: datetime | None, now: datetime) -> int | None:
    """None = untimed."""
    if duration_sec is None:
        return None
    if started_at is None:
        return duration_sec
    return max(0, duration_sec - int((now - started_at).total_seconds()))


def consensus_status(key: int, solvers: list[int | None]) -> str:
    """ADR-019: a past-paper answer is 'verified' only when the answer key and two independent AI solvers agree.
    No solver results (e.g. the official sample) -> needs_review."""
    return "verified" if len(solvers) >= 2 and all(s == key for s in solvers) else "needs_review"


def is_correct(answer: list[str] | None, correct: list[str]) -> bool | None:
    if not answer:
        return None
    return sorted(answer) == sorted(correct)


def _bucket() -> dict:
    return {"total": 0, "correct": 0, "incorrect": 0, "unanswered": 0}


def _add(b: dict, status: str) -> None:
    b["total"] += 1
    b[status] += 1


def _finish(b: dict) -> dict:
    b["accuracy"] = round(100 * b["correct"] / b["total"], 1) if b["total"] else None
    return b


def score(questions: list[dict], answers: dict[str, list[str] | None], order: tuple | list = SECTION_ORDER) -> dict:
    """order: section keys in paper order (profiles.section_order of the attempt's track).
    questions: {question_id, section, mondai_no, mondai_type, correct_answer, lesson_number?, grammar_id?,
    grammar_pattern?};
    answers: question_id -> list of option ids (missing/None = unanswered). Unanswered counts as not correct."""
    total, by_section, by_mondai, lessons, grammar, per_q = _bucket(), {}, {}, {}, {}, {}
    for q in questions:
        ok = is_correct(answers.get(q["question_id"]), q["correct_answer"])
        status = "unanswered" if ok is None else "correct" if ok else "incorrect"
        per_q[q["question_id"]] = status
        _add(total, status)
        _add(by_section.setdefault(q["section"], _bucket()), status)
        key = f"{q['section']}:{q.get('mondai_no')}"
        m = by_mondai.setdefault(key, {**_bucket(), "section": q["section"], "mondai_no": q.get("mondai_no"),
                                       "mondai_type": q.get("mondai_type")})
        _add(m, status)
        if q.get("lesson_number") is not None:
            _add(lessons.setdefault(q["lesson_number"], _bucket()), status)
        if q.get("grammar_id"):
            _add(grammar.setdefault((q["grammar_id"], q.get("grammar_pattern")), _bucket()), status)

    def weakest(groups: dict, key) -> list[dict]:
        return sorted(({**key(k), **_finish(v)} for k, v in groups.items() if v["correct"] < v["total"]),
                      key=lambda x: (x["accuracy"], -x["total"]))[:5]
    return {
        **_finish(total),
        "by_section": {k: _finish(v) for k, v in sorted(by_section.items(),
                                                       key=lambda kv: order.index(kv[0]) if kv[0] in order else 9)},
        "by_mondai": [_finish(v) for _, v in sorted(by_mondai.items(), key=lambda kv: (
            order.index(kv[1]["section"]) if kv[1]["section"] in order else 9, kv[1]["mondai_no"] or 0))],
        "listening_accuracy": by_section["listening"]["accuracy"] if "listening" in by_section else None,
        "weak_vocabulary_lessons": weakest(lessons, lambda k: {"lesson_number": k}),
        "weak_grammar_points": weakest(grammar, lambda k: {"grammar_id": k[0], "pattern": k[1]}),
        "per_question": per_q,
    }


def _part(by_section: dict, sections) -> tuple[int, int]:
    """(correct, total) over some sections of an attempt."""
    return (sum(by_section[x]["correct"] for x in sections if x in by_section),
            sum(by_section[x]["total"] for x in sections if x in by_section))


def readiness(by_section: dict, track: str | None = None) -> dict:
    """Labelled estimate of the official score from the share of correct answers (never an official score).
    The method follows the track profile (ADR-037): jlpt (sectional scales + pass marks), scaled (one 100–1000 scale),
    band10 (VSTEP 0–10 per skill)."""
    r = profiles.get(track)["readiness"]
    out = {"jlpt": _readiness_jlpt, "scaled": _readiness_scaled, "band10": _readiness_band10}[r["kind"]](by_section, r)
    return {"kind": r["kind"], **out}


def _small(n: int, notes: list[str]) -> None:
    if 0 < n < 30:
        notes.append(f"Chỉ có {n} câu, ước lượng rất thô.")


def _readiness_jlpt(by_section: dict, r: dict) -> dict:
    """Linear estimate on the JLPT scale. Sections absent from the attempt stay None."""
    vals, notes, n = {}, [], 0
    for p in r["parts"]:
        c, t = _part(by_section, p["sections"])
        vals[p["key"]] = round(p["scale"] * c / t) if t else None
        n += t
    lk, li = vals["language_knowledge_reading"], vals["listening"]
    if lk is None:
        notes.append("Lượt này không có phần Kiến thức ngôn ngữ + Đọc.")
    if li is None:
        notes.append("Lượt này không có phần Nghe.")
    _small(n, notes)
    both = lk is not None and li is not None
    thresholds = {"total": r["pass_total"], **{p["key"]: p["pass"] for p in r["parts"]}}
    return {
        "label": "Ước lượng mức sẵn sàng (không phải điểm JLPT chính thức)",
        "language_knowledge_reading": lk, "listening": li, "total": lk + li if both else None,
        "likely_pass": (lk + li >= thresholds["total"] and all(vals[p["key"]] >= p["pass"] for p in r["parts"]))
                       if both else None,
        "thresholds": thresholds,
        "notes": notes,
        "disclaimer": "JLPT dùng điểm quy đổi (scaled score). Con số này chỉ quy tỉ lệ câu đúng ra thang 120/60 "
                      "để tham khảo, không phải điểm thi thật.",
    }


def _readiness_scaled(by_section: dict, r: dict) -> dict:
    """One scaled score (AWS: 100–1000, pass 720), mapped linearly from the share of correct answers."""
    c, t = _part(by_section, by_section)
    notes: list[str] = []
    _small(t, notes)
    total = round(r["min"] + (r["max"] - r["min"]) * c / t) if t else None
    return {
        "label": "Ước lượng mức sẵn sàng (không phải điểm thi chính thức)",
        "total": total, "scale": [r["min"], r["max"]], "thresholds": {"total": r["pass"]},
        "likely_pass": total >= r["pass"] if total is not None else None,
        "notes": notes,
        "disclaimer": f"Bài thi thật dùng điểm quy đổi {r['min']}–{r['max']} và có câu không tính điểm; con số này chỉ "
                      "quy tỉ lệ câu đúng ra thang đó để tham khảo.",
    }


def _readiness_band10(by_section: dict, r: dict) -> dict:
    """VSTEP-style 0–10 per auto-graded skill (rounded to 0.5), averaged, then mapped to a CEFR band."""
    skills = {k: round(20 * v["correct"] / v["total"]) / 2 for k, v in by_section.items() if v["total"]}
    notes = ["Chỉ tính các kỹ năng chấm tự động có trong lượt này (Nghe/Đọc); Viết và Nói chấm theo rubric riêng."]
    _small(sum(v["total"] for v in by_section.values()), notes)
    avg = round(2 * sum(skills.values()) / len(skills)) / 2 if skills else None
    band = next((b for floor, b in r["bands"] if avg is not None and avg >= floor), None)
    return {
        "label": "Ước lượng mức sẵn sàng (không phải điểm VSTEP chính thức)",
        "skills": skills, "total": avg, "band": band, "thresholds": {"target": r["target"]},
        "likely_pass": (band is not None and [b for _, b in r["bands"]][::-1].index(band) >=
                        [b for _, b in r["bands"]][::-1].index(r["target"])) if avg is not None else None,
        "notes": notes,
        "disclaimer": "Quy tỉ lệ câu đúng ra thang 0–10 của từng kỹ năng để tham khảo, không phải điểm thi thật.",
    }


if __name__ == "__main__":
    from datetime import timedelta
    t0 = datetime(2026, 1, 1)
    assert remaining_seconds(None, t0, t0) is None and remaining_seconds(60, t0, t0 + timedelta(seconds=70)) == 0
    qs = [{"question_id": "a", "section": "vocabulary", "mondai_no": 1, "correct_answer": ["1"], "lesson_number": 3},
          {"question_id": "b", "section": "vocabulary", "mondai_no": 1, "correct_answer": ["2"], "lesson_number": 3},
          {"question_id": "c", "section": "listening", "mondai_no": 1, "correct_answer": ["3"]},
          {"question_id": "g", "section": "grammar_reading", "mondai_no": 1, "correct_answer": ["1"],
           "grammar_id": "GRA_000001", "grammar_pattern": "N1 は N2 です"}]
    s = score(qs, {"a": ["1"], "b": ["1"], "g": ["2"]})
    assert (s["correct"], s["incorrect"], s["unanswered"]) == (1, 2, 1) and s["listening_accuracy"] == 0.0
    assert s["weak_grammar_points"] == [{"grammar_id": "GRA_000001", "pattern": "N1 は N2 です", "total": 1, "correct": 0,
                                         "incorrect": 1, "unanswered": 0, "accuracy": 0.0}]
    r = readiness(s["by_section"])
    assert r["language_knowledge_reading"] == 40 and r["listening"] == 0 and r["likely_pass"] is False
    print("ok")
