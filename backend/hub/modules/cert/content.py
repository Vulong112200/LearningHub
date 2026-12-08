"""Certification content (ADR-038): exam guide, bilingual lessons, flashcards and scenario questions, as controlled
JSON files under data/normalized/cert/<track>/. Pure checks + loading; the DB import lives in importer.py.

Every text a learner reads exists twice: `en` (the language of the exam; study notes written in AWS terminology, or a
verbatim `quote` from the official page) and `vi` (translation). Every knowledge item points at official AWS pages.

    python -m hub cert-check            # rule check of every file (agents run it before handing back)
"""
import json
import re
from pathlib import Path

from ...db import ROOT
from ...learning import profiles

CERT_DIR = ROOT / "data" / "normalized" / "cert"
REVIEW_DIR = ROOT / "data" / "normalized" / "ai_review"


def cert_tracks() -> list[str]:
    """All registered certification tracks from profiles.PROFILES."""
    return [k for k, p in profiles.PROFILES.items() if p.get("subject") == "cert"]


def track_dir(track: str) -> Path:
    return CERT_DIR / track.lower()


def review_file(track: str) -> Path:
    return REVIEW_DIR / f"{track.lower()}_questions_review.json"


def labs_file(track: str) -> Path:
    return track_dir(track) / "labs.json"


def track_id_prefix(track: str) -> str:
    """Short unique prefix for entity IDs so multiple AWS certs never collide on SQLite PRIMARY KEYs.
    E.g. AWS_DVA_C03 -> DVA_C03, AWS_SAA_C03 -> SAA_C03."""
    return track[4:] if track.startswith("AWS_") else track


# Backward-compatible mapping of all registered cert tracks -> data directory
TRACK_DIRS = {t: track_dir(t) for t in cert_tracks()}

OFFICIAL_URL = re.compile(r"^https://(docs\.aws\.amazon\.com|aws\.amazon\.com|repost\.aws/knowledge-center)/\S+$")
OPTION_IDS = "ABCDEF"
CHOOSE = {2: "(Choose TWO.)", 3: "(Choose THREE.)"}


def _id_regex(kind: str, track: str | None = None) -> re.Pattern:
    """ID pattern for lesson/card/question.
    - AWS_DVA_C03 accepts both legacy `AWS_{L|C|Q}_...` and prefixed `DVA_C03_{L|C|Q}_...` for backward compatibility.
    - Every other cert track (e.g. AWS_SAA_C03) requires `<PREFIX>_{L|C|Q}_...` to prevent PK collisions."""
    tag, digits = {"lesson": ("L", r"\d{2}"), "card": ("C", r"\d{3}"), "question": ("Q", r"\d{3}")}[kind]
    if track is None or track == "AWS_DVA_C03":
        prefixes = "AWS|DVA_C03" if track == "AWS_DVA_C03" else r"[A-Z0-9_]+"
    else:
        prefixes = re.escape(track_id_prefix(track))
    return re.compile(rf"^(?:{prefixes})_{tag}_\d{{1,2}}_\d{{1,2}}_{digits}$")


_ID = {k: _id_regex(k) for k in ("lesson", "card", "question")}


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def load_labs(track: str, data_dir: Path | None = None) -> list[dict]:
    d = data_dir or track_dir(track)
    return load_json(d / "labs.json") or []


def load_track(track: str, data_dir: Path | None = None) -> dict:
    """{guide, lessons:[...], cards:[...], questions:[...]} with task_id stamped on lessons from their file."""
    d = data_dir or track_dir(track)
    out = {"guide": load_json(d / "exam_guide.json"), "lessons": [], "cards": [], "questions": []}
    for f in sorted((d / "topics").glob("*.json")) if (d / "topics").exists() else []:
        t = load_json(f)
        out["lessons"] += [{**x, "task_id": t["task_id"]} for x in t["lessons"]]
    for kind, sub in (("cards", "flashcards"), ("questions", "questions")):
        if (d / sub).exists():
            for f in sorted((d / sub).glob("*.json")):
                out[kind] += load_json(f)
    return out


