"""Progress module, pure functions (ADR-038): weeks, study-time totals, phase-change checklist, export rows.

Rule from the learner's management spec §6: data that was never entered is shown as missing, never as 0. So a week
with no target has target None, a track with fewer than 3 mock exams has mock_stable None ("chưa đủ dữ liệu").
"""
from datetime import date, datetime, timedelta

from ...learning.analytics import active_seconds

MOCK_WINDOW = 3          # the last N exam-mode attempts must all reach the pass mark ("mock ổn định")


def week_start(d: date) -> date:
    """Monday of the ISO week containing d."""
    return d - timedelta(days=d.weekday())


def weeks_back(today: date, n: int) -> list[date]:
    """The Mondays of the last n weeks, oldest first (the current week last)."""
    cur = week_start(today)
    return [cur - timedelta(weeks=i) for i in range(n - 1, -1, -1)]


def auto_minutes_by_day(events: list[dict]) -> dict[str, int]:
    """In-app activity [{t, track}] -> {(track, YYYY-MM-DD): minutes}, estimated per day with analytics.active_seconds
    (gaps of at most 5 minutes between two answers/reviews)."""
    by: dict[tuple, list[str]] = {}
    for e in events:
        by.setdefault((e["track"], e["t"][:10]), []).append(e["t"])
    return {k: round(active_seconds(ts) / 60) for k, ts in by.items()}


def week_rows(weeks: list[date], auto: dict, manual: list[dict], track: str, target_hours: float | None) -> list[dict]:
    """One row per week for one track: auto (in-app) + manual minutes, the target, and adherence = actual/target."""
    out = []
    for w in weeks:
        days = {(w + timedelta(days=i)).isoformat() for i in range(7)}
        a = sum(v for (t, d), v in auto.items() if t == track and d in days)
        m = sum(s["minutes"] for s in manual if s["track"] == track and s["date"] in days)
        target = round(target_hours * 60) if target_hours is not None else None
        out.append({"week": w.isoformat(), "auto_minutes": a, "manual_minutes": m, "total_minutes": a + m,
                    "target_minutes": target,
                    "adherence": round(100 * (a + m) / target) if target else None})
    return out


def days_left(exam_date: str | None, today: date) -> int | None:
    return (date.fromisoformat(exam_date) - today).days if exam_date else None


def mock_stable(attempts: list[dict], window: int = MOCK_WINDOW) -> dict:
    """attempts: submitted attempts of one track, oldest first, with readiness. Only exam mode counts (practice shows
    the answer after each question). {value: True/False/None, n, passed} — None while fewer than `window` exams."""
    exams = [a for a in attempts if a["mode"] == "exam" and a.get("readiness")]
    last = exams[-window:]
    passed = sum(1 for a in last if a["readiness"].get("likely_pass"))
    return {"value": None if len(last) < window else passed == window, "n": len(exams), "passed": passed,
            "window": window}


def checklist(stable: dict, self_explain: bool | None, labs: int) -> list[dict]:
    """Phase-change rule (03_learning_and_certifications.md): stable mocks + can explain it yourself + a lab."""
    return [
        {"key": "mock_stable", "label": f"{stable['window']} lượt thi thử gần nhất đều đạt ngưỡng", "value": stable["value"],
         "detail": (f"Chưa đủ dữ liệu: mới có {stable['n']} lượt chế độ thi" if stable["value"] is None
                    else f"{stable['passed']}/{stable['window']} lượt gần nhất đạt")},
        {"key": "self_explain", "label": "Tự giải thích được các chủ đề chính (tự đánh giá)", "value": self_explain,
         "detail": "Chưa tự đánh giá" if self_explain is None else ""},
        {"key": "lab", "label": "Có lab / sản phẩm minh chứng", "value": labs > 0 if labs else None,
         "detail": f"{labs} minh chứng" if labs else "Chưa nhập minh chứng nào"},
    ]


def iso_week_label(monday: str) -> str:
    y, w, _ = date.fromisoformat(monday).isocalendar()
    return f"{y}-W{w:02d}"


def study_session_entities(auto: dict, manual: list[dict]) -> list[dict]:
    """Export entity StudySession: one row per (track, day) of in-app time + every manual session."""
    rows = [{"id": f"auto-{t}-{d}", "track": t, "date": d, "minutes": m, "kind": "app", "source": "auto", "note": None}
            for (t, d), m in sorted(auto.items()) if m > 0]
    rows += [{"id": f"manual-{s['id']}", "track": s["track"], "date": s["date"], "minutes": s["minutes"],
              "kind": s["kind"], "source": "manual", "note": s["note"]} for s in manual]
    return sorted(rows, key=lambda r: (r["date"], r["track"], r["id"]))


def parse_day(s: str) -> date:
    return datetime.fromisoformat(s).date() if "T" in s else date.fromisoformat(s)
