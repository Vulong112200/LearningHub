import { useEffect, useState } from 'react'
import { api, type CertAttemptStart, type CertOverview } from '../../api'
import { AttemptPage } from '../../pages/Exam'
import { Button, ErrorBox, Loading, Panel, Tag } from '../../ui'

const TRACK = 'AWS_DVA_C03' as const
const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 disabled:opacity-50'
const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)
const openAttempt = (id: string) => { location.hash = `#/cert/exam?id=${id}` }

export default function CertExam() {
  const [attemptId, setAttemptId] = useState<string | null>(() => hashParam('id'))
  useEffect(() => {
    const on = () => setAttemptId(hashParam('id'))
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  if (attemptId) return <AttemptPage key={attemptId} id={attemptId} backHref="#/cert/exam" backLabel="← Trang thi AWS DVA-C03" />
  return <CertExamHome />
}

function CertExamHome() {
  const [ov, setOv] = useState<CertOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState<CertAttemptStart>(() => ({
    mode: 'practice',
    task_id: hashParam('task') ?? undefined,
    limit: 20,
    timing: 'none',
  }))

  useEffect(() => {
    api.certOverview(TRACK).then(setOv).catch(setErr)
  }, [])

  const start = async (body: CertAttemptStart) => {
    setBusy(true); setErr(null)
    try { openAttempt((await api.startCertAttempt(TRACK, body)).attempt_id) } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  if (!ov) return err ? <ErrorBox error={err} /> : <Loading />
  const tasks = ov.domains.flatMap(d => (!f.section || d.key === f.section) ? d.tasks : [])
  const avail = f.task_id
    ? (tasks.find(t => t.id === f.task_id)?.questions ?? 0)
    : f.section
      ? (ov.domains.find(d => d.key === f.section)?.questions ?? 0)
      : ov.totals.questions

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Thi thử & Luyện tập · AWS DVA-C03</h1>
        <p className="text-sm text-slate-500">
          1 khối giờ duy nhất (130 phút / 65 câu, chia tỉ lệ khi làm ít câu hơn). Hỗ trợ cả câu chọn 1 (Multiple choice) và chọn nhiều (Multiple response — phải chọn đủ).
        </p>
      </div>
      {err != null && <ErrorBox error={err} />}

      <Panel title="Thi thử chuẩn cấu trúc DVA-C03 (trọng số 30% / 26% / 22% / 22%)">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p>
              Lấy tối đa <b>65 câu</b> theo tỉ lệ domain (D1 30% · D2 26% · D3 22% · D4 22%), trộn thứ tự như đề thật, đồng hồ 130 phút (chia tỉ lệ nếu ngân hàng chưa đủ 65 câu).
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ngân hàng hiện có <b>{ov.totals.questions}</b> câu ({ov.totals.verified_questions} đã qua 2 AI giải mù). Câu hỏi trong app gắn nhãn <code>AI_GENERATED</code>; điểm ước lượng 100–1000 (đỗ 720) chỉ để tham khảo.
            </p>
          </div>
          <Button kind="primary" disabled={busy || ov.totals.questions === 0}
            onClick={() => start({ mode: 'exam', weighted_mock: true, limit: 65, timing: 'current' })}>
            Bắt đầu Mock Exam ({Math.min(65, ov.totals.questions)} câu)
          </Button>
        </div>
      </Panel>

      <Panel title="Luyện theo Domain / Task">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Domain</span>
            <select value={f.section ?? ''} onChange={e => setF({ ...f, section: e.target.value || undefined, task_id: undefined })} className={INPUT}>
              <option value="">Tất cả 4 Domain ({ov.totals.questions})</option>
              {ov.domains.map(d => <option key={d.key} value={d.key}>D{d.number}: {d.title.vi} ({d.questions})</option>)}
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Task</span>
            <select value={f.task_id ?? ''} onChange={e => setF({ ...f, task_id: e.target.value || undefined })} className={INPUT}>
              <option value="">Tất cả Task</option>
              {tasks.map(t => <option key={t.id} value={t.id}>Task {t.id}: {t.title.vi} ({t.questions})</option>)}
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Số câu (hiện có {avail})</span>
            <input type="number" min={1} max={200} value={f.limit ?? 20}
              onChange={e => setF({ ...f, limit: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} className={INPUT} />
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Chế độ</span>
            <select value={f.mode} onChange={e => setF({ ...f, mode: e.target.value as 'exam' | 'practice' })} className={INPUT}>
              <option value="practice">Luyện tập (chấm + giải thích ngay)</option>
              <option value="exam">Thi (ẩn đáp án đến khi nộp)</option>
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Thời gian</span>
            <div className="flex gap-2">
              <select disabled={f.mode === 'practice'} value={f.mode === 'practice' ? 'none' : f.timing}
                onChange={e => setF({ ...f, timing: e.target.value as CertAttemptStart['timing'] })} className={INPUT}>
                <option value="none">Không giới hạn</option>
                <option value="current">Theo tỉ lệ 130 phút / 65 câu</option>
                <option value="custom">Tự đặt (phút)</option>
              </select>
              {f.mode === 'exam' && f.timing === 'custom' && (
                <input type="number" min={1} max={300} value={f.time_limit_min ?? 30}
                  onChange={e => setF({ ...f, time_limit_min: Math.max(1, Number(e.target.value) || 1) })} className={`${INPUT} w-20`} />
              )}
            </div>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button kind="primary" disabled={busy || avail === 0}
            onClick={() => start({ ...f, timing: f.mode === 'practice' ? 'none' : f.timing })}>
            Bắt đầu
          </Button>
          <Button disabled={busy || ov.exam.mistakes_pending === 0}
            onClick={() => start({ mode: 'practice', mistakes_only: true, limit: 200 })}>
            Ôn câu sai ({ov.exam.mistakes_pending})
          </Button>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Làm Official Practice Question Set trên AWS Skill Builder? Ghi điểm vào mục <b>Điểm thi bên ngoài</b> ở trang{' '}
          <a href="#/progress" className="text-indigo-600 hover:underline dark:text-indigo-300">Tiến độ</a>.
        </p>
      </Panel>

      <Panel title="Lịch sử làm bài AWS DVA-C03">
        {ov.attempts.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lượt làm bài AWS DVA-C03 nào.</p>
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
                    <td className="pr-3"><a href={`#/cert/exam?id=${h.attempt_id}`} className="text-indigo-600 hover:underline dark:text-indigo-300">{h.title}</a></td>
                    <td className="pr-3">{h.mode === 'exam' ? 'Thi' : 'Luyện'}</td>
                    <td className="pr-3 text-right tabular-nums">{h.summary ? `${h.summary.correct}/${h.summary.total}` : <Tag tone="amber">đang làm</Tag>}</td>
                    <td className="text-right tabular-nums">{h.readiness?.total != null ? `≈${h.readiness.total}/1000` : '—'}</td>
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
