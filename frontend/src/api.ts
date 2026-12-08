// Thin typed client for the FastAPI backend (/api). All business logic lives server-side.

export type Status = 'raw' | 'extracted' | 'normalized' | 'needs_review' | 'verified' | 'rejected'

export interface Issue {
  issue_id: number
  code: string
  severity: 'error' | 'warning' | 'info'
  message: string
  suggestion: string | null
  origin: 'rule' | 'ai_review' | 'user'
  resolved: number
}

export interface RawRecord {
  raw_id: number
  source_id: string
  locator: string
  content: string
  extraction_method: string
  extracted_at: string
}

export interface Source {
  source_id: string
  source_type: string
  name: string
  location: string | null
  url: string | null
  reliability: string
  purpose: string | null
  size_bytes: number | null
  page_count: number | null
  duration_seconds: number | null
  processing_status: string
  access_status: string | null
  checked_at: string | null
  imported_at: string | null
  record_count: number
  notes: string | null
  error: string | null
}

export interface Vocab {
  id: string
  word: string
  reading: string
  romaji: string | null
  han_viet: string | null
  meaning_vi: string
  part_of_speech: string | null
  verb_group: number | null
  lesson_number: number | null
  deck: string
  topic: string[]
  example_jp: string | null
  example_romaji: string | null
  example_vi: string | null
  source_ids: string[]
  raw_ids: number[]
  verification_status: Status
  verified_by: 'ai' | 'user' | 'pending_user' | null
  dictionary_form: string | null
  review_notes: string | null
  archived: number
  issue_count?: number
}

export interface VocabDetail extends Vocab {
  raw: RawRecord[]
  issues: Issue[]
  sources: Source[]
  history: { action: string; note: string | null; acted_at: string; before_json: string | null; after_json: string | null }[]
}

export type SrsEntity = 'vocabulary' | 'grammar' | 'kanji' | 'number'

export interface Card {
  card_id: number
  entity_type: SrsEntity
  entity_id: string
  direction: 'jp_vi' | 'vi_jp'
  status: string
  interval_days: number
  due_at?: string | null
  reps: number
  review_count: number
  meaning_vi: string
  verification_status: Status
  lesson_number?: number | null
  han_viet?: string | null
  // vocabulary
  word?: string
  reading?: string
  romaji?: string | null
  example_jp?: string | null
  example_romaji?: string | null
  example_vi?: string | null
  deck?: string
  // number (ADR-029)
  jp?: string
  note_vi?: string | null
  category_vi?: string
  alt_readings?: string[] | null
  // grammar
  pattern?: string
  grammar_name_vi?: string | null
  formation?: string
  examples?: { jp: string; romaji?: string; vi: string }[]
  // kanji
  kanji?: string
  onyomi?: string[]
  kunyomi?: string[]
  example_words?: { word: string; reading: string; meaning_vi: string }[]
}

export interface Question {
  question_id: string
  section: string
  section_id: string
  mondai_no: number
  mondai_type: string
  number: number
  question_text: string | null
  instruction: string | null
  options: { option_id: string; text: string | null; text_vi?: string | null; image_asset_id?: string }[]
  correct_answer: string[]
  extra_json: Record<string, unknown>
  explanation_vi: string | null
  explanation_origin: string | null
  audio_asset_id: string | null
  transcript: string | null
  source_page: number | null
  verification_status: Status
  review_notes: string | null
  issue_count?: number
}

export interface QuestionDetail extends Question {
  issues: Issue[]
  raw: RawRecord[]
  passage: { passage_id: string; text: string; image_asset_id: string | null } | null
  page_asset_id: string | null
}

export interface Dashboard {
  level: string
  vocabulary_by_status: Record<string, number>
  cards_by_status: Record<string, number>
  cards_by_status_vi_jp: Record<string, number>
  due_now: Record<string, number>
  reviews_today: number
  correct_today: number
  streak_days: number
  questions_by_status: Record<string, number>
  sources_by_access: Record<string, number>
  open_issues: Record<string, number>
  weak_lessons: { lesson_number: number | null; deck: string; wrong: number; right: number }[]
  grammar_by_status: Record<string, number>
  kanji_by_status: Record<string, number>
  cards_by_entity: Record<SrsEntity, Record<string, number>>
  due_by_entity: Partial<Record<SrsEntity, number>>
  weak_grammar_points: { grammar_id: string; pattern: string | null; total: number; correct: number; accuracy: number | null }[]
  exam: {
    attempts_submitted: number
    mistakes_pending: number
    bank_questions: number
    last: { attempt_id: string; title: string; mode: string; submitted_at: string; accuracy: number | null; correct: number; total: number } | null
  }
  daily_goal: number
  done_today: number
  study_seconds_today: number
  recommendations: Recommendation[]
}

