import { useEffect, useState } from 'react'
import { api, type CertOverview } from '../../api'
import { ErrorBox, Loading, Panel, Tag, readPref, useCertTrack, writePref } from '../../ui'

export default function CertOverviewPage() {
  const [track] = useCertTrack()
  const [ov, setOv] = useState<CertOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [showVi, setShowVi] = useState<boolean>(() => readPref('cert.showVi', true))
  const [openDomain, setOpenDomain] = useState<string | null>(null)

  useEffect(() => {
    setOv(null); setErr(null)
    api.certOverview(track).then(d => {
      setOv(d)
      setOpenDomain(d.domains[0]?.key ?? null)
    }).catch(setErr)
  }, [track])

  if (err) return <ErrorBox error={err} />
  if (!ov) return <Loading />

  const toggleVi = () => { const n = !showVi; setShowVi(n); writePref('cert.showVi', n) }
  const block = ov.track.single_block
  const examCode = ov.guide?.exam_code ?? ov.track.short_code ?? track
  const lessonsDone = ov.totals.lessons_completed ?? 0
  const lessonPct = ov.totals.lessons ? Math.round((lessonsDone * 100) / ov.totals.lessons) : 0
  const skillStats = ov.skill_stats ?? {}

  if (!ov.has_content || !ov.guide) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{ov.track.title_vi}</h1>
              <Tag tone="amber">{examCode}</Tag>
              <Tag tone="slate">Sắp học · Chưa nhập nội dung</Tag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Cấu trúc hệ thống đã sẵn sàng cho chứng chỉ này. Khi bắt đầu học, chỉ cần thêm dữ liệu JSON — không cần sửa code.
            </p>
          </div>
        </div>

        <Panel title={`Cấu trúc đề thi ${examCode} (${block?.questions ?? 65} câu · ${block?.minutes ?? 130} phút · đỗ 720/1000)`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {ov.domains.map(dm => (
              <div key={dm.key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Tag tone="amber">{dm.weight}%</Tag>
                  <span className="text-sm font-semibold">{dm.title.en}</span>
                </div>
              </div>
            ))}
          </div>
          {ov.track.sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              {ov.track.sources.map(u => (
                <a key={u} href={u} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-300">
                  ↗ {u}
                </a>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Cách kích hoạt nội dung khi bạn bắt đầu học chứng chỉ này">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
            <li>Tạo thư mục <code>data/normalized/cert/{track.toLowerCase()}/</code> gồm <code>exam_guide.json</code>, <code>labs.json</code>, <code>topics/</code>, <code>flashcards/</code>, <code>questions/</code> (dùng prefix ID <code>{track.replace(/^AWS_/, '')}_L/C/Q_...</code>).</li>
            <li>Chạy kiểm định & nhập vào DB:
              <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-100 p-2.5 text-xs dark:bg-slate-800">
                python -m hub cert-check {track}{'\n'}python -m hub cert-import {track}
              </pre>
            </li>
          </ol>
        </Panel>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{ov.track.title_vi}</h1>
            <Tag tone="indigo">{examCode}</Tag>
            {ov.track.exam_date && <Tag tone="amber">Ngày thi: {ov.track.exam_date}</Tag>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Khung đề lấy từ{' '}
            <a href={ov.guide.source_url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-300">
              Exam Guide chính thức của AWS
            </a>{' '}
            (đọc ngày {ov.guide.retrieved_at}). {ov.guide.note_vi}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={toggleVi}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
            {showVi ? 'Ngôn ngữ: Song ngữ EN + VI' : 'Ngôn ngữ: Chỉ tiếng Anh (EN)'}
          </button>
          <a href="#/cert/exam" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500">
            Luyện đề / Thi thử →
          </a>
        </div>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Cấu trúc bài thi</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{block?.questions ?? 65} câu · {block?.minutes ?? 130} phút</div>
          <div className="mt-1 text-xs text-slate-500">50 tính điểm + 15 không tính · đỗ 720/1000</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Tiến độ bài học</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{lessonsDone}/{ov.totals.lessons} bài ({lessonPct}%)</div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${lessonPct}%` }} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Thẻ Flashcard SRS</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{ov.srs.due_now} đến hạn</div>
          <div className="mt-1 text-xs text-slate-500">Tổng {ov.srs.total} thẻ · thuộc {ov.srs.mastered}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Ngân hàng câu hỏi</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">{ov.totals.verified_questions}/{ov.totals.questions} verified</div>
          <div className="mt-1 text-xs text-slate-500">
            {ov.exam.attempts_submitted} lượt thi · {ov.exam.mistakes_pending} câu sai · {ov.weak_skills_count ?? 0} skill yếu
          </div>
        </div>
      </div>

      {/* Domains & Exam Guide outline + Skill Mastery */}
      <Panel title={`${ov.domains.length} Domain · ${ov.domains.reduce((a, d) => a + d.tasks.length, 0)} Task · ${ov.totals.skills} Skill (Exam Guide ${examCode})`}>
        <div className="space-y-3">
          {ov.domains.map(dm => {
            const expanded = openDomain === dm.key
            const dDone = dm.lessons_completed ?? 0
            return (
              <div key={dm.key} className="rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <button type="button" onClick={() => setOpenDomain(expanded ? null : dm.key)}
                    className="min-w-0 flex-1 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <Tag tone="indigo">{dm.weight}%</Tag>
                      <span className="font-semibold">{dm.title.en}</span>
                    </div>
                    {showVi && <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{dm.title.vi}</div>}
                  </button>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Tag tone={dDone === dm.lessons && dm.lessons > 0 ? 'emerald' : 'slate'}>
                      Bài: {dDone}/{dm.lessons}
                    </Tag>
                    <Tag>{dm.cards} thẻ</Tag>
                    <Tag>{dm.questions} câu</Tag>
                    {dm.performance?.accuracy != null && (
                      <Tag tone={dm.performance.accuracy >= 72 ? 'emerald' : 'amber'}>Đúng {dm.performance.accuracy}%</Tag>
                    )}
                    <button type="button" onClick={() => setOpenDomain(expanded ? null : dm.key)}
                      className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                      {expanded ? 'Thu gọn ▲' : 'Xem task ▼'}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/30">
                    {dm.tasks.map(t => (
                      <div key={t.id} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold">Task {t.id}: {t.title.en}</div>
                            {showVi && <div className="text-xs text-slate-600 dark:text-slate-300">{t.title.vi}</div>}
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-xs">
                            <a href={`#/cert/lessons?unit=${t.id}`} className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                              Bài học ({t.lessons_completed ?? 0}/{t.lessons})
                            </a>
                            <a href={`#/cert/flashcards?unit=${t.id}`} className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                              Thẻ ({t.cards})
                            </a>
                            <a href={`#/cert/exam?task=${t.id}`} className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                              Câu hỏi ({t.questions})
                            </a>
                          </div>
                        </div>
                        <ul className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 text-xs dark:border-slate-800">
                          {t.skills.map(s => {
                            const st = skillStats[s.id]
                            return (
                              <li key={s.id} className="flex items-start justify-between gap-2 leading-relaxed">
                                <div className="min-w-0 flex-1">
                                  <span className="mr-1.5 font-mono font-semibold text-indigo-600 dark:text-indigo-300">{s.id}</span>
                                  <span>{s.en}</span>
                                  {showVi && <span className="block pl-9 text-slate-500 dark:text-slate-400">{s.vi}</span>}
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {st ? (
                                    <Tag tone={st.status === 'solid' ? 'emerald' : 'rose'}>
                                      {st.correct}/{st.attempts} ({st.accuracy}%)
                                    </Tag>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">Chưa làm</span>
                                  )}
                                  <a href={`#/cert/exam?skill=${s.id}`}
                                    className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-indigo-950/50">
                                    Luyện
                                  </a>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    ))}
                    {dm.source_url && (
                      <p className="text-xs text-slate-500">
                        Nguồn chính thức:{' '}
                        <a href={dm.source_url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-300">
                          {dm.source_url}
                        </a>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Panel>

      {/* Official guide reference sections */}
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Dạng câu hỏi & Cách chấm điểm">
          <ul className="space-y-2 text-xs">
            {[...ov.guide.response_types, ...ov.guide.scoring].map((x, i) => (
              <li key={i} className="border-b border-slate-100 pb-1.5 last:border-0 dark:border-slate-800">
                <div>{x.en}</div>
                {showVi && <div className="mt-0.5 text-slate-500 dark:text-slate-400">{x.vi}</div>}
              </li>
            ))}
          </ul>
          {ov.track.notes.map(n => <p key={n} className="mt-2 text-xs text-amber-700 dark:text-amber-300">• {n}</p>)}
        </Panel>

        <Panel title="Ngoài phạm vi thi (Out of Scope)">
          <p className="mb-2 text-xs text-slate-500">Không cần dành thời gian ôn sâu các nội dung này cho {examCode}:</p>
          <ul className="space-y-1.5 text-xs">
            {ov.guide.out_of_scope_tasks.map((x, i) => (
              <li key={i}>
                <div>• {x.en}</div>
                {showVi && <div className="pl-3 text-slate-500 dark:text-slate-400">{x.vi}</div>}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {ov.guide.in_scope_services && (
        <Panel title={`Dịch vụ AWS trong phạm vi thi (${ov.guide.in_scope_services.categories.length} nhóm)`}
          action={<a href={ov.guide.in_scope_services.source_url} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 hover:underline dark:text-indigo-300">
            Trang AWS ↗
          </a>}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ov.guide.in_scope_services.categories.map(cat => (
              <div key={cat.en} className="rounded-lg border border-slate-100 p-2.5 text-xs dark:border-slate-800">
                <div className="font-semibold">{cat.en} {showVi && <span className="font-normal text-slate-500">· {cat.vi}</span>}</div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {cat.services.map(s => <Tag key={s}>{s}</Tag>)}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
