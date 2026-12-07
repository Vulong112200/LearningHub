import { useEffect, useState } from 'react'
import { api, type EnSubmission, type EnTask } from '../../api'
import { Button, ErrorBox, Loading, Panel, Tag } from '../../ui'

const CRITERIA: [string, string][] = [
  ['task_fulfillment', 'Task Fulfillment (Hoàn thành yêu cầu)'],
  ['organization', 'Organization (Bố cục & liên kết)'],
  ['vocabulary', 'Vocabulary (Từ vựng)'],
  ['grammar', 'Grammar (Ngữ pháp)'],
]
const PART_LABEL: Record<string, string> = {
  task1: 'Task 1 · Thư / Email (≥120 từ · ~20p · 1/3 điểm)',
  task2: 'Task 2 · Bài luận (≥250 từ · ~40p · 2/3 điểm)',
  work: 'Work English · Status report / Root cause',
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function EnWriting() {
  const [tasks, setTasks] = useState<EnTask[] | null>(null)
  const [subs, setSubs] = useState<EnSubmission[]>([])
  const [selId, setSelId] = useState<string>('')
  const [text, setText] = useState('')
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [scores, setScores] = useState<Record<string, number>>({})
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)

  const load = async () => {
    try {
      const [ts, ss] = await Promise.all([api.enTasks('writing'), api.enSubmissions('writing')])
      setTasks(ts); setSubs(ss)
      if (!selId && ts.length) setSelId(ts[0].id)
    } catch (e) { setErr(e) }
  }
  useEffect(() => { void load() }, [])

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [running])

  if (err) return <ErrorBox error={err} />
  if (!tasks) return <Loading />

  const task = tasks.find(t => t.id === selId) ?? tasks[0]
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const minWords = task?.min_words ?? 120
  const targetSec = (task?.target_minutes ?? 20) * 60
  const leftSec = Math.max(0, targetSec - elapsed)
  const hasRubric = Object.keys(scores).length > 0
  const avg = hasRubric
    ? Math.round((Object.values(scores).reduce((a, b) => a + b, 0) / Object.values(scores).length) * 2) / 2
    : null

  const submit = async () => {
    if (!text.trim()) return
    setBusy(true); setErr(null)
    try {
      await api.createEnSubmission({
        task_id: task?.id ?? null,
        skill: 'writing',
        content_text: text.trim(),
        duration_seconds: elapsed || null,
        rubric_scores: hasRubric ? scores : null,
        feedback_vi: notes.trim() || null,
        graded_by: hasRubric || notes.trim() ? 'self' : null,
      })
      setText(''); setElapsed(0); setRunning(false); setScores({}); setNotes('')
      await load()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Luyện Viết · VSTEP B1 & Công việc IT</h1>
        <p className="text-sm text-slate-500">
          Chọn đề bài, bật đồng hồ và viết trực tiếp. Có thể tự chấm theo 4 tiêu chí VSTEP hoặc để trống điểm rồi chạy skill <code>/cham-viet-vstep</code> để Claude chấm chi tiết.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Panel title={`Đề luyện viết (${tasks.length})`}>
          {tasks.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa nhập đề Writing. Chạy <code>python -m hub en-import</code>.</p>
          ) : (
            <ul className="max-h-[540px] space-y-1.5 overflow-y-auto text-sm">
              {tasks.map(t => (
                <li key={t.id}>
                  <button type="button" onClick={() => { setSelId(t.id); setElapsed(0); setRunning(false) }}
                    className={`w-full rounded-lg border p-2.5 text-left transition-colors ${t.id === task?.id
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'}`}>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Tag tone={t.work_context ? 'amber' : 'indigo'}>{t.part.toUpperCase()}</Tag>
                      {t.min_words && <Tag>≥{t.min_words} từ</Tag>}
                      {t.target_minutes && <Tag>{t.target_minutes}p</Tag>}
                    </div>
                    <div className="mt-1 font-medium">{t.title}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-4">
          {task && (
            <Panel title={PART_LABEL[task.part] ?? task.part}
              action={
                <div className="flex items-center gap-2 text-xs">
                  <span className={`rounded-md px-2.5 py-1 font-mono text-sm tabular-nums ${leftSec < 60 && running ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200' : 'bg-slate-100 dark:bg-slate-800'}`}>
                    ⏱ {fmt(leftSec)} (đã viết {fmt(elapsed)})
                  </span>
                  <Button onClick={() => setRunning(r => !r)}>{running ? 'Tạm dừng' : 'Bắt đầu giờ'}</Button>
                </div>
              }>
              <p className="whitespace-pre-line text-sm font-medium leading-relaxed">{task.prompt_en}</p>
              <p className="mt-1.5 text-xs text-slate-500">{task.prompt_vi}</p>
              {task.cues && task.cues.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="text-slate-500">Gợi ý triển khai:</span>
                  {task.cues.map(c => <Tag key={c}>{c}</Tag>)}
                </div>
              )}
              {task.outline_tips && task.outline_tips.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
                  {task.outline_tips.map(tip => <li key={tip}>• {tip}</li>)}
                </ul>
              )}
            </Panel>
          )}

          <Panel title="Bài viết của bạn"
            action={
              <Tag tone={words >= minWords ? 'emerald' : 'amber'}>
                {words} / {minWords} từ {words >= minWords ? '✓ Đạt độ dài tối thiểu' : ''}
              </Tag>
            }>
            <textarea rows={12} value={text} onChange={e => { setText(e.target.value); if (!running && e.target.value.length === 1) setRunning(true) }}
              placeholder="Gõ bài viết tiếng Anh tại đây…"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-relaxed dark:border-slate-700 dark:bg-slate-800" />

            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
                Tự chấm theo Rubric VSTEP 0–10 (tuỳ chọn — bỏ trống nếu muốn chấm sau bằng /cham-viet-vstep)
                {avg != null ? ` · Trung bình: ${avg}/10` : ''}
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {CRITERIA.map(([k, label]) => (
                  <label key={k} className="block text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{label}</span>
                    <input type="number" min={0} max={10} step={0.5} value={scores[k] ?? ''}
                      onChange={e => {
                        const v = e.target.value
                        setScores(prev => {
                          const next = { ...prev }
                          if (v === '') delete next[k]
                          else next[k] = Math.max(0, Math.min(10, Number(v)))
                          return next
                        })
                      }}
                      placeholder="0–10 (bước 0.5)"
                      className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                ))}
              </div>
              <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Tự nhận xét điểm cần cải thiện…"
                className="mt-2 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-800" />
            </details>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">Mục tiêu B1: đạt ≥ 4.0–5.5/10, đủ ý đề yêu cầu, chia đoạn rõ ràng.</span>
              <Button kind="primary" disabled={busy || !text.trim()} onClick={submit}>Lưu bài nộp</Button>
            </div>
          </Panel>
        </div>
      </div>

      <Panel title={`Lịch sử bài viết (${subs.length})`}>
        {subs.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có bài viết nào được nộp.</p>
        ) : (
          <div className="space-y-3">
            {subs.map(s => (
              <details key={s.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    #{s.id} · {s.task_title ?? s.task_id ?? 'Bài tự do'}{' '}
                    <span className="text-xs font-normal text-slate-500">({s.created_at.slice(0, 16).replace('T', ' ')})</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Tag>{s.word_count ?? 0} từ</Tag>
                    {s.duration_seconds != null && <Tag>{fmt(s.duration_seconds)}</Tag>}
                    {s.overall_score != null
                      ? <Tag tone={s.overall_score >= 4 ? 'emerald' : 'rose'}>{s.overall_score}/10 ({s.graded_by ?? 'self'})</Tag>
                      : <Tag tone="amber">Chờ chấm (/cham-viet-vstep)</Tag>}
                  </span>
                </summary>
                <pre className="mt-3 whitespace-pre-wrap rounded bg-slate-50 p-3 font-sans text-sm dark:bg-slate-800/60">{s.content_text}</pre>
                {s.rubric_scores && (
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    {Object.entries(s.rubric_scores).map(([k, v]) => <Tag key={k} tone="indigo">{k}: {v}</Tag>)}
                  </div>
                )}
                {s.feedback_vi && (
                  <div className="mt-2 rounded border border-indigo-200 bg-indigo-50/50 p-2.5 text-xs whitespace-pre-wrap dark:border-indigo-900 dark:bg-indigo-950/30">
                    <b>Nhận xét ({s.graded_by ?? 'self'}):</b> {s.feedback_vi}
                  </div>
                )}
              </details>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