export interface Recommendation { kind: string; title: string; reason: string; href?: string; start?: AttemptStart }

export interface Analytics {
  daily: { date: string; reviews: number; reviews_correct: number; answers: number; answers_correct: number; seconds: number }[]
  study_seconds_total: number
  study_seconds_period: number
  srs_retention: Partial<Record<SrsEntity, { reviews: number; remembered: number; retention: number }>>
  attempts: { attempt_id: string; title: string; mode: string; submitted_at: string; accuracy: number | null; total: number; by_section: Record<string, number | null> }[]
  by_section: Record<string, Bucket>
  by_mondai: (Bucket & { section: Section; mondai_no: number | null; mondai_type: string | null })[]
  weak_grammar_points: Dashboard['weak_grammar_points']
  repeated_mistakes: { question_id: string; wrong: number; section: Section; mondai_type: string | null; question_text: string | null; grammar_id: string | null; grammar_pattern: string | null }[]
}

// ---------- mock exam ----------
export type Section = 'vocabulary' | 'grammar_reading' | 'listening' | 'reading'

export interface ExamQuestion {
  question_id: string
  exam_id: string
  section: Section
  section_id: string
  mondai_no: number | null
  mondai_type: string | null
  number: number | null
  question_text: string | null
  instruction: string | null
  passage_id: string | null
  options: { option_id: string; text: string | null; text_vi?: string | null; image_asset_id?: string }[]
  answer_type: string
  audio_asset_id: string | null
  image_asset_id: string | null
  explanation_origin: string | null
  verification_status: Status
  lesson_number: number | null
  extra: {
    target?: string; star_position?: number; options_are_glyph_images?: boolean; options_are_pictures?: boolean
    options_audio_only?: boolean; has_illustration?: boolean
    option_explanations?: Record<string, string>; option_explanations_en?: Record<string, string>
    explanation_en?: string; question_vi?: string; skill_ids?: string[]; difficulty?: number
    expected_sequence?: unknown; expected_sequence_note?: string
    grammar_id?: string; grammar_pattern?: string
    audio_start?: number; audio_end?: number; passage_translation_vi?: string
    transcript_gloss?: { kana: string; romaji: string; vi: string }[]
    select_count?: number          // multiple_choice: how many options to pick ("Choose TWO")
    task_id?: string               // certification exam-guide task statement, e.g. "1.2"
    part?: number                  // VSTEP Listening (1..3) / Reading (1..4)
    has_tts?: boolean              // VSTEP Listening TTS script available via /api/en/tts/{qid}
    references?: { title: string; url: string }[]   // official docs, revealed with the answer
  }
  source?: QuestionSource | null   // provenance of the exam/bank the question belongs to (ADR-037)
  // only after submission (exam) or after answering (practice)
  correct_answer?: string[]
  explanation_vi?: string | null
  transcript?: string | null
}

export interface Bucket { total: number; correct: number; incorrect: number; unanswered: number; accuracy: number | null }

export interface QuestionSource { source_type: string; is_official: boolean; exam_type: string }

interface ReadinessBase { label: string; total: number | null; likely_pass: boolean | null; notes: string[]; disclaimer: string }
/** Estimate shape depends on the track's exam profile (backend learning/profiles.py, ADR-037). */
export type Readiness =
  | (ReadinessBase & { kind?: 'jlpt'; language_knowledge_reading: number | null; listening: number | null
      thresholds: { total: number; language_knowledge_reading: number; listening: number } })
  | (ReadinessBase & { kind: 'scaled'; scale: [number, number]; thresholds: { total: number } })
  | (ReadinessBase & { kind: 'band10'; skills: Record<string, number>; band: string | null; thresholds: { target: string } })

export type CertTrackId = 'AWS_DVA_C03' | 'AWS_SAA_C03'
export type TrackId = 'JLPT_N5' | 'JLPT_N4' | 'VSTEP_B1' | CertTrackId
export interface Track {
  track: TrackId; subject: 'ja' | 'en' | 'cert'; title_vi: string; level: string; provider?: string | null; short_code?: string | null; position: number; active: number
  exam_date: string | null; weekly_target_hours: number | null
  sections: { key: string; name: string; minutes?: number; weight?: number }[]
  single_block: { key: string; name: string; minutes: number; questions: number } | null
  lessons: [number, number] | null; readiness_kind: 'jlpt' | 'scaled' | 'band10'; sources: string[]; notes: string[]
}

