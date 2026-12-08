"""SQLite schema and connection. Plain sqlite3, no ORM (see docs/ARCHITECTURE.md ADR-002)."""
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "data" / "database" / "hub.sqlite"

SCHEMA = """
CREATE TABLE IF NOT EXISTS sources (
  source_id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,              -- pdf|mp3|csv|website|google_drive|google_doc|notebooklm|youtube|...
  name TEXT NOT NULL,
  location TEXT,                          -- local path (forward slashes)
  url TEXT,
  reliability TEXT NOT NULL CHECK (reliability IN
    ('OFFICIAL','PRIMARY','EDUCATIONAL','SUPPLEMENTARY','AI_GENERATED','USER_CREATED')),
  purpose TEXT,
  level TEXT DEFAULT 'N5',
  size_bytes INTEGER,
  page_count INTEGER,
  duration_seconds REAL,
  content_hash TEXT,
  processing_status TEXT NOT NULL DEFAULT 'pending' CHECK (processing_status IN
    ('pending','importing','extracting','normalizing','validating','verified','needs_review','failed','registered')),
  access_status TEXT CHECK (access_status IN
    ('local','accessible','requires_auth','manual_export','unreachable','unchecked')),
  checked_at TEXT,
  imported_at TEXT,
  record_count INTEGER DEFAULT 0,
  notes TEXT,
  error TEXT
);

-- RAW layer: immutable original content. Triggers below forbid UPDATE/DELETE.
CREATE TABLE IF NOT EXISTS raw_records (
  raw_id INTEGER PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(source_id),
  locator TEXT NOT NULL,                  -- e.g. "row:12" or "page:3"
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  extraction_method TEXT NOT NULL,
  extracted_at TEXT NOT NULL,
  UNIQUE (source_id, locator, content_hash)
);
CREATE TRIGGER IF NOT EXISTS raw_no_update BEFORE UPDATE ON raw_records
BEGIN SELECT RAISE(ABORT, 'raw_records are immutable'); END;
CREATE TRIGGER IF NOT EXISTS raw_no_delete BEFORE DELETE ON raw_records
BEGIN SELECT RAISE(ABORT, 'raw_records are immutable'); END;

CREATE TABLE IF NOT EXISTS vocabulary (
  id TEXT PRIMARY KEY,                    -- VOC_000001
  word TEXT NOT NULL,                     -- front as written (kanji or kana)
  reading TEXT,                           -- kana reading
  romaji TEXT,
  han_viet TEXT,
  meaning_vi TEXT,
  part_of_speech TEXT,
  verb_group INTEGER CHECK (verb_group IN (1,2,3)),
  lesson_number INTEGER,
  deck TEXT,
  topic TEXT,                             -- JSON array
  example_jp TEXT,
  example_romaji TEXT,
  example_vi TEXT,
  level TEXT NOT NULL DEFAULT 'N5',
  source_ids TEXT NOT NULL DEFAULT '[]',  -- JSON array
  raw_ids TEXT NOT NULL DEFAULT '[]',     -- JSON array
  verification_status TEXT NOT NULL DEFAULT 'normalized' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  review_notes TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  dictionary_form TEXT,                   -- from JMdict; basis for verb_group
  verified_by TEXT                        -- NULL | ai (audit + dictionaries) | user | pending_user (edited, awaiting approval)
);
CREATE INDEX IF NOT EXISTS vocab_lesson ON vocabulary(lesson_number);
CREATE INDEX IF NOT EXISTS vocab_word ON vocabulary(word);

CREATE TABLE IF NOT EXISTS validation_issues (
  issue_id INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('error','warning','info')),
  message TEXT NOT NULL,
  suggestion TEXT,                        -- AI/rule suggested fix, never auto-applied
  origin TEXT NOT NULL DEFAULT 'rule' CHECK (origin IN ('rule','ai_review','user')),
  resolved INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS issues_entity ON validation_issues(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS review_actions (
  action_id INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  note TEXT,
  before_json TEXT,
  after_json TEXT,
  acted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS srs_cards (
  card_id INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('jp_vi','vi_jp','front_back')),   -- front_back: cert/English cards
  track TEXT NOT NULL DEFAULT 'JLPT_N5',
  status TEXT NOT NULL DEFAULT 'new',
  ease REAL NOT NULL DEFAULT 2.5,
  interval_days REAL NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,        -- consecutive successful reviews
  lapses INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  incorrect_count INTEGER NOT NULL DEFAULT 0,
  first_studied TEXT,
  last_studied TEXT,
  due_at TEXT,
  UNIQUE (entity_type, entity_id, direction)
);

CREATE TABLE IF NOT EXISTS review_log (
  log_id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES srs_cards(card_id),
  rating TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  prev_interval REAL,
  new_interval REAL
);

CREATE TABLE IF NOT EXISTS assets (
  asset_id TEXT PRIMARY KEY,              -- AUD_000001 / IMG_...
  source_id TEXT REFERENCES sources(source_id),
  kind TEXT NOT NULL CHECK (kind IN ('audio','image','document')),
  file_path TEXT NOT NULL,                -- relative to project root
  mime_type TEXT,
  duration_seconds REAL,
  page_number INTEGER,
  transcript_status TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS exams (
  exam_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  level TEXT NOT NULL,
  exam_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  is_official INTEGER NOT NULL,
  duration_minutes INTEGER,
  track TEXT NOT NULL DEFAULT 'JLPT_N5',  -- learning track (ADR-037); questions inherit it through exam_id
  data_json TEXT NOT NULL,                -- sections, mondai, timing notes, as transcribed
  source_ids TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'needs_review'
);

CREATE TABLE IF NOT EXISTS grammar (
  id TEXT PRIMARY KEY,                    -- GRA_000001
  pattern TEXT NOT NULL,
  lesson_number INTEGER,                  -- Minna lesson; NULL = N5 point outside Minna 1–25
  grammar_name_vi TEXT,
  meaning_vi TEXT NOT NULL,
  formation TEXT NOT NULL,
  explanation_vi TEXT,
  data_json TEXT NOT NULL,                -- usage, restrictions, formality, similar_patterns, common_mistakes,
                                          -- examples, handbook_refs, handbook_errors, level_note
  origin TEXT NOT NULL,                   -- handbook | handbook+ai | ai
  level TEXT NOT NULL DEFAULT 'N5',
  source_ids TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  verified_by TEXT,
  review_notes TEXT
);

CREATE TABLE IF NOT EXISTS kanji (
  id TEXT PRIMARY KEY,                    -- KAN_000001
  kanji TEXT NOT NULL UNIQUE,
  han_viet TEXT,
  meaning_vi TEXT NOT NULL,
  onyomi TEXT NOT NULL DEFAULT '[]',
  kunyomi TEXT NOT NULL DEFAULT '[]',
  stroke_count INTEGER,
  example_words TEXT NOT NULL DEFAULT '[]',
  level TEXT NOT NULL DEFAULT 'N5',
  source_ids TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  verified_by TEXT,
  review_notes TEXT
);

CREATE TABLE IF NOT EXISTS number_categories (   -- numbers/counters/dates topic (ADR-029)
  key TEXT PRIMARY KEY,                   -- hon, nichi, gatsu…
  position INTEGER NOT NULL,
  title_vi TEXT NOT NULL,
  rule_vi TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS numbers (
  id TEXT PRIMARY KEY,                    -- NUM_hon_三本 / NUM_hon_nan
  category TEXT NOT NULL,
  position INTEGER NOT NULL,              -- file order (category, then item)
  jp TEXT NOT NULL,
  reading TEXT NOT NULL,
  romaji TEXT,
  meaning_vi TEXT NOT NULL,
  irregular INTEGER NOT NULL DEFAULT 0,   -- 1 = special/sound-changed form to memorise; only these get SRS cards
  data_json TEXT NOT NULL,                -- alt_readings, note_vi, example_jp, example_vi, review_log
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  verified_by TEXT,
  review_notes TEXT
);

CREATE TABLE IF NOT EXISTS kaiwa (        -- supplementary conversations (spec §7.4, ADR-023); never exam content
  id TEXT PRIMARY KEY,                    -- KAI_001
  topic TEXT NOT NULL,
  title_vi TEXT NOT NULL,
  situation_vi TEXT,
  data_json TEXT NOT NULL,                -- lines [{speaker, jp, hiragana, vi}], vocab refs, grammar refs, review_log
  origin TEXT NOT NULL DEFAULT 'ai',
  level TEXT NOT NULL DEFAULT 'N5',
  source_ids TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  verified_by TEXT,
  review_notes TEXT
);

CREATE TABLE IF NOT EXISTS passages (
  passage_id TEXT PRIMARY KEY,
  exam_id TEXT REFERENCES exams(exam_id),
  text TEXT NOT NULL,
  source_page INTEGER,
  image_asset_id TEXT REFERENCES assets(asset_id)
);

CREATE TABLE IF NOT EXISTS questions (
  question_id TEXT PRIMARY KEY,
  exam_id TEXT REFERENCES exams(exam_id),
  section TEXT NOT NULL,
  section_id TEXT,
  mondai_no INTEGER,
  mondai_type TEXT,
  number INTEGER,
  question_text TEXT,
  instruction TEXT,
  passage_id TEXT REFERENCES passages(passage_id),
  options TEXT NOT NULL,                  -- JSON [{option_id, text, image_asset_id?}]
  correct_answer TEXT NOT NULL,           -- JSON ["4"]
  answer_type TEXT NOT NULL DEFAULT 'single_choice',
  extra_json TEXT,                        -- ordering data, flags (options_audio_only, ...)
  explanation_vi TEXT,
  explanation_origin TEXT,                -- AI_GENERATED | USER_CREATED | OFFICIAL
  audio_asset_id TEXT REFERENCES assets(asset_id),
  image_asset_id TEXT REFERENCES assets(asset_id),
  transcript TEXT,
  level TEXT NOT NULL DEFAULT 'N5',
  source_ids TEXT NOT NULL DEFAULT '[]',
  source_page INTEGER,
  extraction_method TEXT,
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  review_notes TEXT
);

-- Mock exam engine (spec Part 9). An attempt freezes its question list and section timing at start.
CREATE TABLE IF NOT EXISTS exam_attempts (
  attempt_id TEXT PRIMARY KEY,            -- ATT_20261114_153000_ab12
  exam_id TEXT,                           -- NULL for practice sets built from the question bank
  title TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('exam','practice')),
  config_json TEXT NOT NULL,              -- {filter, sections:[{section_id,name,section,duration_sec|null,question_ids}]}
  current_section INTEGER NOT NULL DEFAULT 0,
  section_started_at TEXT,
  started_at TEXT NOT NULL,
  submitted_at TEXT,
  result_json TEXT,
  track TEXT NOT NULL DEFAULT 'JLPT_N5'
);
CREATE TABLE IF NOT EXISTS attempt_answers (
  attempt_id TEXT NOT NULL REFERENCES exam_attempts(attempt_id),
  question_id TEXT NOT NULL,
  answer TEXT,                            -- JSON list of option_ids; NULL = not answered
  flagged INTEGER NOT NULL DEFAULT 0,
  is_correct INTEGER,
  answered_at TEXT,
  PRIMARY KEY (attempt_id, question_id)
);
-- Learning tracks (ADR-037): one row per exam the learner prepares for. Exam structure lives in learning/profiles.py;
-- this table keeps what the learner sets (exam date, weekly hours target) and whether the track is in use.
CREATE TABLE IF NOT EXISTS tracks (
  track TEXT PRIMARY KEY,                 -- JLPT_N5 | JLPT_N4 | VSTEP_B1 | AWS_DVA_C03
  subject TEXT NOT NULL,                  -- ja | en | cert
  title_vi TEXT NOT NULL,
  position INTEGER NOT NULL,
  exam_date TEXT,                         -- planned/registered exam date (YYYY-MM-DD), NULL = not set
  weekly_target_hours REAL,               -- NULL = not set (never treated as 0)
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS settings (     -- learner preferences, e.g. daily_goal (ADR-022)
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Progress module (ADR-038). Study time inside the app is derived from activity (never stored); these tables keep
-- only what the learner enters. Missing data stays missing: nothing here is ever read as 0.
CREATE TABLE IF NOT EXISTS study_sessions (   -- manual study time outside the app (Udemy, lab, docs, books)
  id INTEGER PRIMARY KEY,
  track TEXT NOT NULL REFERENCES tracks(track),
  date TEXT NOT NULL,                     -- YYYY-MM-DD (learner's timezone)
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 1440),
  kind TEXT NOT NULL CHECK (kind IN ('app','video','lab','docs','reading','other')),
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS study_sessions_date ON study_sessions(date);
CREATE TABLE IF NOT EXISTS weekly_reviews (   -- template 07_tracking_templates.md §1
  week TEXT PRIMARY KEY,                  -- Monday of the ISO week, YYYY-MM-DD
  highlights TEXT, done TEXT, unfinished TEXT, obstacles TEXT,
  priorities TEXT,                        -- JSON list (3 priorities for next week)
  workload TEXT CHECK (workload IN ('light','normal','high')),
  note TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lab_evidence (     -- labs/products that prove a skill (phase-change rule)
  id INTEGER PRIMARY KEY,
  track TEXT NOT NULL REFERENCES tracks(track),
  title TEXT NOT NULL,
  task_ref TEXT,                          -- exam-guide task / lesson it proves, e.g. "1.2"
  url TEXT,
  note TEXT,
  done_at TEXT NOT NULL
);
-- Lessons and flashcards of the non-Japanese modules (certification, English; ADR-038). Content comes from controlled
-- JSON files (data/normalized/cert/<track>/...); every text is bilingual (en = exam language, vi = translation).
CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,                    -- AWS_L_1_2_01
  track TEXT NOT NULL,
  section TEXT NOT NULL,                  -- exam section / domain key (profiles.py)
  unit TEXT NOT NULL,                     -- exam-guide task id ("1.2") or topic key
  position INTEGER NOT NULL,
  title_en TEXT NOT NULL,
  title_vi TEXT NOT NULL,
  data_json TEXT NOT NULL,                -- skill_ids, points[{en, vi, quote?, references, volatile}], exam_tips, glossary
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  verified_by TEXT,
  review_notes TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS lessons_track ON lessons(track, section, unit);
CREATE TABLE IF NOT EXISTS lesson_progress (
  lesson_id TEXT PRIMARY KEY,
  track TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  note TEXT
);
CREATE INDEX IF NOT EXISTS lesson_progress_track ON lesson_progress(track);
CREATE TABLE IF NOT EXISTS cards (        -- SRS entity 'card', direction 'front_back'
  id TEXT PRIMARY KEY,                    -- AWS_C_1_2_001
  track TEXT NOT NULL,
  section TEXT NOT NULL,
  unit TEXT NOT NULL,
  position INTEGER NOT NULL,
  front_en TEXT NOT NULL, front_vi TEXT NOT NULL,
  back_en TEXT NOT NULL, back_vi TEXT NOT NULL,
  data_json TEXT NOT NULL,                -- skill_id, references
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (verification_status IN
    ('raw','extracted','normalized','needs_review','verified','rejected')),
  verified_by TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS cards_track ON cards(track, section, unit);
CREATE TABLE IF NOT EXISTS external_scores (  -- scores from outside the app: official practice sets, real exam
  id INTEGER PRIMARY KEY,
  track TEXT NOT NULL REFERENCES tracks(track),
  date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('official_practice','external_mock','real_exam')),
  score REAL NOT NULL,
  max_score REAL NOT NULL CHECK (max_score > 0),
  passed INTEGER,                         -- real exam result; NULL = not applicable / unknown
  note TEXT,
  created_at TEXT NOT NULL
);

-- English module (VSTEP B1, ADR-040)
CREATE TABLE IF NOT EXISTS en_tasks (
  id TEXT PRIMARY KEY,                    -- EN_W_T1_01, EN_S_P2_01
  track TEXT NOT NULL REFERENCES tracks(track),
  skill TEXT NOT NULL CHECK (skill IN ('writing','speaking')),
  part TEXT NOT NULL,                     -- task1 | task2 | work | part1 | part2 | part3
  title TEXT NOT NULL,
  prompt_en TEXT NOT NULL,
  prompt_vi TEXT NOT NULL,
  data_json TEXT NOT NULL,                -- min_words, target_minutes, rubric_points, sample_outline, cues, ...
  verification_status TEXT NOT NULL DEFAULT 'verified',
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS en_submissions (
  id INTEGER PRIMARY KEY,
  track TEXT NOT NULL REFERENCES tracks(track),
  task_id TEXT REFERENCES en_tasks(id),
  skill TEXT NOT NULL CHECK (skill IN ('writing','speaking')),
  content_text TEXT,                      -- essay / transcript / notes
  word_count INTEGER,
  duration_seconds INTEGER,
  audio_path TEXT,                        -- relative path under data/user_audio/ (gitignored)
  rubric_scores_json TEXT,                -- {criterion: 0..10}
  overall_score REAL,                     -- 0..10 rounded to 0.5
  feedback_vi TEXT,                       -- learner self-notes or Claude feedback (/cham-viet-vstep)
  graded_by TEXT,                         -- 'self' | 'claude' | NULL
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS en_error_log (
  id INTEGER PRIMARY KEY,
  track TEXT NOT NULL REFERENCES tracks(track),
  submission_id INTEGER REFERENCES en_submissions(id),
  skill TEXT NOT NULL CHECK (skill IN ('writing','speaking','listening','reading')),
  category TEXT NOT NULL,                 -- grammar | vocabulary | coherence | task_response | pronunciation | fluency
  pattern TEXT NOT NULL,
  correction TEXT,
  note_vi TEXT,
  count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
"""


