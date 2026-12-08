"""Exam profiles per learning track (ADR-037). Pure data + helpers, no DB.

A *track* is one exam the learner prepares for (JLPT N5, JLPT N4, VSTEP B1, AWS DVA-C03). Its profile says how a mock
exam of that track is built and scored: section order and names, the current official timing, how many questions a
full paper has, and how the readiness estimate is computed. Every number carries the official page it was read from;
re-check them when registering for the exam (Personal_Development_System/README.md, rule 2).
"""

JLPT_SOURCES = ["https://www.jlpt.jp/e/guideline/testsections.html", "https://www.jlpt.jp/e/guideline/results.html",
                "https://info.jees-jlpt.jp/info/2026-2jisshiannnai.html"]

PROFILES: dict[str, dict] = {
    "JLPT_N5": {
        "subject": "ja", "title_vi": "JLPT N5", "level": "N5", "provider": "Japan Foundation / JEES",
        "sections": [
            {"key": "vocabulary", "name": "言語知識（文字・語彙）", "minutes": 20},
            {"key": "grammar_reading", "name": "言語知識（文法）・読解", "minutes": 40},
            {"key": "listening", "name": "聴解", "minutes": 30},
        ],
        "lessons": [1, 26],                    # Minna 1–25; 26 = "N5 bổ sung" (points outside Minna)
        "readiness": {
            "kind": "jlpt", "total": 180, "pass_total": 80,
            "parts": [{"key": "language_knowledge_reading", "sections": ["vocabulary", "grammar_reading"],
                       "scale": 120, "pass": 38},
                      {"key": "listening", "sections": ["listening"], "scale": 60, "pass": 19}],
        },
        "sources": JLPT_SOURCES,
    },
    "JLPT_N4": {
        "subject": "ja", "title_vi": "JLPT N4", "level": "N4", "provider": "Japan Foundation / JEES",
        "sections": [
            {"key": "vocabulary", "name": "言語知識（文字・語彙）", "minutes": 25},
            {"key": "grammar_reading", "name": "言語知識（文法）・読解", "minutes": 55},
            {"key": "listening", "name": "聴解", "minutes": 35},
        ],
        "lessons": [26, 51],                   # Minna 26–50; 51 = "N4 bổ sung"
        "notes": ["Thời gian 25/55/35 phút theo thông báo JEES 2026-2; ngưỡng đỗ 90/180 (sàn 38/120, 19/60) đối chiếu lại ngày 07/12/2026."],
        "readiness": {
            "kind": "jlpt", "total": 180, "pass_total": 90,
            "parts": [{"key": "language_knowledge_reading", "sections": ["vocabulary", "grammar_reading"],
                       "scale": 120, "pass": 38},
                      {"key": "listening", "sections": ["listening"], "scale": 60, "pass": 19}],
        },
        "sources": JLPT_SOURCES,
    },
    "AWS_DVA_C03": {
        # DVA-C02 was retired on 2026-11-30; DVA-C03 registration opened 2026-10-27 (exam guide, checked 2026-12-07)
        "subject": "cert", "title_vi": "AWS Certified Developer – Associate (DVA-C03)", "level": "Associate",
        "provider": "Amazon Web Services", "short_code": "DVA-C03",
        # one timed block: domains are mixed in the paper, the domain is only used to report results.
        # 65 questions = 50 scored + 15 unscored; multiple choice (1 of 4) and multiple response (2+ of 5+, all needed)
        "single_block": {"key": "exam", "name": "AWS DVA-C03", "minutes": 130, "questions": 65},
        "sections": [
            {"key": "development", "name": "Domain 1: Development with AWS Services", "weight": 30},
            {"key": "security", "name": "Domain 2: Security", "weight": 26},
            {"key": "testing_deployment", "name": "Domain 3: Testing and Deployment", "weight": 22},
            {"key": "troubleshooting", "name": "Domain 4: Troubleshooting and Optimization", "weight": 22},
        ],
        "readiness": {"kind": "scaled", "min": 100, "max": 1000, "pass": 720},   # compensatory: only the total counts
        "sources": ["https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html",
                    "https://aws.amazon.com/certification/certified-developer-associate/"],
        "notes": ["Thời lượng 130 phút và lệ phí 150 USD lấy từ trang chứng chỉ (exam guide C03 không ghi thời lượng)."],
    },
    "AWS_SAA_C03": {
        "subject": "cert", "title_vi": "AWS Certified Solutions Architect – Associate (SAA-C03)", "level": "Associate",
        "provider": "Amazon Web Services",
        "short_code": "SAA-C03",
        "single_block": {"key": "exam", "name": "AWS SAA-C03", "minutes": 130, "questions": 65},
        "sections": [
            {"key": "secure_architectures", "name": "Domain 1: Design Secure Architectures", "weight": 30},
            {"key": "resilient_architectures", "name": "Domain 2: Design Resilient Architectures", "weight": 26},
            {"key": "high_performing", "name": "Domain 3: Design High-Performing Architectures", "weight": 24},
            {"key": "cost_optimized", "name": "Domain 4: Design Cost-Optimized Architectures", "weight": 20},
        ],
        "readiness": {"kind": "scaled", "min": 100, "max": 1000, "pass": 720},
        "sources": ["https://aws.amazon.com/certification/certified-solutions-architect-associate/",
                    "https://d1.awsstatic.com/training-and-certification/docs-sa-assoc/AWS-Certified-Solutions-Architect-Associate_Exam-Guide.pdf"],
        "notes": ["Khung cấu trúc chuẩn bị sẵn cho lộ trình học sau DVA-C03; chưa nhập nội dung bài học/câu hỏi."],
    },
    "VSTEP_B1": {
        "subject": "en", "title_vi": "Tiếng Anh B2 (VSTEP · TOEIC)", "level": "B2", "provider": "Bộ GD&ĐT (VSTEP.3-5) · ETS (TOEIC 4 kỹ năng)",
        # only the auto-graded skills run through the exam engine; writing/speaking use rubric submissions
        "sections": [
            {"key": "listening", "name": "Listening", "minutes": 40},
            {"key": "reading", "name": "Reading", "minutes": 60},
        ],
        "readiness": {"kind": "band10", "bands": [[8.5, "C1"], [6.0, "B2"], [4.0, "B1"]], "target": "B2"},
        # Listening 3 parts / 35 q (8+12+15) ~40 min; Reading 4 passages / 40 q, 60 min; Writing 60 min (task 1 letter
        # >=120 words, 1/3; task 2 essay >=250 words, 2/3); Speaking 12 min, 3 parts. Each skill 0–10 (0.5 steps);
        # the average sets the level: 4.0–5.5 B1, 6.0–8.0 B2, 8.5–10 C1.
        # ETS CEFR B2 mapping for TOEIC: L >= 400, R >= 385, S >= 160, W >= 150.
        "sources": ["https://hoatieu.vn/phap-luat/quyet-dinh-729-qd-bgddt-nam-2015-ve-dang-de-thi-danh-gia-nang-luc-su-dung-tieng-anh-tu-bac-3-den-bac-5-111605",
                    "https://doanthanhnien.qnu.edu.vn/Resources/Docs/SubDomain/ttnn/Định dạng đề thi và tiêu chí chấm bậc 3 đến 5.pdf",
                    "https://www.ets.org/toeic/score-users/scores/cefr-mapping.html"],
        "notes": ["Mục tiêu B2 dùng chung: VSTEP 6.0–8.0/10 ↔ TOEIC 4 kỹ năng (L≥400, R≥385, S≥160, W≥150). Kiểm tra lại quy chế tại đơn vị thi khi đăng ký."],
    },
}
DEFAULT_TRACK = "JLPT_N5"


def get(track: str | None) -> dict:
    return PROFILES[track or DEFAULT_TRACK]


def section_order(track: str | None) -> list[str]:
    return [s["key"] for s in get(track)["sections"]]


def section_name(track: str | None, key: str) -> str:
    return next((s["name"] for s in get(track)["sections"] if s["key"] == key), key)


def current_minutes(track: str | None, section: str) -> int | None:
    """Current official time of one section (None = the track times the whole paper as one block)."""
    return next((s.get("minutes") for s in get(track)["sections"] if s["key"] == section), None)


def lesson_range(track: str | None) -> tuple[int, int] | None:
    r = get(track).get("lessons")
    return (r[0], r[1]) if r else None


def summary(track: str) -> dict:
    """What the UI needs to know about a track (no scoring internals)."""
    p = get(track)
    return {"track": track, "subject": p["subject"], "title_vi": p["title_vi"], "level": p["level"],
            "provider": p.get("provider"), "short_code": p.get("short_code"),
            "sections": p["sections"], "single_block": p.get("single_block"), "lessons": p.get("lessons"),
            "readiness_kind": p["readiness"]["kind"], "sources": p["sources"], "notes": p.get("notes", [])}