// ---------- progress module (ADR-038) ----------
export type StudyKind = 'app' | 'video' | 'lab' | 'docs' | 'reading' | 'other'
export interface ProgressWeek {
  week: string; auto_minutes: number; manual_minutes: number; total_minutes: number
  target_minutes: number | null; adherence: number | null
}
export interface ProgressLab {
  id: number; track: TrackId; title: string; task_ref: string | null; url: string | null; note: string | null; done_at: string
}
export interface ProgressScore {
  id: number; track: TrackId; date: string; kind: 'official_practice' | 'external_mock' | 'real_exam'
  score: number; max_score: number; passed: number | null; note: string | null; created_at: string
}
export interface ChecklistItem { key: string; label: string; value: boolean | null; detail: string }
export interface ProgressTrack {
  track: TrackId; subject: 'ja' | 'en' | 'cert'; title_vi: string; position: number; active: number
  exam_date: string | null; weekly_target_hours: number | null
  level: string; provider: string | null; readiness_kind: 'jlpt' | 'scaled' | 'band10'
  days_left: number | null
  weeks: ProgressWeek[]
  mock_trend: { attempt_id: string; title: string; mode: string; submitted_at: string; accuracy: number | null; total: number; readiness: Readiness | null }[]
  practice_count: number
  external_scores: ProgressScore[]
  labs: ProgressLab[]
  self_explain: boolean | null
  checklist: ChecklistItem[]
}
export interface WeeklyReview {
  week: string; highlights: string | null; done: string | null; unfinished: string | null
  obstacles: string | null; priorities: string[]; workload: 'light' | 'normal' | 'high' | null
  note: string | null; updated_at: string
}
export interface ProgressOverview {
  today: string; this_week: string; weeks: string[]
  tracks: ProgressTrack[]; review: WeeklyReview | null
}
export interface StudySessionRow {
  id: number; track: TrackId; date: string; minutes: number; kind: StudyKind; note: string | null; created_at: string
}

// ---------- personal development roadmap ----------
export type RoadmapPillar = 'technical' | 'language' | 'management' | 'business' | 'life'
export type MilestoneStatus = 'planned' | 'in_progress' | 'done' | 'blocked'
export interface RoadmapPhase {
  id: string; year: string; period: string; date_range: string; title: string
  workload_note: string; workload_level: 'light' | 'normal' | 'mixed' | 'high'; budget_note: string
}
export interface RoadmapMilestone {
  id: string; phase_id: string; title: string; pillar: RoadmapPillar; status: MilestoneStatus
  target_date?: string | null; deliverable?: string | null; hub_href?: string | null
  track?: TrackId | null; note?: string | null
}
export interface RoadmapDecision {
  id: string; category: string; title: string; status: 'open' | 'decided'; decision: string
}
export interface RoadmapFund {
  id: string; name: string; horizon: string; current_vnd: number | null; target_vnd: number | null; note: string
}
export interface GanttBar {
  start: number; end: number; label: string; intensity: 'light' | 'focus' | 'sprint' | 'exam'; note?: string
}
export interface GanttTrack {
  id: string; label: string; pillar: RoadmapPillar; hub_href?: string | null; bars: GanttBar[]
}
export interface MonthAllocation {
  label: string; hours: number; pillar: RoadmapPillar
}
export interface MonthlyPlan {
  month: number; workload: 'light' | 'normal' | 'high'; hours_per_week: number; exam?: string | null
  workload_reason: string; primary_focus: string; maintenance: string; deliverable: string
  allocations: MonthAllocation[]
}
export interface PersonalRoadmap {
  version: number
  updated_at?: string | null
  profile: {
    age: number; current_role?: string; experience_years: number; environment: string; weekly_hours_target: string
    ot_high_months: number[]; ot_light_months: number[]
    ot_explanation?: { high: string; light: string }
  }
  vision: {
    headline: string; summary: string
    pillars: { id: string; title: string; subtitle: string; desc: string }[]
    stages: { id: string; period: string; role: string; focus: string; active: boolean; completed?: boolean }[]
  }
  gantt_tracks?: Record<string, GanttTrack[]>
  monthly_plans?: Record<string, MonthlyPlan[]>
  phases: RoadmapPhase[]
  milestones: RoadmapMilestone[]
  decisions: RoadmapDecision[]
  funds: RoadmapFund[]
}

