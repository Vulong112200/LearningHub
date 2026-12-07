import { useEffect, useRef, useState } from 'react'
import { api, type EnSubmission, type EnTask } from '../../api'
import { Button, ErrorBox, Loading, Panel, Tag } from '../../ui'

const CRITERIA: [string, string][] = [
  ['grammar', 'Grammar (Ngữ pháp)'],
  ['vocabulary', 'Vocabulary (Từ vựng)'],
  ['pronunciation', 'Pronunciation (Phát âm)'],
  ['fluency', 'Fluency (Độ trôi chảy)'],
  ['discourse', 'Discourse Management (Mạch lạc & phát triển ý)'],
]
const PART_LABEL: Record<string, string> = {
  part1: 'Part 1 · Social Interaction (Tương tác xã hội · 3 phút)',
  part2: 'Part 2 · Solution Discussion (Thảo luận giải pháp · 1p chuẩn bị + 3p nói)',
  part3: 'Part 3 · Topic Development (Phát triển chủ đề · 1p chuẩn bị + 4p nói)',
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function EnSpeaking() {
  const [tasks, setTasks] = useState<EnTask[] | null>(null)
  const [subs, setSubs] = useState<EnSubmission[]>([])
  const [selId, setSelId] = useState('')
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [transcript, setTranscript] = useState('')
  const [scores, setScores] = useState<Record<string, number>>({})
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)

  const recRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<BlobPart[]>([])

  const load = async () => {
    try {
      const [ts, ss] = await Promise.all([api.enTasks('speaking'), api.enSubmissions('speaking')])
      setTasks(ts); setSubs(ss)
      if (!selId && ts.length) setSelId(ts[0].id)
    } catch (e) { setErr(e) }
  }
  useEffect(() => { void load() }, [])

  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [recording])

  useEffect(() => {
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }
  }, [previewUrl])

  const startRec = async () => {
    setErr(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop())
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
        setAudioBlob(blob)
        setPreviewUrl(prev => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob) })
      }
      recRef.current = rec
      setSeconds(0)
      rec.start()
      setRecording(true)
    } catch (e) {
      setErr(e instanceof Error ? e : new Error('Không truy cập được microphone'))
    }
  }

  const stopRec = () => {
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
    setRecording(false)
  }

  if (err) return <ErrorBox error={err} />
  if (!tasks) return <Loading />

  const task = tasks.find(t => t.id === selId) ?? tasks[0]
  const hasRubric = Object.keys(scores).length > 0
  const avg = hasRubric
    ? Math.round((Object.values(scores).reduce((a, b) => a + b, 0) / Object.values(scores).length) * 2) / 2
    : null

  const save = async () => {
    if (!audioBlob && !transcript.trim()) return
    setBusy(true); setErr(null)
    try {
      const sub = await api.createEnSubmission({
        task_id: task?.id ?? null,
        skill: 'speaking',
        content_text: transcript.trim() || null,
        duration_seconds: seconds || null,
        rubric_scores: hasRubric ? scores : null,
        feedback_vi: notes.trim() || null,
        graded_by: hasRubric || notes.trim() ? 'self' : null,
      })
      if (audioBlob) await api.uploadEnAudio(sub.id, audioBlob)
      setAudioBlob(null); setPreviewUrl(null); setTranscript(''); setSeconds(0); setScores({}); setNotes('')
      await load()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Luyện Nói · VSTEP B1 (Part 1 · 2 · 3)</h1>
        <p className="text-sm text-slate-500">
          Ghi âm trực tiếp trên trình duyệt (lưu cục bộ tại <code>data/user_audio/</code>, không đẩy lên Git), nghe lại và tự chấm theo 5 tiêu chí VSTEP. Nếu gõ kèm bản tự chép (transcript), skill <code>/cham-viet-vstep</code> có thể sửa diễn đạt giúp bạn.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Panel title={`Đề luyện nói (${tasks.length})`}>
          {tasks.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa nhập đề Speaking. Chạy <code>python -m hub en-import</code>.</p>
          ) : (
            <ul className="max-h-[520px] space-y-1.5 overflow-y-auto text-sm">
              {tasks.map(t => (
                <li key={t.id}>
                  <button type="button" onClick={() => setSelId(t.id)}
                    className={`w-full rounded-lg border p-2.5 text-left transition-colors ${t.id === task?.id
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'}`}>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Tag tone="indigo">{t.part.toUpperCase()}</Tag>
                      {t.prep_seconds ? <Tag>Chuẩn bị {t.prep_seconds}s</Tag> : null}
                      {t.speak_seconds ? <Tag>Nói {Math.round(t.speak_seconds / 60)}p</Tag> : null}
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
            <Panel title={PART_LABEL[task.part] ?? task.part}>
              <p className="whitespace-pre-line text-sm font-medium leading-relaxed">{task.prompt_en}</p>
              <p className="mt-1.5 text-xs text-slate-500">{task.prompt_vi}</p>
              {task.cues && task.cues.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="text-slate-500">Ý gợi ý:</span>
                  {task.cues.map(c => <Tag key={c}>{c}</Tag>)}
                </div>
              )}
            </Panel>
          )}

          <Panel title="Ghi âm & Tự đánh giá">
            <div className="flex flex-wrap items-center gap-3">
              {!recording ? (
                <Button kind="primary" onClick={startRec}>🎙 Bắt đầu ghi âm</Button>
              ) : (
                <Button kind="danger" onClick={stopRec}>⏹ Dừng ghi ({fmt(seconds)})</Button>
              )}
              {seconds > 0 && !recording && <Tag tone="emerald">Thời lượng: {fmt(seconds)}</Tag>}
            </div>

            {previewUrl && (
              <div className="mt-3">
                <audio controls src={previewUrl} className="w-full" />
              </div>
            )}

            <textarea rows={4} value={transcript} onChange={e => setTranscript(e.target.value)}
              placeholder="Ghi chú hoặc gõ lại nội dung bạn vừa nói (tuỳ chọn — giúp tự soát lỗi hoặc chấm bằng /cham-viet-vstep)…"
              className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800" />

            <div className="mt-3">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tự chấm Rubric Speaking 0–10 {avg != null ? `· Trung bình: ${avg}/10` : ''}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {CRITERIA.map(([k, label]) => (
                  <label key={k} className="block text-xs">
                    <span className="text-slate-500">{label}</span>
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
                      placeholder="0–10"
                      className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                ))}
              </div>
              <input value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Ghi chú phát âm / từ bị ngập ngừng…"
                className="mt-2 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
            </div>

            <div className="mt-3 flex justify-end">
              <Button kind="primary" disabled={busy || recording || (!audioBlob && !transcript.trim())} onClick={save}>
                Lưu lượt luyện nói
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      <Panel title={`Lịch sử luyện nói (${subs.length})`}>
        {subs.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có bản ghi âm / bài luyện nói nào.</p>
        ) : (
          <div className="space-y-3">
            {subs.map(s => (
              <div key={s.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    #{s.id} · {s.task_title ?? s.task_id ?? 'Luyện tự do'}{' '}
                    <span className="text-xs font-normal text-slate-500">({s.created_at.slice(0, 16).replace('T', ' ')})</span>
                  </span>
                  <span className="flex flex-wrap gap-1.5 text-xs">
                    {s.duration_seconds != null && <Tag>{fmt(s.duration_seconds)}</Tag>}
                    {s.overall_score != null ? <Tag tone={s.overall_score >= 4 ? 'emerald' : 'rose'}>{s.overall_score}/10</Tag> : <Tag>Chưa chấm</Tag>}
                  </span>
                </div>
                {s.has_audio && <audio controls preload="none" src={api.enAudioUrl(s.id)} className="mt-2 w-full" />}
                {s.content_text && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{s.content_text}</p>}
                {s.feedback_vi && <p className="mt-1.5 text-xs text-indigo-700 dark:text-indigo-300"><b>Nhận xét:</b> {s.feedback_vi}</p>}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
