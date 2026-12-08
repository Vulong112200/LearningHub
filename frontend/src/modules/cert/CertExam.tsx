import { useEffect, useState } from 'react'
import { api, type CertAttemptStart, type CertOverview } from '../../api'
import { AttemptPage } from '../../pages/Exam'
import { Button, ErrorBox, Loading, Panel, Tag, useCertTrack } from '../../ui'

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 disabled:opacity-50'
const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)
const openAttempt = (id: string) => { location.hash = `#/cert/exam?id=${id}` }

export default function CertExam() {
  const [track] = useCertTrack()
  const [attemptId, setAttemptId] = useState<string | null>(() => hashParam('id'))
  useEffect(() => {
    const on = () => setAttemptId(hashParam('id'))
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  if (attemptId) return <AttemptPage key={attemptId} id={attemptId} backHref="#/cert/exam" backLabel={`← Trang thi ${track.replace(/^AWS_/, '')}`} />
  return <CertExamHome />
}

function CertExamHome() {
  const [track] = useCertTrack()
  const [ov, setOv] = useState<CertOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState<CertAttemptStart>(() => ({
    mode: 'practice',
    task_id: hashParam('task') ?? undefined,
    skill_id: hashParam('skill') ?? undefined,
    unseen_first: true,
    limit: 20,
    timing: 'none',
  }))

  useEffect(() => {
    setOv(null); setErr(null)
    api.certOverview(track).then(setOv).catch(setErr)
  }, [track])

  const start = async (body: CertAttemptStart) => {
    setBusy(true); setErr(null)
    try { openAttempt((await api.startCertAttempt(track, body)).attempt_id) } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  if (!ov) return err ? <ErrorBox error={err} /> : <Loading />
  const examCode = ov.guide?.exam_code ?? ov.track.short_code ?? track
  const block = ov.track.single_block
  const mockQ = block?.questions ?? 65
  const mockMin = block?.minutes ?? 130
  const weightSummary = ov.domains.map(d => `D${d.number} ${d.weight}%`).join(' · ')
  const tasks = ov.domains.flatMap(d => (!f.section || d.key === f.section) ? d.tasks : [])
  const avail = f.skill_id
    ? ov.totals.questions
    : f.task_id
      ? (tasks.find(t => t.id === f.task_id)?.questions ?? 0)
      : f.section
        ? (ov.domains.find(d => d.key === f.section)?.questions ?? 0)
        : ov.totals.questions

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Thi thử & Luyện tập · {examCode}</h1>
        <p className="text-sm text-slate-500">
          1 khối giờ duy nhất ({mockMin} phút / {mockQ} câu, chia tỉ lệ khi làm ít câu hơn). Hỗ trợ câu chọn 1 (Multiple choice), chọn nhiều (Multiple response) và gạch bỏ đáp án loại trừ (chuột phải).
        </p>
      </div>
      {err != null && <ErrorBox error={err} />}

      {/* Fixed non-overlapping Mock Sets */}
      {(ov.mock_sets?.length ?? 0) > 0 && (
        <Panel title={`Bộ đề Mock cố định không trùng câu (${ov.mock_sets!.length} đề · ${mockQ} câu/đề · ${weightSummary})`}>
          <p className="mb-3 text-xs text-slate-500">
            Mỗi bộ đề chia chuẩn theo trọng số Domain và hoàn toàn không lặp câu với các bộ đề khác — phù hợp để làm như các đề thi thật.
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {ov.mock_sets!.map(ms => (
              <div key={ms.set_no} className="flex flex-col justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">Mock #{ms.set_no}</span>
                    <Tag tone="indigo">{ms.questions} câu</Tag>
                  </div>
                  {ms.latest ? (
                    <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                      Gần nhất: <b>{ms.latest.correct}/{ms.latest.total}</b>
                      {ms.latest.scaled != null && (
                        <Tag tone={ms.latest.scaled >= 720 ? 'emerald' : 'amber'}>≈{ms.latest.scaled}/1000</Tag>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1.5 text-xs text-slate-400">Chưa làm</div>
                  )}
                </div>
                <div className="mt-3 flex gap-1.5">
                  <Button size="sm" kind="primary" disabled={busy}
                    onClick={() => start({ mode: 'exam', mock_set: ms.set_no, limit: ms.questions, timing: 'current' })}>
                    Thi ({mockMin}p)
                  </Button>
                  <Button size="sm" disabled={busy}
                    onClick={() => start({ mode: 'practice', mock_set: ms.set_no, limit: ms.questions, timing: 'none' })}>
                    Luyện
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title={`Thi thử ngẫu nhiên theo trọng số (${weightSummary})`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p>
              Lấy tối đa <b>{mockQ} câu</b> theo tỉ lệ domain (ưu tiên câu chưa làm), trộn thứ tự như đề thật, đồng hồ {mockMin} phút.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ngân hàng hiện có <b>{ov.totals.questions}</b> câu ({ov.totals.verified_questions} đã qua 2 AI giải mù). Câu hỏi trong app gắn nhãn <code>AI_GENERATED</code>; điểm ước lượng 100–1000 (đỗ 720) chỉ để tham khảo.
            </p>
          </div>
          <Button kind="primary" disabled={busy || ov.totals.questions === 0}
            onClick={() => start({ mode: 'exam', weighted_mock: true, unseen_first: true, limit: mockQ, timing: 'current' })}>
            Bắt đầu Mock ngẫu nhiên ({Math.min(mockQ, ov.totals.questions)} câu)
          </Button>
        </div>
      </Panel>

      <Panel title="Luyện theo Domain / Task / Skill">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Domain</span>
            <select value={f.section ?? ''} onChange={e => setF({ ...f, section: e.target.value || undefined, task_id: undefined, skill_id: undefined })} className={INPUT}>
              <option value="">Tất cả Domain ({ov.totals.questions})</option>
              {ov.domains.map(d => <option key={d.key} value={d.key}>D{d.number}: {d.title.vi} ({d.questions})</option>)}
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Task</span>
            <select value={f.task_id ?? ''} onChange={e => setF({ ...f, task_id: e.target.value || undefined, skill_id: undefined })} className={INPUT}>
              <option value="">Tất cả Task</option>
              {tasks.map(t => <option key={t.id} value={t.id}>Task {t.id}: {t.title.vi} ({t.questions})</option>)}
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block text-xs text-slate-500">Skill cụ thể (tùy chọn, VD: 2.3.3)</span>
            <input value={f.skill_id ?? ''} onChange={e => setF({ ...f, skill_id: e.target.value.trim() || undefined })}
              placeholder="Để trống = mọi skill" className={INPUT} />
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
                <option value="current">Theo tỉ lệ {mockMin} phút / {mockQ} câu</option>
                <option value="custom">Tự đặt (phút)</option>
              </select>
              {f.mode === 'exam' && f.timing === 'custom' && (
                <input type="number" min={1} max={300} value={f.time_limit_min ?? 30}
                  onChange={e => setF({ ...f, time_limit_min: Math.max(1, Number(e.target.value) || 1) })} className={`${INPUT} w-20`} />
              )}
            </div>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={f.unseen_first ?? true}
              onChange={e => setF({ ...f, unseen_first: e.target.checked })} />
            Ưu tiên câu chưa từng làm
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
          <Button disabled={busy || (ov.weak_skills_count ?? 0) === 0}
            onClick={() => start({ mode: 'practice', weak_skills_only: true, unseen_first: true, limit: 25 })}>
            Luyện Skill yếu ({ov.weak_skills_count ?? 0})
          </Button>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Làm Official Practice Question Set trên AWS Skill Builder? Ghi điểm vào mục <b>Điểm thi bên ngoài</b> ở trang{' '}
          <a href="#/progress" className="text-indigo-600 hover:underline dark:text-indigo-300">Tiến độ</a>.
        </p>
      </Panel>

      <Panel title={`Lịch sử làm bài ${examCode}`}>
        {ov.attempts.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lượt làm bài {examCode} nào.</p>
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
