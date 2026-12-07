import { useEffect, useState } from 'react'
import { api, type EnAttemptStart, type EnOverview } from '../../api'
import { AttemptPage } from '../../pages/Exam'
import { Button, ErrorBox, Loading, Panel, Tag } from '../../ui'

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 disabled:opacity-50'
const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)
const openAttempt = (id: string) => { location.hash = `#/en/lr?id=${id}` }

export default function EnListeningReading() {
  const [attemptId, setAttemptId] = useState<string | null>(() => hashParam('id'))
  useEffect(() => {
    const on = () => setAttemptId(hashParam('id'))
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  if (attemptId) return <AttemptPage key={attemptId} id={attemptId} backHref="#/en/lr" backLabel="← Trang Nghe · Đọc VSTEP" />
  return <EnLRHome />
}

function EnLRHome() {
  const [ov, setOv] = useState<EnOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState<EnAttemptStart>({ mode: 'practice', limit: 20, timing: 'none' })

  useEffect(() => { api.enOverview().then(setOv).catch(setErr) }, [])

  const start = async (body: EnAttemptStart) => {
    setBusy(true); setErr(null)
    try { openAttempt((await api.startEnAttempt(body)).attempt_id) } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  if (!ov) return err ? <ErrorBox error={err} /> : <Loading />
  const lTotal = ov.questions.listening?.verified ?? 0
  const rTotal = ov.questions.reading?.verified ?? 0
  const total = lTotal + rTotal
  const maxParts = f.section === 'listening' ? 3 : f.section === 'reading' ? 4 : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Listening & Reading · VSTEP B1</h1>
        <p className="text-sm text-slate-500">
          Câu hỏi do AI biên soạn theo cấu trúc VSTEP.3-5 (<code>AI_GENERATED</code>, đã qua 2 AI giải mù độc lập). Phần Listening phát bằng giọng máy trình duyệt (TTS), ẩn transcript cho đến khi trả lời hoặc nộp bài.
        </p>
      </div>
      {err != null && <ErrorBox error={err} />}

      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Thi thử Listening (35 câu · 40 phút)">
          <p className="mb-3 text-xs text-slate-500">
            Part 1 (8 thông báo ngắn) · Part 2 (12 hội thoại) · Part 3 (15 bài nói). Ngân hàng hiện có <b>{lTotal}</b> câu verified.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" disabled={busy || lTotal === 0}
              onClick={() => start({ mode: 'exam', section: 'listening', limit: 35, timing: 'current' })}>
              Thi Listening (40p)
            </Button>
            <Button disabled={busy || lTotal === 0}
              onClick={() => start({ mode: 'practice', section: 'listening', limit: 35 })}>
              Luyện tập
            </Button>
          </div>
        </Panel>

        <Panel title="Thi thử Reading (40 câu · 60 phút)">
          <p className="mb-3 text-xs text-slate-500">
            4 bài đọc hiểu (Part 1–4), mỗi bài 10 câu trắc nghiệm giữ nguyên nhóm đoạn văn. Ngân hàng hiện có <b>{rTotal}</b> câu verified.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" disabled={busy || rTotal === 0}
              onClick={() => start({ mode: 'exam', section: 'reading', limit: 40, timing: 'current' })}>
              Thi Reading (60p)
            </Button>
            <Button disabled={busy || rTotal === 0}
              onClick={() => start({ mode: 'practice', section: 'reading', limit: 40 })}>
              Luyện tập
            </Button>
          </div>
        </Panel>

        <Panel title="Đề gộp Nghe + Đọc (75 câu · 40/60 phút)">
          <p className="mb-3 text-xs text-slate-500">
            Làm trọn 2 phần chấm tự động để nhận ước lượng thang 0–10 và bậc CEFR (B1 từ 4.0).
          </p>
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" disabled={busy || total === 0}
              onClick={() => start({ mode: 'exam', limit: 75, timing: 'current' })}>
              Thi cả Nghe + Đọc
            </Button>
            <Button disabled={busy || ov.exam.mistakes_pending === 0}
              onClick={() => start({ mode: 'practice', mistakes_only: true, limit: 200 })}>
              Ôn câu sai ({ov.exam.mistakes_pending})
            </Button>
          </div>
        </Panel>
      </div>

      <Panel title="Tuỳ chỉnh luyện theo Kỹ năng / Part">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Kỹ năng</span>
            <select value={f.section ?? ''} onChange={e => setF({ ...f, section: (e.target.value || undefined) as EnAttemptStart['section'], part: undefined })} className={INPUT}>
              <option value="">Cả Listening + Reading ({total})</option>
              <option value="listening">Listening ({lTotal})</option>
              <option value="reading">Reading ({rTotal})</option>
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Part</span>
            <select disabled={!maxParts} value={f.part ?? ''} onChange={e => setF({ ...f, part: e.target.value ? Number(e.target.value) : undefined })} className={INPUT}>
              <option value="">Tất cả Part</option>
              {Array.from({ length: maxParts }, (_, i) => i + 1).map(p => (
                <option key={p} value={p}>Part {p}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Số câu tối đa</span>
            <input type="number" min={1} max={200} value={f.limit ?? 20}
              onChange={e => setF({ ...f, limit: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} className={INPUT} />
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Chế độ</span>
            <select value={f.mode} onChange={e => setF({ ...f, mode: e.target.value as 'exam' | 'practice' })} className={INPUT}>
              <option value="practice">Luyện tập (chấm + hiện script ngay)</option>
              <option value="exam">Thi tính giờ (40/60 phút)</option>
            </select>
          </label>
        </div>
        <div className="mt-4">
          <Button kind="primary" disabled={busy || total === 0}
            onClick={() => start({ ...f, timing: f.mode === 'exam' ? 'current' : 'none' })}>
            Bắt đầu
          </Button>
        </div>
      </Panel>

      <Panel title="Lịch sử làm bài Nghe · Đọc VSTEP">
        {ov.attempts.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lượt làm bài VSTEP nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr><th className="py-1 pr-3">Bắt đầu</th><th className="pr-3">Bài</th><th className="pr-3">Chế độ</th>
                  <th className="pr-3 text-right">Đúng</th><th className="text-right">Ước lượng</th></tr>
              </thead>
              <tbody>
                {ov.attempts.map(h => (
                  <tr key={h.attempt_id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums">{h.started_at.slice(0, 16).replace('T', ' ')}</td>
                    <td className="pr-3"><a href={`#/en/lr?id=${h.attempt_id}`} className="text-indigo-600 hover:underline dark:text-indigo-300">{h.title}</a></td>
                    <td className="pr-3">{h.mode === 'exam' ? 'Thi' : 'Luyện'}</td>
                    <td className="pr-3 text-right tabular-nums">{h.summary ? `${h.summary.correct}/${h.summary.total}` : <Tag tone="amber">đang làm</Tag>}</td>
                    <td className="text-right tabular-nums">
                      {h.readiness && h.readiness.kind === 'band10' && h.readiness.total != null
                        ? `≈${h.readiness.total}/10${h.readiness.band ? ` (${h.readiness.band})` : ''}`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
