import { useEffect, useState } from 'react'
import { api, type EnErrorRow, type EnOverview } from '../../api'
import { Button, ErrorBox, Loading, Panel, Tag } from '../../ui'

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800'

export default function EnOverviewPage() {
  const [ov, setOv] = useState<EnOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [skill, setSkill] = useState<EnErrorRow['skill']>('writing')
  const [category, setCategory] = useState('grammar')
  const [pattern, setPattern] = useState('')
  const [correction, setCorrection] = useState('')
  const [noteVi, setNoteVi] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = () => api.enOverview().then(setOv).catch(setErr)
  useEffect(() => { reload() }, [])

  if (err) return <ErrorBox error={err} />
  if (!ov) return <Loading />

  const lq = ov.questions.listening ?? { total: 0, verified: 0 }
  const rq = ov.questions.reading ?? { total: 0, verified: 0 }
  const ws = ov.submissions.writing ?? { count: 0, latest_score: null }
  const ss = ov.submissions.speaking ?? { count: 0, latest_score: null }

  const addError = async () => {
    if (!pattern.trim()) return
    setBusy(true)
    try {
      await api.addEnError({
        skill, category: category.trim() || 'grammar', pattern: pattern.trim(),
        correction: correction.trim() || null, note_vi: noteVi.trim() || null,
      })
      setPattern(''); setCorrection(''); setNoteVi('')
      await reload()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">Tiếng Anh B2 · VSTEP & TOEIC 4 kỹ năng</h1>
            <Tag tone="teal">Mục tiêu B2 · VSTEP 6.0–8.0 · TOEIC L≥400 / R≥385 / S≥160 / W≥150</Tag>
            {ov.track.exam_date && <Tag tone="amber">Ngày thi: {ov.track.exam_date}</Tag>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Học 1 nền tảng B2 dùng chung cho cả VSTEP.3-5 (Bậc 4/6) và TOEIC 4 kỹ năng.
            {ov.guide?.note_vi ? ` ${ov.guide.note_vi}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="#/en/playbook" className="rounded-lg bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500">
            Cẩm nang & Khung B2 →
          </a>
          <a href="#/en/flashcards" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
            Ôn từ vựng B1–B2 ({ov.srs.due_now} đến hạn)
          </a>
          <a href="#/en/lr" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500">
            Luyện Nghe · Đọc →
          </a>
        </div>
      </div>

      {/* 4-skill cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <a href="#/en/lr" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">1. Listening (3 phần · 40 phút)</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{lq.verified}/{lq.total} câu</div>
          <div className="mt-1 text-xs text-slate-500">
            {ov.latest_lr.listening?.accuracy != null ? `Gần nhất: đúng ${ov.latest_lr.listening.accuracy}%` : 'Audio TTS giọng máy trình duyệt'}
          </div>
        </a>
        <a href="#/en/lr" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">2. Reading (4 bài · 60 phút)</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{rq.verified}/{rq.total} câu</div>
          <div className="mt-1 text-xs text-slate-500">
            {ov.latest_lr.reading?.accuracy != null ? `Gần nhất: đúng ${ov.latest_lr.reading.accuracy}%` : 'Đọc hiểu 4 đoạn văn B1–B2'}
          </div>
        </a>
        <a href="#/en/writing" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">3. Writing (2 bài · 60 phút)</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{ws.count} bài nộp</div>
          <div className="mt-1 text-xs text-slate-500">
            {ws.latest_score != null ? `Điểm gần nhất: ${ws.latest_score}/10` : 'Thư ≥120 từ · Luận ≥250 từ · Email IT'}
          </div>
        </a>
        <a href="#/en/speaking" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">4. Speaking (3 phần · 12 phút)</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{ss.count} lượt thu</div>
          <div className="mt-1 text-xs text-slate-500">
            {ss.latest_score != null ? `Điểm gần nhất: ${ss.latest_score}/10` : 'Ghi âm MediaRecorder + tự chấm rubric'}
          </div>
        </a>
      </div>

      {/* Format & criteria */}
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Chuẩn đầu ra B2: VSTEP.3-5 ↔ TOEIC 4 kỹ năng">
          <ul className="space-y-2 text-xs">
            <li><b>Listening</b>: VSTEP 35 câu (~40p, ≥6.0–7.0) · TOEIC 100 câu (45p, <b>≥400/495</b>).</li>
            <li><b>Reading</b>: VSTEP 40 câu / 4 bài (60p, ≥6.5–7.5) · TOEIC 100 câu (75p, <b>≥385/495</b>).</li>
            <li><b>Writing</b>: VSTEP Thư ≥120 từ + Luận ≥250 từ (60p, ≥6.0) · TOEIC Email 10p + Luận ~300 từ (<b>≥150/200</b>).</li>
            <li><b>Speaking</b>: VSTEP 3 phần (12p, ≥6.0) · TOEIC Mô tả tranh, Lịch trình, Quan điểm (<b>≥160/200</b>).</li>
            <li className="pt-1 text-slate-500">
              Ngân hàng L/R hiện có: <b>{ov.questions_by_tag?.vstep ?? 0} câu VSTEP</b> · <b>{ov.questions_by_tag?.toeic ?? 0} câu TOEIC B2</b>.
            </li>
          </ul>
          {ov.track.notes.map(n => <p key={n} className="mt-2 text-xs text-amber-700 dark:text-amber-300">• {n}</p>)}
        </Panel>

        <Panel title="Kho từ vựng B1–B2 (SRS) & Tiêu chí chấm Viết / Nói">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            <div>
              <div className="font-medium">
                Kho thẻ từ vựng: {ov.srs.total} thẻ{' '}
                <span className="text-xs font-normal text-slate-500">
                  (B1: {ov.cards_by_level?.B1 ?? 0} · B2: {ov.cards_by_level?.B2 ?? 0})
                </span>
              </div>
              <div className="text-xs text-slate-500">
                Đến hạn: <b>{ov.srs.due_now}</b> · Mới: {ov.srs.new} · Đang ôn: {ov.srs.learning + ov.srs.reviewing} · Thuộc: {ov.srs.mastered}
              </div>
            </div>
            <a href="#/en/flashcards" className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500">
              Ôn SRS →
            </a>
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200">Rubric Writing (4 tiêu chí)</div>
              <ul className="mt-1 space-y-1 text-slate-600 dark:text-slate-300">
                {(ov.guide?.writing_criteria ?? ['Task Fulfillment', 'Organization', 'Vocabulary', 'Grammar']).map(c => (
                  <li key={c}>• {c}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200">Rubric Speaking (5 tiêu chí)</div>
              <ul className="mt-1 space-y-1 text-slate-600 dark:text-slate-300">
                {(ov.guide?.speaking_criteria ?? ['Grammar', 'Vocabulary', 'Pronunciation', 'Fluency', 'Discourse Management']).map(c => (
                  <li key={c}>• {c}</li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      </div>

      {/* Error log */}
      <Panel title="Sổ lỗi tiếng Anh thường gặp (Error Log — từ bài Viết/Nói & skill /cham-viet-vstep)">
        <div className="mb-3 grid gap-2 sm:grid-cols-5">
          <select value={skill} onChange={e => setSkill(e.target.value as EnErrorRow['skill'])} className={INPUT}>
            <option value="writing">Writing</option>
            <option value="speaking">Speaking</option>
            <option value="listening">Listening</option>
            <option value="reading">Reading</option>
          </select>
          <input value={category} onChange={e => setCategory(e.target.value)} placeholder="Nhóm lỗi (grammar, collocation…)" className={INPUT} />
          <input value={pattern} onChange={e => setPattern(e.target.value)} placeholder="Câu / cụm sai (vd: inform to you)" className={INPUT} />
          <input value={correction} onChange={e => setCorrection(e.target.value)} placeholder="Cách sửa đúng (vd: inform you)" className={INPUT} />
          <div className="flex gap-2">
            <input value={noteVi} onChange={e => setNoteVi(e.target.value)} placeholder="Ghi chú ngắn" className={INPUT} />
            <Button kind="primary" disabled={busy || !pattern.trim()} onClick={addError}>Lưu</Button>
          </div>
        </div>
        {ov.errors.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lỗi nào được ghi nhận. Khi nộp bài Viết/Nói, bạn có thể tự ghi hoặc chạy skill <code>/cham-viet-vstep</code> để Claude chấm và tổng hợp lỗi lặp lại.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {ov.errors.map(e => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag tone="indigo">{e.skill}</Tag>
                    <Tag>{e.category}</Tag>
                    <span className="font-medium text-rose-600 line-through dark:text-rose-300">{e.pattern}</span>
                    {e.correction && <><span>→</span><span className="font-semibold text-emerald-700 dark:text-emerald-300">{e.correction}</span></>}
                  </div>
                  {e.note_vi && <p className="mt-0.5 text-xs text-slate-500">{e.note_vi}</p>}
                </div>
                <button type="button" onClick={() => api.deleteEnError(e.id).then(reload).catch(setErr)}
                  className="text-xs text-slate-400 hover:text-rose-600">Xoá</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