// ---------- certification module (ADR-038) ----------
export interface BiText { en: string; vi: string }
export interface CertRef { title: string; url: string }
export interface CertSkill { id: string; en: string; vi: string }
export interface CertSkillStat { attempts: number; correct: number; accuracy: number | null; status: 'weak' | 'solid' }
export interface CertMockSet {
  set_no: number; questions: number
  latest: { attempt_id: string; submitted_at: string; correct: number | null; total: number | null; scaled: number | null } | null
}
export interface CertTrackSummary extends Omit<Track, 'lessons'> {
  has_content: boolean; lessons: number; lessons_completed: number
  cards: number; questions: number; verified_questions: number
}
export interface CertTask {
  id: string; title: BiText; skills: CertSkill[]
  lessons: number; lessons_completed?: number; cards: number; questions: number; verified_questions: number
}
export interface CertDomain {
  key: string; number: number; weight: number; title: BiText; source_url?: string | null
  lessons: number; lessons_completed?: number; cards: number; questions: number; verified_questions: number
  performance: Bucket | null; tasks: CertTask[]
}
export interface CertOverview {
  has_content?: boolean
  track: Track
  guide: {
    exam_code: string; source_url: string; retrieved_at: string; note_vi: string
    intro: BiText; validates: BiText[]; target_candidate: BiText; out_of_scope_tasks: BiText[]
    response_types: BiText[]; scoring: BiText[]
    in_scope_services?: { source_url: string; note: BiText; categories: { en: string; vi: string; services: string[] }[] }
  } | null
  domains: CertDomain[]
  totals: { lessons: number; lessons_completed?: number; cards: number; questions: number; verified_questions: number; skills: number }
  srs: { total: number; new: number; learning: number; reviewing: number; mastered: number; due_now: number }
  exam: Dashboard['exam']
  attempts: AttemptSummary[]
  labs: ProgressLab[]
  suggested_labs: { key: string; task_ref: string; title: string; summary_vi: string }[]
  skill_stats?: Record<string, CertSkillStat>
  weak_skills_count?: number
  mock_sets?: CertMockSet[]
}
export interface CertLessonSummary {
  id: string; track: TrackId; section: string; unit: string; position: number
  title_en: string; title_vi: string; skill_ids: string[]; points_count: number
  verification_status: Status; verified_by: string | null
  completed_at?: string | null; learner_note?: string | null
}
export interface CertLessonDetail extends CertLessonSummary {
  points: { en: string; vi: string; quote?: { text: string; url: string }; references: CertRef[]; volatile?: boolean }[]
  exam_tips: BiText[]
  glossary: { term: string; vi: string }[]
  issues: Issue[]
}
export interface CertCard {
  card_id: number; entity_id: string; status: string; interval_days: number; due_at?: string | null
  reps: number; review_count: number; section: string; unit: string
  front_en: string; front_vi: string; back_en: string; back_vi: string
  skill_id: string | null; references: CertRef[]; verification_status: Status
}
export interface CertAttemptStart {
  mode: 'exam' | 'practice'; weighted_mock?: boolean; mock_set?: number
  section?: string; task_id?: string; skill_id?: string; weak_skills_only?: boolean
  mistakes_only?: boolean; unseen_first?: boolean
  limit?: number; timing?: 'none' | 'current' | 'custom'; time_limit_min?: number
}

// ---------- english module (VSTEP B2 · TOEIC 4 skills, ADR-040) ----------
export interface EnCard extends CertCard {
  level?: 'B1' | 'B2' | null
  pos?: string | null; ipa?: string | null; example_en?: string | null; example_vi?: string | null; source?: string | null
}
export interface EnTask {
  id: string; track: TrackId; skill: 'writing' | 'speaking'; part: string; title: string
  prompt_en: string; prompt_vi: string; min_words?: number | null; target_minutes?: number | null
  prep_seconds?: number | null; speak_seconds?: number | null; weight?: string | null
  exam_tag?: 'vstep' | 'toeic' | 'both' | string; level?: string | null
  cues?: string[]; outline_tips?: string[]; template_en?: string; b2_checklist?: string[]
  work_context?: boolean; verification_status: Status
}
export interface EnSubmission {
  id: number; track: TrackId; task_id: string | null; task_title?: string | null; task_part?: string | null
  skill: 'writing' | 'speaking'; content_text: string | null; word_count: number | null
  duration_seconds: number | null; audio_path: string | null; has_audio: boolean
  rubric_scores: Record<string, number> | null; overall_score: number | null
  feedback_vi: string | null; graded_by: 'self' | 'claude' | null; created_at: string; updated_at: string
}
export interface EnErrorRow {
  id: number; submission_id?: number | null; skill: 'writing' | 'speaking' | 'listening' | 'reading'
  category: string; pattern: string; correction: string | null; note_vi: string | null; count: number; created_at: string
}
export interface EnGuide {
  track: string; title: string; retrieved_at?: string; sources: string[]; note_vi?: string
  bands?: { level: string; range: string; note_vi: string }[]
  skills?: { key: string; name_vi?: string; parts: number; questions?: number; minutes: number; detail_vi?: string }[]
  writing_criteria: string[]; speaking_criteria: string[]
}
export interface EnPlaybook {
  version: string; title: string; subtitle: string
  score_mapping: { skill: string; vstep_b2: string; toeic_b2: string; focus_vi: string }[]
  roadmap: { phase: string; daily_vi: string; goal_vi: string }[]
  writing_templates: { id: string; title: string; exam: string; target_words: string; when_vi: string; template: string; tips_vi: string[] }[]
  speaking_templates: { id: string; title: string; exam: string; duration: string; structure: string; sample: string; phrases: string[] }[]
  grammar_b2: { id: string; title: string; formula: string; example: string; trap_vi: string }[]
  lr_tactics: { listening: { title: string; detail_vi: string }[]; reading: { title: string; detail_vi: string }[] }
}
export interface EnOverview {
  track: Track; guide: EnGuide | null
  srs: { total: number; new: number; learning: number; reviewing: number; mastered: number; due_now: number }
  cards_by_level?: Record<string, number>
  questions: Record<string, { total: number; verified: number }>
  questions_by_tag?: Record<string, number>
  submissions: Record<string, { count: number; latest_score: number | null }>
  latest_lr: Record<string, Bucket>; attempts: AttemptSummary[]; errors: EnErrorRow[]; exam: Dashboard['exam']
}
export interface EnAttemptStart {
  mode: 'exam' | 'practice'; section?: 'listening' | 'reading'; part?: number
  exam_tag?: 'vstep' | 'toeic'
  mistakes_only?: boolean; limit?: number; timing?: 'none' | 'current' | 'custom'; time_limit_min?: number
}