def connect(path: Path | str = DEFAULT_DB) -> sqlite3.Connection:
    if str(path) != ":memory:":
        Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    migrate(conn)
    return conn


SRS_DIRECTIONS = "'jp_vi','vi_jp','front_back'"


def _widen_srs_directions(conn: sqlite3.Connection) -> None:
    """Databases from before ADR-037 have CHECK (direction IN ('jp_vi','vi_jp')). SQLite cannot alter a CHECK, so
    the table is rebuilt once with the same rows and card ids (review_log keeps pointing at them)."""
    sql = conn.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='srs_cards'").fetchone()[0]
    if "'front_back'" in sql:
        return
    new_sql = sql.replace("CREATE TABLE srs_cards", "CREATE TABLE srs_cards_new", 1).replace(
        "'jp_vi','vi_jp')", SRS_DIRECTIONS + ")", 1)
    cols = ",".join(r[1] for r in conn.execute("PRAGMA table_info(srs_cards)"))
    conn.commit()
    conn.execute("PRAGMA foreign_keys = OFF")          # cannot change inside a transaction; review_log -> srs_cards
    try:
        conn.executescript(f"BEGIN; {new_sql}; INSERT INTO srs_cards_new ({cols}) SELECT {cols} FROM srs_cards; "
                           f"DROP TABLE srs_cards; ALTER TABLE srs_cards_new RENAME TO srs_cards; COMMIT;")
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


