import { useCallback, useEffect, useState } from 'react'
import { api, type CertOverview } from '../../api'
import { Button, ErrorBox, Loading, Panel, Tag, useCertTrack } from '../../ui'

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800'

export default function CertLabs() {
  const [track] = useCertTrack()
  const [ov, setOv] = useState<CertOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [title, setTitle] = useState('')
  const [taskRef, setTaskRef] = useState('')
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [doneAt, setDoneAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)

  const reload = useCallback(() => {
    api.certOverview(track).then(setOv).catch(setErr)
  }, [track])
  useEffect(() => { setOv(null); reload() }, [reload])

  if (err) return <ErrorBox error={err} />
  if (!ov) return <Loading />

  const examCode = ov.guide?.exam_code ?? ov.track.short_code ?? track

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      await api.addProgressLab({
        track, title: title.trim(), task_ref: taskRef.trim() || null,
        url: url.trim() || null, note: note.trim() || null, done_at: doneAt,
      })
      setTitle(''); setTaskRef(''); setUrl(''); setNote(''); reload()
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Lab thực hành & Minh chứng · {examCode}</h1>
        <p className="text-sm text-slate-500">
          Quy tắc chuyển pha: có lab / sản phẩm chạy thật trên AWS. Mọi minh chứng lưu chung với bảng Tiến độ (<a href="#/progress" className="text-indigo-600 hover:underline dark:text-indigo-300">#/progress</a>).
        </p>
      </div>

      {ov.suggested_labs.length > 0 && (
        <Panel title={`Gợi ý bộ Lab trọng tâm (${examCode})`}>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {ov.suggested_labs.map(s => (
              <li key={s.key} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone="indigo">Task {s.task_ref}</Tag>
                    <span className="font-medium">{s.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{s.summary_vi}</p>
                </div>
                <Button onClick={() => { setTitle(s.title); setTaskRef(s.task_ref) }}>Điền vào form</Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Ghi nhận Lab đã hoàn thành">
          <form onSubmit={save} className="space-y-2.5 text-sm">
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Tên lab / sản phẩm</span>
              <input required value={title} onChange={e => setTitle(e.target.value)} className={INPUT} placeholder="VD: Serverless API Gateway + Lambda + DynamoDB" /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-xs text-slate-500">Task liên quan</span>
                <input value={taskRef} onChange={e => setTaskRef(e.target.value)} className={INPUT} placeholder="VD: 1.2" /></label>
              <label className="block"><span className="mb-1 block text-xs text-slate-500">Ngày hoàn thành</span>
                <input type="date" required value={doneAt} onChange={e => setDoneAt(e.target.value)} className={INPUT} /></label>
            </div>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Link repo / ghi chú (tuỳ chọn)</span>
              <input type="url" value={url} onChange={e => setUrl(e.target.value)} className={INPUT} placeholder="https://github.com/..." /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Ghi chú kỹ thuật / bài học rút ra</span>
              <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} className={INPUT} placeholder="Lỗi gặp phải, cách cấu hình IAM / VPC..." /></label>
            <Button type="submit" kind="primary" disabled={busy}>+ Lưu minh chứng Lab</Button>
          </form>
        </Panel>

        <Panel title={`Minh chứng đã lưu (${ov.labs.length})`}>
          {ov.labs.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có minh chứng lab nào cho {examCode}.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {ov.labs.map(l => (
                <li key={l.id} className="rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium">{l.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {l.task_ref && <Tag>Task {l.task_ref}</Tag>}
                        <span className="tabular-nums">{l.done_at}</span>
                        {l.url && <a href={l.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-300">Mở link ↗</a>}
                      </div>
                      {l.note && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{l.note}</p>}
                    </div>
                    <button type="button" title="Xoá" onClick={async () => { await api.deleteProgressLab(l.id); reload() }}
                      className="text-xs text-slate-400 hover:text-rose-600">✕</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