export interface ExamResult extends Bucket {
  by_section: Record<string, Bucket>
  by_mondai: (Bucket & { section: string; mondai_no: number | null; mondai_type: string | null })[]
  listening_accuracy: number | null
  weak_vocabulary_lessons: (Bucket & { lesson_number: number })[]
  weak_grammar_points: (Bucket & { grammar_id: string; pattern: string | null })[]
  per_question: Record<string, 'correct' | 'incorrect' | 'unanswered'>
  readiness: Readiness
}

export interface Attempt {
  attempt_id: string
  track: TrackId
  exam_id: string | null
  title: string
  mode: 'exam' | 'practice'
  started_at: string
  submitted_at: string | null
  current_section: number
  remaining_sec: number | null
  sections: { section_id: string; section: Section; name: string; duration_sec: number | null; question_ids: string[]; status: 'done' | 'current' | 'upcoming' }[]
  questions: ExamQuestion[]
  passages: Record<string, { passage_id: string; text: string; image_asset_id: string | null }>
  answers: Record<string, { answer: string[] | null; flagged: boolean; is_correct: number | boolean | null }>
  result: ExamResult | null
}

export interface AttemptSummary {
  attempt_id: string; title: string; mode: 'exam' | 'practice'; started_at: string; submitted_at: string | null
  question_count: number; summary: Bucket | null; readiness: Readiness | null
}

export interface PlanTask { id: string; text: string; minutes: number | null; link: string | null; done: boolean }
export interface PlanDay { date: string; title: string; note: string | null; tasks: PlanTask[] }
export interface Plan { title: string; note: string | null; days: PlanDay[]; tips: { title: string; items: string[] }[] }

export interface GrammarLessonStat { lesson: number; total: number; todo: number; wrong: number }

export interface ExamOverview {
  exams: { exam_id: string; title: string; exam_type: string; source_type: string; is_official: number; duration_minutes: number | null; verification_status: Status; question_count: number }[]
  sets: { exam_id: string; title: string; question_count: number }[]
  bank: { section: Section; mondai_no: number; mondai_type: string; exam_type: string; n: number }[]
  mistakes: number
}

export interface WeakPoint {
  grammar_id: string; pattern: string | null; lesson_number: number | null; wrong: number; total: number
  streak: number; need: number; status: 'weak' | 'improving' | 'resolved'; fresh: number; available: number
}
export interface WeakPoints {
  points: WeakPoint[]; past_mistakes: number; total: number
  rule: { half_life_days: number; max_per_point: number; resolved_streak: number }
}

export interface AttemptStart {
  mode: 'exam' | 'practice'
  track?: TrackId          // default JLPT_N5; a stored exam uses its own track
  exam_id?: string
  section?: Section
  mondai_type?: string
  source?: 'all' | 'official' | 'past' | 'generated' | 'video'
  mistakes_only?: boolean
  from_attempt?: string   // redo the not-correct questions of this submitted attempt
  grammar_id?: string
  lesson_from?: number   // grammar questions of lessons from..to; 26 = N5 bổ sung
  lesson_to?: number
  lessons?: number[]     // any set of lessons (26 = N5 bổ sung); questions split evenly across them
  topic?: 'numbers'
  number_categories?: string[]
  weak_points?: boolean   // recency-aware weak-point drill (ADR-033)
  limit?: number
  timing?: 'none' | 'original' | 'current' | 'custom'
  time_limit_min?: number
}

export interface GrammarItem {
  id: string
  pattern: string
  lesson_number: number | null
  grammar_name_vi: string | null
  meaning_vi: string
  origin: string
  verification_status: Status
  verified_by: string | null
}