TRACKS = (   # track, subject, title, position, default_active (see learning/profiles.py for the exam structure)
    ("JLPT_N5", "ja", "Tiếng Nhật · JLPT N5", 1, 1),
    ("JLPT_N4", "ja", "Tiếng Nhật · JLPT N4", 2, 1),
    ("VSTEP_B1", "en", "Tiếng Anh · VSTEP B1", 3, 1),
    ("AWS_DVA_C03", "cert", "AWS Developer Associate (DVA-C03)", 4, 1),
    ("AWS_SAA_C03", "cert", "AWS Solutions Architect Associate (SAA-C03)", 5, 0),
)


def migrate(conn: sqlite3.Connection) -> None:
    """Create missing tables/columns; safe on any older database (also run after a restore)."""
    conn.executescript(SCHEMA)
    for table, column in (("vocabulary", "dictionary_form TEXT"), ("vocabulary", "verified_by TEXT"),
                          ("questions", "verified_by TEXT"),
                          ("srs_cards", "weak_cleared_at TEXT"),   # cram "Nhớ" after the last miss (ADR-027)
                          # learning tracks (ADR-037): every row from before belongs to JLPT N5
                          ("exams", "track TEXT NOT NULL DEFAULT 'JLPT_N5'"),
                          ("exam_attempts", "track TEXT NOT NULL DEFAULT 'JLPT_N5'"),
                          ("srs_cards", "track TEXT NOT NULL DEFAULT 'JLPT_N5'")):   # databases created before these columns
        if column.split()[0] not in {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {column}")
    # 5 correct in a row = mastered in every mode (ADR-030); fixes cards classified by the mode of their last review
    conn.execute("UPDATE srs_cards SET status='mastered' WHERE reps>=5 AND status='reviewing'")
    conn.executemany(
        "INSERT OR IGNORE INTO tracks (track, subject, title_vi, position, active) VALUES (?,?,?,?,?)", TRACKS
    )
    conn.execute("CREATE INDEX IF NOT EXISTS exams_track ON exams(track)")
    conn.execute("CREATE INDEX IF NOT EXISTS attempts_track ON exam_attempts(track)")
    conn.commit()
    _widen_srs_directions(conn)
