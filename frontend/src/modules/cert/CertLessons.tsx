import { useEffect, useState } from 'react'
import { api, type CertDomain, type CertLessonDetail, type CertLessonSummary } from '../../api'
import { ErrorBox, Loading, Panel, StatusBadge, Tag, readPref, writePref } from '../../ui'

const TRACK = 'AWS_DVA_C03' as const
const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)

export default function CertLessons() {
  const [domains, setDomains] = useState<CertDomain[]>([])
  const [lessons, setLessons] = useState<CertLessonSummary[] | null>(null)
  const [detail, setDetail] = useState<CertLessonDetail | null>(null)
  const [section, setSection] = useState(() => hashParam('section') ?? '')
  const [unit, setUnit] = useState(() => hashParam('unit') ?? '')
  const [q, setQ] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(() => hashParam('id'))
  const [showVi, setShowVi] = useState<boolean>(() => readPref('cert.showVi', true))
  const [err, setErr] = useState<unknown>(null)

  useEffect(() => {
    api.certOverview(TRACK).then(o => setDomains(o.domains)).catch(setErr)
  }, [])

  useEffect(() => {
    const on = () => {
      setSelectedId(hashParam('id'))
      const u = hashParam('unit')
      if (u !== null) setUnit(u)
    }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  useEffect(() => {
    api.certLessons(TRACK, { section: section || undefined, unit: unit || undefined, q: q.trim() || undefined })
      .then(setLessons).catch(setErr)
  }, [section, unit, q])

  useEffect(() => {
    if (!selectedId) { setDetail(null); return }
    api.certLesson(TRACK, selectedId).then(setDetail).catch(setErr)
  }, [selectedId])

  if (err) return <ErrorBox error={err} />
  const tasks = domains.flatMap(d => (!section || d.key === section) ? d.tasks : [])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Bài học · AWS DVA-C03</h1>
          <p className="text-sm text-slate-500">Ghi chú song ngữ bám sát tài liệu chính thức AWS, kèm trích dẫn nguyên văn và mẹo làm bài.</p>
        </div>
        <button type="button" onClick={() => { const n = !showVi; setShowVi(n); writePref('cert.showVi', n) }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
          {showVi ? 'Song ngữ EN + VI' : 'Chỉ tiếng Anh (EN)'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <select aria-label="Domain" value={section} onChange={e => { setSection(e.target.value); setUnit('') }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <option value="">Tất cả 4 Domain</option>
          {domains.map(d => <option key={d.key} value={d.key}>D{d.number}: {d.title.vi} ({d.weight}%)</option>)}
        </select>
        <select aria-label="Task" value={unit} onChange={e => setUnit(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <option value="">Tất cả Task</option>
          {tasks.map(t => <option key={t.id} value={t.id}>Task {t.id}: {t.title.vi}</option>)}
        </select>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm dịch vụ, API, khái niệm..."
          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800" />
      </div>

      {lessons === null ? <Loading /> : lessons.length === 0 ? (
        <Panel title="Chưa có bài học được nhập">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Ngân hàng bài học AWS DVA-C03 hiện đang trống{unit ? ` cho Task ${unit}` : ''}.
            Sau khi biên soạn file JSON theo <code>data/normalized/cert/aws_dva_c03/AUTHORING_BRIEF.md</code>, chạy:
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-2.5 text-xs dark:bg-slate-800">
            python -m hub cert-check{'\n'}python -m hub cert-import AWS_DVA_C03
          </pre>
          <p className="mt-2 text-xs text-slate-500">
            Xem khung 12 task / 72 skill ở <a href="#/cert/overview" className="text-indigo-600 hover:underline dark:text-indigo-300">Tổng quan Exam Guide</a>.
          </p>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Panel title={`Danh sách (${lessons.length})`}>
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {lessons.map(l => (
                <li key={l.id}>
                  <button type="button" onClick={() => { setSelectedId(l.id); location.hash = `#/cert/lessons?id=${l.id}` }}
                    className={`w-full rounded-lg p-2 text-left transition-colors ${selectedId === l.id
                      ? 'bg-indigo-50 dark:bg-indigo-950/60' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <Tag tone="indigo">Task {l.unit}</Tag>
                      <span className="text-slate-400">{l.points_count} ý</span>
                    </div>
                    <div className="mt-1 font-medium">{l.title_en}</div>
                    {showVi && <div className="text-xs text-slate-500">{l.title_vi}</div>}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          <div>
            {!detail ? (
              <Panel><p className="text-sm text-slate-500">Chọn một bài học bên trái để đọc chi tiết.</p></Panel>
            ) : (
              <Panel title={
                <span className="flex flex-wrap items-center gap-2">
                  <Tag tone="indigo">Task {detail.unit}</Tag>
                  <span>{detail.title_en}</span>
                  <StatusBadge status={detail.verification_status} by={detail.verified_by} />
                </span>
              }>
                {showVi && <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{detail.title_vi}</p>}
                <div className="mb-4 flex flex-wrap gap-1 text-xs">
                  {detail.skill_ids.map(s => <Tag key={s}>Skill {s}</Tag>)}
                </div>

                <ol className="space-y-4">
                  {detail.points.map((pt, i) => (
                    <li key={i} className="rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-relaxed">{pt.en}</p>
                        {pt.volatile && <Tag tone="amber">Số liệu có thể đổi</Tag>}
                      </div>
                      {showVi && <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{pt.vi}</p>}
                      {pt.quote && (
                        <blockquote className="mt-2 border-l-2 border-indigo-400 bg-slate-50 px-3 py-1.5 text-xs italic text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                          “{pt.quote.text}”{' '}
                          <a href={pt.quote.url} target="_blank" rel="noreferrer" className="not-italic text-indigo-600 hover:underline dark:text-indigo-300">
                            [AWS Docs ↗]
                          </a>
                        </blockquote>
                      )}
                      {pt.references?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                          {pt.references.map(r => (
                            <a key={r.url} href={r.url} target="_blank" rel="noreferrer"
                              className="text-indigo-600 hover:underline dark:text-indigo-300">↗ {r.title}</a>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>

                {detail.exam_tips?.length > 0 && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                    <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-200">Mẹo phân biệt khi đi thi</h3>
                    <ul className="mt-1.5 space-y-1.5 text-xs">
                      {detail.exam_tips.map((t, i) => (
                        <li key={i}>
                          <div>• {t.en}</div>
                          {showVi && <div className="pl-3 text-slate-600 dark:text-slate-300">{t.vi}</div>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {detail.glossary?.length > 0 && (
                  <div className="mt-4">
                    <h3 className="mb-1.5 text-xs font-semibold text-slate-500">Thuật ngữ chính</h3>
                    <dl className="grid gap-2 text-xs sm:grid-cols-2">
                      {detail.glossary.map(g => (
                        <div key={g.term} className="rounded bg-slate-50 p-2 dark:bg-slate-800/60">
                          <dt className="font-mono font-semibold">{g.term}</dt>
                          <dd className="text-slate-600 dark:text-slate-300">{g.vi}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