def guide_index(guide: dict) -> dict:
    """task_id -> {domain key, skill ids}."""
    return {t["id"]: {"domain": dm["key"], "skills": {s["id"] for s in t["skills"]}, "title": t["title"]}
            for dm in guide["domains"] for t in dm["tasks"]}


# ------------------------------------------------------------------ pure checks: list of (code, severity, message)
def _bi(x, where: str) -> list:
    if not isinstance(x, dict) or not str(x.get("en") or "").strip() or not str(x.get("vi") or "").strip():
        return [("missing_translation", "error", f"{where}: cần cả 'en' và 'vi'")]
    return []


def _refs(refs, where: str) -> list:
    if not refs:
        return [("missing_reference", "error", f"{where}: cần ít nhất 1 tài liệu chính thức (references)")]
    out = []
    for r in refs:
        if not isinstance(r, dict) or not r.get("title") or not OFFICIAL_URL.match(r.get("url") or ""):
            out.append(("unofficial_reference", "error", f"{where}: tham chiếu phải có title và URL docs/aws.amazon.com: {r}"))
    return out


def check_lesson(x: dict, index: dict, track: str | None = None) -> list:
    issues = []
    if not _id_regex("lesson", track).match(x.get("id", "")):
        pfx = track_id_prefix(track) if track and track != "AWS_DVA_C03" else "AWS/DVA_C03"
        issues.append(("bad_id", "error", f"id {x.get('id')} sai mẫu {pfx}_L_<d>_<t>_<nn>"))
    task = index.get(x.get("task_id"))
    if not task:
        return issues + [("unknown_task", "error", f"task {x.get('task_id')} không có trong exam guide")]
    if not x.get("skill_ids") or not set(x["skill_ids"]) <= task["skills"]:
        issues.append(("unknown_skill", "error", f"skill_ids {x.get('skill_ids')} phải thuộc task {x['task_id']}"))
    issues += _bi(x.get("title"), "title")
    if not x.get("points"):
        issues.append(("empty_lesson", "error", "bài học không có điểm kiến thức (points)"))
    for i, p in enumerate(x.get("points") or [], 1):
        issues += _bi(p, f"point {i}") + _refs(p.get("references"), f"point {i}")
        q = p.get("quote")
        if q is not None and (not str(q.get("text") or "").strip() or not OFFICIAL_URL.match(q.get("url") or "")):
            issues.append(("bad_quote", "error", f"point {i}: quote cần text nguyên văn + URL chính thức"))
    for i, t in enumerate(x.get("exam_tips") or [], 1):
        issues += _bi(t, f"exam_tip {i}")
    for g in x.get("glossary") or []:
        if not g.get("term") or not g.get("vi"):
            issues.append(("bad_glossary", "error", f"glossary cần term + vi: {g}"))
    return issues


def check_card(c: dict, index: dict, track: str | None = None) -> list:
    issues = []
    if not _id_regex("card", track).match(c.get("id", "")):
        pfx = track_id_prefix(track) if track and track != "AWS_DVA_C03" else "AWS/DVA_C03"
        issues.append(("bad_id", "error", f"id {c.get('id')} sai mẫu {pfx}_C_<d>_<t>_<nnn>"))
    task = index.get(c.get("task_id"))
    if not task:
        return issues + [("unknown_task", "error", f"task {c.get('task_id')} không có trong exam guide")]
    if c.get("skill_id") not in task["skills"]:
        issues.append(("unknown_skill", "error", f"skill_id {c.get('skill_id')} phải thuộc task {c['task_id']}"))
    return issues + _bi(c.get("front"), "front") + _bi(c.get("back"), "back") + _refs(c.get("references"), "card")


