"""SQL of the progress module (ADR-038). Core tables (tracks, attempts, activity) are read through hub.repo."""
import json

from ... import repo

SESSION_COLS = ("track", "date", "minutes", "kind", "note")
LAB_COLS = ("track", "title", "task_ref", "url", "note", "done_at")
SCORE_COLS = ("track", "date", "kind", "score", "max_score", "passed", "note")
REVIEW_TEXT = ("highlights", "done", "unfinished", "obstacles", "workload", "note")


def _insert(conn, table: str, cols: tuple, d: dict, created: bool = True) -> int:
    names = [c for c in cols if c in d] + (["created_at"] if created else [])
    vals = [d[c] for c in cols if c in d] + ([repo.iso()] if created else [])
    return conn.execute(f"INSERT INTO {table} ({','.join(names)}) VALUES ({','.join('?' * len(names))})", vals).lastrowid


def _delete(conn, table: str, rid: int) -> bool:
    return conn.execute(f"DELETE FROM {table} WHERE id=?", (rid,)).rowcount > 0


def sessions(conn, since: str = "", track: str | None = None) -> list[dict]:
    w, a = repo._track_sql(track)
    return repo.rows(conn.execute(f"SELECT * FROM study_sessions WHERE date>=?{w} ORDER BY date DESC, id DESC",
                                  (since, *a)))


def add_session(conn, d: dict) -> int:
    return _insert(conn, "study_sessions", SESSION_COLS, d)


def delete_session(conn, rid: int) -> bool:
    return _delete(conn, "study_sessions", rid)


def labs(conn, track: str | None = None) -> list[dict]:
    w, a = repo._track_sql(track)
    return repo.rows(conn.execute(f"SELECT * FROM lab_evidence WHERE 1=1{w} ORDER BY done_at DESC, id DESC", a))


def add_lab(conn, d: dict) -> int:
    return _insert(conn, "lab_evidence", LAB_COLS, d, created=False)


def delete_lab(conn, rid: int) -> bool:
    return _delete(conn, "lab_evidence", rid)


def scores(conn, track: str | None = None) -> list[dict]:
    w, a = repo._track_sql(track)
    return repo.rows(conn.execute(f"SELECT * FROM external_scores WHERE 1=1{w} ORDER BY date, id", a))


def add_score(conn, d: dict) -> int:
    return _insert(conn, "external_scores", SCORE_COLS, d)


def delete_score(conn, rid: int) -> bool:
    return _delete(conn, "external_scores", rid)


def _review(r: dict) -> dict:
    r["priorities"] = json.loads(r["priorities"]) if r.get("priorities") else []
    return r


def reviews(conn, limit: int = 52) -> list[dict]:
    return [_review(r) for r in repo.rows(conn.execute("SELECT * FROM weekly_reviews ORDER BY week DESC LIMIT ?",
                                                       (limit,)))]


def get_review(conn, week: str) -> dict | None:
    r = conn.execute("SELECT * FROM weekly_reviews WHERE week=?", (week,)).fetchone()
    return _review(dict(r)) if r else None


def put_review(conn, week: str, d: dict) -> None:
    vals = [d.get(c) for c in REVIEW_TEXT] + [json.dumps(d.get("priorities") or [], ensure_ascii=False), repo.iso()]
    conn.execute(f"INSERT INTO weekly_reviews (week, {','.join(REVIEW_TEXT)}, priorities, updated_at) "
                 f"VALUES (?,{','.join('?' * len(REVIEW_TEXT))},?,?) ON CONFLICT (week) DO UPDATE SET "
                 + ",".join(f"{c}=excluded.{c}" for c in (*REVIEW_TEXT, "priorities", "updated_at")), [week, *vals])


def self_explain(conn, track: str) -> bool | None:
    v = repo.get_setting(conn, f"self_explain:{track}", "")
    return None if v == "" else v == "1"


def set_self_explain(conn, track: str, value: bool | None) -> None:
    repo.set_setting(conn, f"self_explain:{track}", "" if value is None else "1" if value else "0")


def exam_attempt_entities(conn) -> list[dict]:
    """Export entity ExamAttempt: every submitted attempt in the app + scores entered from outside."""
    out = []
    for r in conn.execute("SELECT attempt_id, track, title, mode, started_at, submitted_at, result_json "
                          "FROM exam_attempts WHERE submitted_at IS NOT NULL ORDER BY submitted_at"):
        res = json.loads(r["result_json"])
        rd = res.get("readiness") or {}
        out.append({"id": r["attempt_id"], "track": r["track"], "date": r["submitted_at"][:10], "source": "app",
                    "kind": "mock_exam" if r["mode"] == "exam" else "practice", "title": r["title"],
                    "total": res["total"], "correct": res["correct"], "accuracy": res["accuracy"],
                    "estimated_score": rd.get("total"), "likely_pass": rd.get("likely_pass")})
    for s in scores(conn):
        out.append({"id": f"external-{s['id']}", "track": s["track"], "date": s["date"], "source": "manual",
                    "kind": s["kind"], "title": s["note"], "total": None, "correct": None, "accuracy": None,
                    "estimated_score": s["score"], "max_score": s["max_score"],
                    "likely_pass": None if s["passed"] is None else bool(s["passed"])})
    return out
