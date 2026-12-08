import { useEffect, useState } from 'react'
import { api, type CertDomain, type CertLessonDetail, type CertLessonSummary } from '../../api'
import { Button, ErrorBox, Loading, Panel, StatusBadge, Tag, readPref, toast, useCertTrack, writePref } from '../../ui'

const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)

export default function CertLessons() {
  const [track] = useCertTrack()
  const [trackTitle, setTrackTitle] = useState('')
  const [domains, setDomains] = useState<CertDomain[]>([])
  const [lessons, setLessons] = useState<CertLessonSummary[] | null>(null)
  const [detail, setDetail] = useState<CertLessonDetail | null>(null)
  const [section, setSection] = useState(() => hashParam('section') ?? '')
  const [unit, setUnit] = useState(() => hashParam('unit') ?? '')
  const [progressFilter, setProgressFilter] = useState<'all' | 'todo' | 'done'>('all')
  const [q, setQ] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(() => hashParam('id'))
  const [showVi, setShowVi] = useState<boolean>(() => readPref('cert.showVi', true))
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<unknown>(null)

  useEffect(() => {
    setDomains([]); setLessons(null); setDetail(null); setSection(''); setUnit(''); setSelectedId(hashParam('id'))
    api.certOverview(track).then(o => {
      setDomains(o.domains)
      setTrackTitle(o.track.short_code ?? o.track.title_vi)
    }).catch(setErr)
  }, [track])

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
    api.certLessons(track, { section: section || undefined, unit: unit || undefined, q: q.trim() || undefined })
      .then(setLessons).catch(setErr)
  }, [track, section, unit, q])

  useEffect(() => {
    if (!selectedId) { setDetail(null); setNote(''); return }
    api.certLesson(track, selectedId).then(d => {
      setDetail(d)
      setNote(d.learner_note ?? '')
    }).catch(() => { setDetail(null) })
  }, [track, selectedId])

  const saveProgress = async (completed: boolean, nextNote?: string) => {
    if (!detail || saving) return
    setSaving(true)
    try {
      const r = await api.setCertLessonProgress(track, detail.id, { completed, note: nextNote ?? note })
      setDetail(d => d ? { ...d, completed_at: r.completed_at, learner_note: r.note } : d)
      setLessons(ls => ls ? ls.map(x => x.id === detail.id ? { ...x, completed_at: r.completed_at, learner_note: r.note } : x) : ls)
      toast(completed ? 'Đã lưu tiến độ bài học' : 'Đã bỏ đánh dấu hoàn thành')
    } catch (e) { setErr(e) } finally { setSaving(false) }
  }

  if (err) return <ErrorBox error={err} />
  const tasks = domains.flatMap(d => (!section || d.key === section) ? d.tasks : [])
  const totalCount = lessons?.length ?? 0
  const doneCount = lessons?.filter(l => !!l.completed_at).length ?? 0
  const visible = lessons?.filter(l =>
    progressFilter === 'all' ? true : progressFilter === 'done' ? !!l.completed_at : !l.completed_at
  ) ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Bài học · {trackTitle || track}</h1>
          <p className="text-sm text-slate-500">
            Ghi chú song ngữ bám sát tài liệu chính thức AWS, kèm trích dẫn nguyên văn và mẹo làm bài.
            {totalCount > 0 && <span className="ml-2 font-medium text-emerald-700 dark:text-emerald-300">Đã học {doneCount}/{totalCount} bài</span>}
          </p>
        </div>
        <button type="button" onClick={() => { const n = !showVi; setShowVi(n); writePref('cert.showVi', n) }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
          {showVi ? 'Song ngữ EN + VI' : 'Chỉ tiếng Anh (EN)'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <select aria-label="Domain" value={section} onChange={e => { setSection(e.target.value); setUnit('') }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <option value="">Tất cả Domain</option>
          {domains.map(d => <option key={d.key} value={d.key}>D{d.number}: {d.title.vi} ({d.weight}%)</option>)}
        </select>
        <select aria-label="Task" value={unit} onChange={e => setUnit(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <option value="">Tất cả Task</option>
          {tasks.map(t => <option key={t.id} value={t.id}>Task {t.id}: {t.title.vi}</option>)}
        </select>
        <select aria-label="Trạng thái" value={progressFilter} onChange={e => setProgressFilter(e.target.value as 'all' | 'todo' | 'done')}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <option value="all">Tất cả ({totalCount})</option>
          <option value="todo">Chưa học ({totalCount - doneCount})</option>
          <option value="done">Đã học ({doneCount})</option>
        </select>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm dịch vụ, API, khái niệm..."
          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800" />
      </div>

      {lessons === null ? <Loading /> : lessons.length === 0 ? (
        <Panel title="Chưa có bài học được nhập">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Ngân hàng bài học <b>{trackTitle || track}</b> hiện đang trống{unit ? ` cho Task ${unit}` : ''}.
            Sau khi biên soạn file JSON trong <code>data/normalized/cert/{track.toLowerCase()}/</code>, chạy:
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-2.5 text-xs dark:bg-slate-800">
            python -m hub cert-check {track}{'\n'}python -m hub cert-import {track}
          </pre>
          <p className="mt-2 text-xs text-slate-500">
            Xem khung Exam Guide ở <a href="#/cert/overview" className="text-indigo-600 hover:underline dark:text-indigo-300">Tổng quan Exam Guide</a>.
          </p>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Panel title={`Danh sách (${visible.length})`}>
            <ul className="max-h-[75vh] divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
              {visible.map(l => (
                <li key={l.id}>
                  <button type="button" onClick={() => { setSelectedId(l.id); location.hash = `#/cert/lessons?id=${l.id}` }}
                    className={`w-full rounded-lg p-2 text-left transition-colors ${selectedId === l.id
                      ? 'bg-indigo-50 dark:bg-indigo-950/60' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <span className="flex items-center gap-1.5">
                        <Tag tone="indigo">Task {l.unit}</Tag>
                        {l.completed_at && <Tag tone="emerald">✓ Đã học</Tag>}
                      </span>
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
                  {detail.completed_at && <Tag tone="emerald">✓ Đã học</Tag>}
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

                {/* Guided study loop + learner note */}
                <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button kind={detail.completed_at ? 'default' : 'primary'} disabled={saving}
                        onClick={() => saveProgress(!detail.completed_at)}>
                        {detail.completed_at ? '✓ Đã học (bấm để bỏ)' : '✓ Đánh dấu đã học bài này'}
                      </Button>
                      <a href={`#/cert/flashcards?unit=${detail.unit}`}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                        Ôn thẻ SRS (Task {detail.unit}) →
                      </a>
                      <a href={`#/cert/exam?task=${detail.unit}`}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                        Luyện câu hỏi (Task {detail.unit}) →
                      </a>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 sm:flex-row">
                    <input value={note} onChange={e => setNote(e.target.value)}
                      placeholder="Ghi chú cá nhân cho bài này (tùy chọn)..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
                    <Button size="sm" disabled={saving} onClick={() => saveProgress(true, note)}>Lưu ghi chú</Button>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