export interface GrammarDetail extends GrammarItem {
  formation: string
  explanation_vi: string | null
  usage: string[]
  restrictions: string[]
  formality: string | null
  similar_patterns: { pattern: string; difference_vi: string }[]
  common_mistakes: string[]
  examples: { jp: string; hiragana?: string; romaji?: string; vi: string }[]
  handbook_refs: string[]
  handbook_errors: { quote: string; problem_vi: string; correction_vi: string }[]
  level_note: string | null
  source_ids: string[]
  issues: Issue[]
}

export interface KanjiItem {
  id: string
  kanji: string
  han_viet: string
  meaning_vi: string
  onyomi: string[]
  kunyomi: string[]
  stroke_count: number
  example_words: { vocab_id: string | null; word: string; reading: string; meaning_vi: string }[]
  verification_status: Status
  verified_by: string | null
}

export interface KaiwaItem {
  id: string
  topic: string
  title_vi: string
  situation_vi: string | null
  line_count: number
  verification_status: Status
  verified_by: string | null
}

export interface KaiwaDetail extends KaiwaItem {
  origin: string
  lines: { speaker: string; jp: string; hiragana: string; vi: string }[]
  vocab: { ref: string; id: string; word: string; reading: string; meaning_vi: string }[]
  grammar: { id: string; pattern: string }[]
  issues: Issue[]
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api${path}`, {
    ...init,
    headers: init?.headers ?? (init?.body && !(init.body instanceof Blob) ? { 'Content-Type': 'application/json' } : undefined),
  })
  if (!r.ok) {
    let msg = `${r.status}`
    try {
      const j = await r.json()
      msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)
    } catch { /* non-JSON error */ }
    throw new Error(msg)
  }
  return r.json() as Promise<T>
}

const qs = (p: Record<string, string | number | undefined | null>) =>
  new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString()

export type Settings = { daily_goal: number; exam_date: string | null }

export const api = {
  dashboard: (track?: TrackId) => req<Dashboard>(`/stats/dashboard?${qs({ track })}`),
  analytics: (track?: TrackId) => req<Analytics>(`/stats/analytics?${qs({ track })}`),
  weakPoints: (track?: TrackId) => req<WeakPoints>(`/stats/weak-points?${qs({ track })}`),
  settings: () => req<Settings>('/settings'),
  saveSettings: (s: Partial<Settings>) => req<Settings>('/settings', { method: 'PUT', body: JSON.stringify(s) }),
  vocab: (p: Record<string, string | number | undefined>) => req<{ total: number; items: Vocab[] }>(`/vocabulary?${qs(p)}`),
  decks: (level?: string) => req<{ deck: string; lesson_number: number | null; n: number }[]>(`/vocabulary/decks?${qs({ level })}`),
  vocabItem: (id: string) => req<VocabDetail>(`/vocabulary/${id}`),
  archive: (id: string) => req<{ archived: boolean }>(`/vocabulary/${id}/archive`, { method: 'POST' }),
  due: (p: Record<string, string | number | undefined | null>) => req<Card[]>(`/srs/due?${qs(p)}`),
  cram: (p: Record<string, string | number | undefined | null>) => req<Card[]>(`/srs/cram?${qs(p)}`),
  recalled: (cardId: number) => req<{ ok: boolean }>(`/srs/cards/${cardId}/recalled`, { method: 'POST' }),
  answer: (cardId: number, rating: string, intensive = false) =>
    req<Card>(`/srs/cards/${cardId}/answer${intensive ? '?intensive=true' : ''}`, { method: 'POST', body: JSON.stringify({ rating }) }),
  queue: (entity: string, status?: string, offset = 0) =>
    req<{ total: number; items: (Vocab & Question)[] }>(`/review/queue?${qs({ entity, status, offset, limit: 50 })}`),
  question: (id: string) => req<QuestionDetail>(`/questions/${id}`),
  review: (entity: string, id: string, body: object) =>
    req<VocabDetail & QuestionDetail>(`/review/${entity}/${id}`, { method: 'POST', body: JSON.stringify(body) }),
  sources: (q?: string, sourceType?: string) => req<Source[]>(`/sources?${qs({ q, source_type: sourceType })}`),
  addSource: (body: object) => req<Source>('/sources', { method: 'POST', body: JSON.stringify(body) }),
  scan: () => req<{ files: unknown[] }>('/sources/scan', { method: 'POST' }),
  checkOnline: () => req<unknown[]>('/sources/check-online', { method: 'POST' }),
  reprocess: (id: string) => req<unknown>(`/sources/${id}/reprocess`, { method: 'POST' }),
  assetUrl: (id: string) => `/api/assets/${id}`,
  grammar: (q?: string, lesson?: number, level?: string) => req<GrammarItem[]>(`/grammar?${qs({ q, lesson, level })}`),
  grammarItem: (id: string) => req<GrammarDetail>(`/grammar/${id}`),
  plan: () => req<Plan | null>('/plan'),
  tickPlanTask: (id: string, done: boolean) => req<Plan>(`/plan/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ done }) }),
  grammarLessons: (track?: TrackId) => req<GrammarLessonStat[]>(`/stats/grammar-lessons?${qs({ track })}`),
  numbers: () => req<NumberCategory[]>('/numbers'),
  kanji: (level?: string) => req<KanjiItem[]>(`/kanji?${qs({ level })}`),
  kaiwa: (topic?: string) => req<KaiwaItem[]>(`/kaiwa?${qs({ topic })}`),
  kaiwaItem: (id: string) => req<KaiwaDetail>(`/kaiwa/${id}`),
  backupUrl: '/api/backup',
  restore: (file: File) => req<{ restored: boolean; pre_restore_backup: string | null; counts: Record<string, number> }>(
    '/restore', { method: 'POST', body: file }),
  tracks: () => req<Track[]>('/tracks'),
  saveTrack: (track: TrackId, body: Partial<Pick<Track, 'exam_date' | 'weekly_target_hours'>> & { active?: boolean }) =>
    req<Track>(`/tracks/${track}`, { method: 'PATCH', body: JSON.stringify(body) }),
  exams: (track?: TrackId) => req<ExamOverview>(`/exams?${qs({ track })}`),
  attempts: (track?: TrackId) => req<AttemptSummary[]>(`/attempts?${qs({ track })}`),
  attempt: (id: string) => req<Attempt>(`/attempts/${id}`),
  startAttempt: (body: AttemptStart) => req<Attempt>('/attempts', { method: 'POST', body: JSON.stringify(body) }),
  saveAnswer: (id: string, qid: string, answer: string[] | null, flagged: boolean) =>
    req<{ question_id: string; is_correct?: boolean; question?: ExamQuestion }>(`/attempts/${id}/answers/${qid}`,
      { method: 'PUT', body: JSON.stringify({ answer, flagged }) }),
  advance: (id: string) => req<Attempt>(`/attempts/${id}/advance`, { method: 'POST' }),
  submit: (id: string) => req<Attempt>(`/attempts/${id}/submit`, { method: 'POST' }),
  // progress module (ADR-038)
  progressOverview: (weeks = 8) => req<ProgressOverview>(`/progress/overview?${qs({ weeks })}`),
  progressSessions: (days = 56, track?: TrackId) => req<StudySessionRow[]>(`/progress/sessions?${qs({ days, track })}`),
  addProgressSession: (body: { track: TrackId; date: string; minutes: number; kind: StudyKind; note?: string | null }) =>
    req<{ id: number }>('/progress/sessions', { method: 'POST', body: JSON.stringify(body) }),
  deleteProgressSession: (id: number) => req<{ ok: boolean }>(`/progress/sessions/${id}`, { method: 'DELETE' }),
  addProgressLab: (body: { track: TrackId; title: string; task_ref?: string | null; url?: string | null; note?: string | null; done_at: string }) =>
    req<{ id: number }>('/progress/labs', { method: 'POST', body: JSON.stringify(body) }),
  deleteProgressLab: (id: number) => req<{ ok: boolean }>(`/progress/labs/${id}`, { method: 'DELETE' }),
  addProgressScore: (body: { track: TrackId; date: string; kind: ProgressScore['kind']; score: number; max_score: number; passed?: boolean | null; note?: string | null }) =>
    req<{ id: number }>('/progress/scores', { method: 'POST', body: JSON.stringify(body) }),
  deleteProgressScore: (id: number) => req<{ ok: boolean }>(`/progress/scores/${id}`, { method: 'DELETE' }),
  setSelfExplain: (track: TrackId, value: boolean | null) =>
    req<{ track: TrackId; value: boolean | null }>(`/progress/self-explain/${track}`, { method: 'PUT', body: JSON.stringify({ value }) }),
  progressReviews: () => req<WeeklyReview[]>('/progress/reviews'),
  saveProgressReview: (week: string, body: Omit<WeeklyReview, 'week' | 'updated_at'>) =>
    req<WeeklyReview>(`/progress/reviews/${week}`, { method: 'PUT', body: JSON.stringify(body) }),
  progressExportUrl: (format: 'json' | 'csv', entity?: string) => `/api/progress/export?${qs({ format, entity })}`,
  progressRoadmap: () => req<PersonalRoadmap>('/progress/roadmap'),
  saveProgressRoadmap: (body: PersonalRoadmap) =>
    req<PersonalRoadmap>('/progress/roadmap', { method: 'PUT', body: JSON.stringify(body) }),
  resetProgressRoadmap: () => req<PersonalRoadmap>('/progress/roadmap/reset', { method: 'POST' }),
  // certification module (ADR-038+)
  certTracks: () => req<CertTrackSummary[]>('/cert/tracks'),
  certOverview: (track: TrackId = 'AWS_DVA_C03') => req<CertOverview>(`/cert/${track}/overview`),
  certLessons: (track: TrackId, p?: { section?: string; unit?: string; q?: string }) =>
    req<CertLessonSummary[]>(`/cert/${track}/lessons?${qs(p ?? {})}`),
  certLesson: (track: TrackId, id: string) => req<CertLessonDetail>(`/cert/${track}/lessons/${id}`),
  setCertLessonProgress: (track: TrackId, id: string, body: { completed: boolean; note?: string | null }) =>
    req<{ lesson_id: string; completed: boolean; completed_at: string | null; note: string | null }>(
      `/cert/${track}/lessons/${id}/progress`, { method: 'PUT', body: JSON.stringify(body) }),
  certSkillStats: (track: TrackId) => req<Record<string, CertSkillStat>>(`/cert/${track}/skills/stats`),
  certCardsDue: (track: TrackId, p?: { section?: string; unit?: string; new_limit?: number; shuffle?: string; intensive?: string }) =>
    req<CertCard[]>(`/cert/${track}/cards/due?${qs(p ?? {})}`),
  certCardsCram: (track: TrackId, p?: { source?: string; n?: number; section?: string; unit?: string }) =>
    req<CertCard[]>(`/cert/${track}/cards/cram?${qs(p ?? {})}`),
  startCertAttempt: (track: TrackId, body: CertAttemptStart) =>
    req<Attempt>(`/cert/${track}/attempts`, { method: 'POST', body: JSON.stringify(body) }),
  // english module (VSTEP B2 · TOEIC 4 skills, ADR-040)
  enOverview: () => req<EnOverview>('/en/overview'),
  enPlaybook: () => req<EnPlaybook>('/en/playbook'),
  enCardsDue: (p?: { topic?: string; level?: string; new_limit?: number; shuffle?: string; intensive?: string }) =>
    req<EnCard[]>(`/en/cards/due?${qs(p ?? {})}`),
  enCardsCram: (p?: { source?: string; n?: number; topic?: string; level?: string }) =>
    req<EnCard[]>(`/en/cards/cram?${qs(p ?? {})}`),
  startEnAttempt: (body: EnAttemptStart) =>
    req<Attempt>('/en/attempts', { method: 'POST', body: JSON.stringify(body) }),
  enTts: (qid: string) => req<{ question_id: string; text: string; lang: string; label: string }>(`/en/tts/${qid}`),
  enTasks: (skill?: 'writing' | 'speaking') => req<EnTask[]>(`/en/tasks?${qs({ skill })}`),
  enSubmissions: (skill?: 'writing' | 'speaking', limit = 50) =>
    req<EnSubmission[]>(`/en/submissions?${qs({ skill, limit })}`),
  createEnSubmission: (body: {
    task_id?: string | null; skill: 'writing' | 'speaking'; content_text?: string | null
    duration_seconds?: number | null; rubric_scores?: Record<string, number> | null
    overall_score?: number | null; feedback_vi?: string | null; graded_by?: 'self' | 'claude' | null
  }) => req<EnSubmission>('/en/submissions', { method: 'POST', body: JSON.stringify(body) }),
  patchEnSubmission: (id: number, body: {
    content_text?: string | null; rubric_scores?: Record<string, number> | null
    overall_score?: number | null; feedback_vi?: string | null; graded_by?: 'self' | 'claude' | null
  }) => req<EnSubmission>(`/en/submissions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  uploadEnAudio: (id: number, blob: Blob) =>
    req<{ id: number; audio_path: string; size_bytes: number }>(`/en/submissions/${id}/audio`, { method: 'POST', body: blob }),
  enAudioUrl: (id: number) => `/api/en/submissions/${id}/audio`,
  enErrors: (skill?: string) => req<EnErrorRow[]>(`/en/errors?${qs({ skill })}`),
  addEnError: (body: { submission_id?: number | null; skill: EnErrorRow['skill']; category: string; pattern: string; correction?: string | null; note_vi?: string | null }) =>
    req<EnErrorRow>('/en/errors', { method: 'POST', body: JSON.stringify(body) }),
  deleteEnError: (id: number) => req<{ ok: boolean }>(`/en/errors/${id}`, { method: 'DELETE' }),
}

export interface NumberItem {
  id: string
  category: string
  jp: string
  reading: string
  romaji: string | null
  meaning_vi: string
  irregular: number
  alt_readings?: string[] | null
  note_vi?: string | null
  example_jp: string
  example_vi: string
  verification_status: Status
}

export interface NumberCategory { key: string; title_vi: string; rule_vi: string; items: NumberItem[] }