def check_question(q: dict, index: dict, track: str | None = None) -> list:
    issues = []
    if not _id_regex("question", track).match(q.get("id", "")):
        pfx = track_id_prefix(track) if track and track != "AWS_DVA_C03" else "AWS/DVA_C03"
        issues.append(("bad_id", "error", f"id {q.get('id')} sai mẫu {pfx}_Q_<d>_<t>_<nnn>"))
    task = index.get(q.get("task_id"))
    if not task:
        return issues + [("unknown_task", "error", f"task {q.get('task_id')} không có trong exam guide")]
    if not q.get("skill_ids") or not set(q["skill_ids"]) <= task["skills"]:
        issues.append(("unknown_skill", "error", f"skill_ids {q.get('skill_ids')} phải thuộc task {q['task_id']}"))
    issues += _bi(q.get("question"), "question") + _bi(q.get("explanation"), "explanation")
    opts = q.get("options") or []
    n_sel = q.get("select_count")
    ids = [o.get("id") for o in opts]
    if n_sel == 1:
        if len(opts) != 4:
            issues.append(("option_count", "error", f"câu chọn 1 phải có đúng 4 lựa chọn (có {len(opts)})"))
    elif n_sel in CHOOSE:
        if len(opts) < 5:
            issues.append(("option_count", "error", f"câu chọn {n_sel} phải có ≥5 lựa chọn (có {len(opts)})"))
        if CHOOSE[n_sel] not in (q.get("question") or {}).get("en", ""):
            issues.append(("missing_choose", "error", f"câu chọn nhiều phải ghi {CHOOSE[n_sel]} trong đề tiếng Anh"))
    else:
        issues.append(("bad_select_count", "error", f"select_count phải là 1, 2 hoặc 3 (là {n_sel})"))
    if ids != list(OPTION_IDS[:len(opts)]):
        issues.append(("option_ids", "error", f"id lựa chọn phải là A, B, C... theo thứ tự (là {ids})"))
    for o in opts:
        issues += _bi(o, f"option {o.get('id')}")
    texts = [str(o.get("en") or "").strip().lower() for o in opts]
    if len(set(texts)) != len(texts):
        issues.append(("duplicate_option", "error", "hai lựa chọn trùng nội dung"))
    ans = q.get("answer") or []
    if len(ans) != n_sel or len(set(ans)) != len(ans) or not set(ans) <= set(ids):
        issues.append(("bad_answer", "error", f"answer {ans} phải gồm đúng {n_sel} id lựa chọn khác nhau"))
    expl = q.get("option_explanations") or {}
    for i in ids:
        issues += _bi(expl.get(i), f"option_explanations[{i}]")
    issues += _refs(q.get("references"), "question")
    if any(re.search(r"\b(all|none) of the above\b", t) for t in texts):
        issues.append(("above_option", "warning", "tránh lựa chọn 'all/none of the above'"))
    return issues


def check_track(track: str, data_dir: Path | None = None) -> dict:
    """Every rule over every file + coverage and duplicates. {kind: {id: issues}}, plus 'coverage' problems."""
    data = load_track(track, data_dir)
    if not data["guide"]:
        return {"lessons": {}, "cards": {}, "questions": {}, "coverage": [f"Thiếu exam_guide.json cho {track}"],
                "counts": {"lessons": 0, "cards": 0, "questions": 0}}
    index = guide_index(data["guide"])
    out: dict = {"lessons": {}, "cards": {}, "questions": {}, "coverage": [], "counts": {}}
    seen: dict[str, set] = {"lessons": set(), "cards": set(), "questions": set()}
    qtext: dict[str, str] = {}
    for kind, fn in (("lessons", check_lesson), ("cards", check_card), ("questions", check_question)):
        for x in data[kind]:
            if x.get("excluded"):
                continue
            iss = fn(x, index, track=track)
            if x.get("id") in seen[kind]:
                iss.append(("duplicate_id", "error", f"id {x.get('id')} lặp"))
            seen[kind].add(x.get("id"))
            if kind == "questions":
                key = re.sub(r"\W+", " ", (x.get("question") or {}).get("en", "").lower()).strip()
                if key in qtext:
                    iss.append(("duplicate_question", "error", f"trùng đề với {qtext[key]}"))
                qtext.setdefault(key, x.get("id"))
            if iss:
                out[kind][x.get("id")] = iss
        out["counts"][kind] = len(seen[kind])
    covered = {s for x in data["lessons"] if not x.get("excluded") for s in x.get("skill_ids", [])}
    for tid, t in index.items():
        for s in sorted(t["skills"] - covered):
            out["coverage"].append(f"skill {s} chưa có bài học")
    return out
