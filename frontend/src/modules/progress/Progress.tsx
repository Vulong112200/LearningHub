import { useCallback, useEffect, useState } from 'react'
import {
  api,
  type ProgressOverview,
  type ProgressScore,
  type ProgressTrack,
  type ProgressWeek,
  type StudyKind,
  type StudySessionRow,
  type TrackId,
  type WeeklyReview,
} from '../../api'
import { Download, Plus } from 'lucide-react'
import { Button, ErrorBox, Loading, Modal, Panel, Tag, toast } from '../../ui'

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800'
const KIND_LABEL: Record<StudyKind, string> = {
  app: 'Trong app', video: 'Video / Udemy', lab: 'Thực hành Lab', docs: 'Đọc docs', reading: 'Sách / tài liệu', other: 'Khác',
}
const SCORE_KIND: Record<ProgressScore['kind'], string> = {
  official_practice: 'Đề mẫu chính thức (Skill Builder / chính hãng)',
  external_mock: 'Thi thử bên ngoài',
  real_exam: 'Kết quả thi thật',
}
const WORKLOAD: ['light' | 'normal' | 'high', string][] = [
  ['light', 'Nhẹ'], ['normal', 'Bình thường'], ['high', 'Cao (OT)'],
]
const ENTITIES = [
  ['StudySession', 'Phiên học'],
  ['ExamAttempt', 'Lượt thi / điểm'],
  ['Certification', 'Chứng chỉ / Track'],
  ['Review', 'Weekly Review'],
] as const

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const fmtHours = (min: number) => {
  if (min === 0) return '0 phút'
  const h = Math.floor(min / 60), m = min % 60
  return h ? `${h}g${m ? ` ${m}p` : ''}` : `${m}p`
}
const fmtCountdown = (days: number | null) => {
  if (days === null) return { text: 'Chưa nhập ngày thi', tone: 'slate' as const }
  if (days > 0) return { text: `Còn ${days} ngày`, tone: days <= 30 ? 'amber' as const : 'indigo' as const }
  if (days === 0) return { text: 'Thi hôm nay', tone: 'rose' as const }
  return { text: `Đã qua ${Math.abs(days)} ngày`, tone: 'slate' as const }
}
const attemptHref = (t: ProgressTrack, id: string) => (t.subject === 'cert' ? `#/cert/exam?id=${id}` : `#/exam?id=${id}`)
const fmtReadiness = (rd: ProgressTrack['mock_trend'][number]['readiness']) => {
  if (!rd || rd.total == null) return '—'
  if (rd.kind === 'scaled') return `≈${rd.total}/1000`
  if (rd.kind === 'band10') return `≈${rd.total}/10${rd.band ? ` (${rd.band})` : ''}`
  return `≈${rd.total}/180`
}

// ------------------------------------------------------------------ weekly hours stacked chart
function WeeklyHoursChart({ rows, title }: { rows: ProgressWeek[]; title: string }) {
  const [sel, setSel] = useState(rows.length - 1)
  const idx = Math.min(sel, Math.max(0, rows.length - 1))
  const cur = rows[idx]
  const target = cur?.target_minutes ?? null
  const maxMin = Math.max(60, ...rows.map(r => Math.max(r.total_minutes, r.target_minutes ?? 0)))

  if (!rows.length) return <p className="text-sm text-slate-500">Chưa có dữ liệu tuần.</p>
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
        <div>
          <b>Tuần {dm(cur.week)}</b> ({title}): tổng <b>{fmtHours(cur.total_minutes)}</b>
          <span className="ml-2 text-xs text-slate-500">
            (trong app ước tính {fmtHours(cur.auto_minutes)} · ngoài app {fmtHours(cur.manual_minutes)})
          </span>
        </div>
        <div className="text-xs text-slate-500">
          Mục tiêu: {cur.target_minutes != null
            ? <><b>{fmtHours(cur.target_minutes)}</b> ({cur.adherence != null ? `${cur.adherence}%` : '—'})</>
            : <i>chưa nhập</i>}
        </div>
      </div>

      <div className="relative pt-3">
        {target != null && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-500/80"
            style={{ bottom: `${(target / maxMin) * 144}px` }}>
            <span className="absolute -top-4 right-0 rounded bg-amber-50 px-1 text-[10px] font-medium tabular-nums text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              Mục tiêu {fmtHours(target)}
            </span>
          </div>
        )}
        <div className="flex h-36 items-end gap-2 border-b border-slate-300 dark:border-slate-600"
          role="img" aria-label={`Giờ học theo tuần (${title}), ${rows.length} tuần gần nhất`}>
          {rows.map((r, i) => {
            const autoH = (r.auto_minutes / maxMin) * 100
            const manH = (r.manual_minutes / maxMin) * 100
            const active = i === idx
            return (
              <div key={r.week} tabIndex={0} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)}
                aria-label={`Tuần ${dm(r.week)}: ${fmtHours(r.total_minutes)}`}
                className={`group flex h-full flex-1 cursor-default flex-col justify-end rounded-t px-0.5 outline-none ${active ? 'bg-slate-100/80 dark:bg-slate-800/50' : ''}`}>
                <div className="flex w-full flex-col justify-end" style={{ height: '100%' }}>
                  {r.manual_minutes > 0 && (
                    <div className="w-full rounded-t bg-teal-500 dark:bg-teal-400" style={{ height: `${Math.max(2, manH)}%` }} />
                  )}
                  {r.auto_minutes > 0 && (
                    <div className={`w-full bg-indigo-500 dark:bg-indigo-400 ${r.manual_minutes === 0 ? 'rounded-t' : ''}`}
                      style={{ height: `${Math.max(2, autoH)}%` }} />
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-1 flex gap-2 text-center text-[10px] tabular-nums text-slate-500">
          {rows.map(r => <span key={r.week} className="flex-1 truncate">{dm(r.week)}</span>)}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />Trong app (ước tính)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />Ngoài app (tự nhập)</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-amber-500" />Mục tiêu tuần</span>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ track card with inline target/date editor
function TrackCard({ t, selected, onSelect, onSaved }: {
  t: ProgressTrack; selected: boolean; onSelect: () => void; onSaved: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [examDate, setExamDate] = useState(t.exam_date ?? '')
  const [hours, setHours] = useState(t.weekly_target_hours != null ? String(t.weekly_target_hours) : '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const cd = fmtCountdown(t.days_left)
  const thisWeek = t.weeks[t.weeks.length - 1]

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const h = hours.trim() === '' ? null : Number(hours)
      if (h !== null && (Number.isNaN(h) || h < 0 || h > 80)) { setErr('Giờ/tuần từ 0 đến 80'); return }
      await api.saveTrack(t.track, { exam_date: examDate.trim() || null, weekly_target_hours: h })
      setEditing(false)
      onSaved()
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <div className={`rounded-xl border p-4 transition-colors ${selected
      ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-400 dark:bg-indigo-950/20'
      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onSelect} className="min-w-0 text-left">
          <div className="font-semibold hover:underline">{t.title_vi}</div>
          <div className="mt-0.5 text-xs text-slate-500">{t.provider ?? t.level}</div>
        </button>
        {!editing && (
          <button type="button" onClick={() => { setExamDate(t.exam_date ?? ''); setHours(t.weekly_target_hours != null ? String(t.weekly_target_hours) : ''); setEditing(true) }}
            className="text-xs text-indigo-600 hover:underline dark:text-indigo-300">Sửa mốc</button>
        )}
      </div>

      {editing ? (
        <div className="mt-3 space-y-2 text-xs">
          <label className="block">
            <span className="text-slate-500">Ngày thi (để trống = chưa nhập)</span>
            <input type="date" value={examDate} onChange={e => setExamDate(e.target.value)} className={`${INPUT} mt-0.5`} />
          </label>
          <label className="block">
            <span className="text-slate-500">Mục tiêu giờ / tuần (để trống = chưa nhập)</span>
            <input type="number" step="0.5" min={0} max={80} value={hours} placeholder="chưa nhập"
              onChange={e => setHours(e.target.value)} className={`${INPUT} mt-0.5`} />
          </label>
          {err && <p role="alert" className="text-rose-600">{err}</p>}
          <div className="flex gap-2">
            <Button kind="primary" disabled={busy} onClick={save}>Lưu</Button>
            <Button onClick={() => setEditing(false)}>Huỷ</Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag tone={cd.tone}>{cd.text}</Tag>
            {t.exam_date && <span className="tabular-nums text-slate-500">{t.exam_date}</span>}
          </div>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>Tuần này: <b className="tabular-nums">{fmtHours(thisWeek?.total_minutes ?? 0)}</b></span>
            <span>Mục tiêu: {t.weekly_target_hours != null
              ? <b className="tabular-nums">{t.weekly_target_hours}g/tuần</b>
              : <i className="text-slate-400">chưa nhập</i>}</span>
          </div>
          {thisWeek?.adherence != null && (
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div className={`h-full ${thisWeek.adherence >= 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                style={{ width: `${Math.min(100, thisWeek.adherence)}%` }} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ weekly review panel
function WeeklyReviewPanel({ thisWeek, initial, onSaved }: {
  thisWeek: string; initial: WeeklyReview | null; onSaved: () => void
}) {
  const [week, setWeek] = useState(thisWeek)
  const [history, setHistory] = useState<WeeklyReview[]>([])
  const [highlights, setHighlights] = useState(initial?.highlights ?? '')
  const [done, setDone] = useState(initial?.done ?? '')
  const [unfinished, setUnfinished] = useState(initial?.unfinished ?? '')
  const [obstacles, setObstacles] = useState(initial?.obstacles ?? '')
  const [p1, setP1] = useState(initial?.priorities?.[0] ?? '')
  const [p2, setP2] = useState(initial?.priorities?.[1] ?? '')
  const [p3, setP3] = useState(initial?.priorities?.[2] ?? '')
  const [workload, setWorkload] = useState<'light' | 'normal' | 'high' | ''>(initial?.workload ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const fill = (r: WeeklyReview | null) => {
    setHighlights(r?.highlights ?? ''); setDone(r?.done ?? ''); setUnfinished(r?.unfinished ?? '')
    setObstacles(r?.obstacles ?? ''); setP1(r?.priorities?.[0] ?? ''); setP2(r?.priorities?.[1] ?? '')
    setP3(r?.priorities?.[2] ?? ''); setWorkload(r?.workload ?? ''); setNote(r?.note ?? '')
  }

  useEffect(() => {
    api.progressReviews().then(setHistory).catch(() => {})
  }, [])

  const pickWeek = (w: string) => {
    setWeek(w); setMsg('')
    fill(history.find(h => h.week === w) ?? (w === thisWeek ? initial : null))
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setMsg('')
    try {
      const priorities = [p1, p2, p3].map(s => s.trim()).filter(Boolean)
      await api.saveProgressReview(week, {
        highlights: highlights.trim() || null,
        done: done.trim() || null,
        unfinished: unfinished.trim() || null,
        obstacles: obstacles.trim() || null,
        priorities,
        workload: workload || null,
        note: note.trim() || null,
      })
      setHistory(await api.progressReviews())
      setMsg('Đã lưu Weekly Review.')
      toast('Đã lưu Weekly Review')
      onSaved()
    } catch (err) {
      setMsg(`Lỗi: ${err instanceof Error ? err.message : String(err)}`)
    } finally { setBusy(false) }
  }

  return (
    <Panel title="Weekly Review (tổng kết tuần)"
      action={<div className="flex items-center gap-2 text-xs">
        <span className="text-slate-500">Thứ Hai đầu tuần:</span>
        <input type="date" value={week} onChange={e => pickWeek(e.target.value)}
          className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800" />
      </div>}>
      <form onSubmit={save} className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Mức tải công việc tuần này:</span>
          {WORKLOAD.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setWorkload(workload === k ? '' : k)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${workload === k
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}>
              {l}
            </button>
          ))}
          {!workload && <span className="text-xs italic text-slate-400">chưa chọn</span>}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Điểm nổi bật / thành quả</span>
            <textarea rows={2} value={highlights} onChange={e => setHighlights(e.target.value)} className={INPUT} placeholder="Học được gì rõ ràng nhất trong tuần?" /></label>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Việc đã hoàn thành</span>
            <textarea rows={2} value={done} onChange={e => setDone(e.target.value)} className={INPUT} placeholder="Bài học, lab, đề thi thử đã xong..." /></label>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Việc chưa xong & nguyên nhân</span>
            <textarea rows={2} value={unfinished} onChange={e => setUnfinished(e.target.value)} className={INPUT} placeholder="Chưa kịp làm gì? Do OT, kế hoạch quá dày, hay vướng kiến thức?" /></label>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Trở ngại / điểm yếu cần xử lý</span>
            <textarea rows={2} value={obstacles} onChange={e => setObstacles(e.target.value)} className={INPUT} placeholder="Chủ đề còn mơ hồ, lỗi hay lặp lại..." /></label>
        </div>
        <div>
          <span className="mb-1 block text-xs text-slate-500">3 ưu tiên cho tuần tới</span>
          <div className="grid gap-2 md:grid-cols-3">
            <input value={p1} onChange={e => setP1(e.target.value)} className={INPUT} placeholder="Ưu tiên 1" />
            <input value={p2} onChange={e => setP2(e.target.value)} className={INPUT} placeholder="Ưu tiên 2" />
            <input value={p3} onChange={e => setP3(e.target.value)} className={INPUT} placeholder="Ưu tiên 3" />
          </div>
        </div>
        <label className="block"><span className="mb-1 block text-xs text-slate-500">Ghi chú thêm</span>
          <input value={note} onChange={e => setNote(e.target.value)} className={INPUT} placeholder="Điều chỉnh cho tuần tới..." /></label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" kind="primary" disabled={busy}>Lưu Weekly Review</Button>
          {msg && <span className="text-xs text-slate-600 dark:text-slate-300">{msg}</span>}
        </div>
      </form>

      {history.length > 0 && (
        <details className="mt-4 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
          <summary className="cursor-pointer text-xs font-medium text-slate-500">Các tuần đã ghi ({history.length})</summary>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {history.map(h => (
              <li key={h.week} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <button type="button" onClick={() => pickWeek(h.week)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-300">
                    Tuần {h.week}
                  </button>
                  {h.workload && <span className="ml-2"><Tag>{WORKLOAD.find(([k]) => k === h.workload)?.[1] ?? h.workload}</Tag></span>}
                  {h.highlights && <p className="mt-0.5 text-slate-600 dark:text-slate-300">{h.highlights}</p>}
                </div>
                <span className="text-slate-400">cập nhật {h.updated_at.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  )
}

// ------------------------------------------------------------------ main page
type ProgressTab = 'weekly' | 'tracks' | 'review' | 'export'

export default function Progress() {
  const [tab, setTab] = useState<ProgressTab>('weekly')
  const [weeksN, setWeeksN] = useState(8)
  const [ov, setOv] = useState<ProgressOverview | null>(null)
  const [sessions, setSessions] = useState<StudySessionRow[]>([])
  const [selectedTrack, setSelectedTrack] = useState<TrackId | 'ALL'>('ALL')
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  // modals
  const [sessionOpen, setSessionOpen] = useState(false)
  const [labOpen, setLabOpen] = useState(false)
  const [scoreOpen, setScoreOpen] = useState(false)

  // manual session form
  const [sTrack, setSTrack] = useState<TrackId>('AWS_DVA_C03')
  const [sDate, setSDate] = useState('')
  const [sMin, setSMin] = useState('45')
  const [sKind, setSKind] = useState<StudyKind>('video')
  const [sNote, setSNote] = useState('')

  // lab form
  const [lTitle, setLTitle] = useState('')
  const [lRef, setLRef] = useState('')
  const [lUrl, setLUrl] = useState('')
  const [lDate, setLDate] = useState('')

  // external score form
  const [scKind, setScKind] = useState<ProgressScore['kind']>('official_practice')
  const [scDate, setScDate] = useState('')
  const [scScore, setScScore] = useState('')
  const [scMax, setScMax] = useState('1000')
  const [scPassed, setScPassed] = useState<'' | '1' | '0'>('')
  const [scNote, setScNote] = useState('')

  const reload = useCallback(() => {
    Promise.all([api.progressOverview(weeksN), api.progressSessions(weeksN * 7)])
      .then(([o, s]) => {
        setOv(o); setSessions(s)
        setSDate(d => d || o.today); setLDate(d => d || o.today); setScDate(d => d || o.today)
        setErr(null)
      })
      .catch(setErr)
  }, [weeksN])
  useEffect(() => { reload() }, [reload])

  if (err) return <ErrorBox error={err} />
  if (!ov) return <Loading />

  const activeTrack: ProgressTrack = selectedTrack === 'ALL'
    ? (ov.tracks.find(t => t.track === 'AWS_DVA_C03') ?? ov.tracks[0])
    : (ov.tracks.find(t => t.track === selectedTrack) ?? ov.tracks[0])

  const chartRows: ProgressWeek[] = selectedTrack === 'ALL'
    ? ov.weeks.map((w, i) => {
        const auto = ov.tracks.reduce((a, t) => a + (t.weeks[i]?.auto_minutes ?? 0), 0)
        const manual = ov.tracks.reduce((a, t) => a + (t.weeks[i]?.manual_minutes ?? 0), 0)
        const targets = ov.tracks.map(t => t.weeks[i]?.target_minutes).filter((x): x is number => x != null)
        const target = targets.length ? targets.reduce((a, b) => a + b, 0) : null
        return { week: w, auto_minutes: auto, manual_minutes: manual, total_minutes: auto + manual,
          target_minutes: target, adherence: target ? Math.round((100 * (auto + manual)) / target) : null }
      })
    : activeTrack.weeks

  const addSession = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      await api.addProgressSession({ track: sTrack, date: sDate, minutes: Number(sMin), kind: sKind, note: sNote.trim() || null })
      setSNote(''); setSessionOpen(false); toast('Đã ghi nhận phiên học'); reload()
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }

  const addLab = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      await api.addProgressLab({ track: activeTrack.track, title: lTitle.trim(), task_ref: lRef.trim() || null,
        url: lUrl.trim() || null, done_at: lDate })
      setLTitle(''); setLRef(''); setLUrl(''); setLabOpen(false); toast('Đã thêm minh chứng Lab'); reload()
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }

  const addScore = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      await api.addProgressScore({ track: activeTrack.track, date: scDate, kind: scKind,
        score: Number(scScore), max_score: Number(scMax),
        passed: scPassed === '' ? null : scPassed === '1', note: scNote.trim() || null })
      setScScore(''); setScNote(''); setScoreOpen(false); toast('Đã lưu điểm thi'); reload()
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }

  const TABS: [ProgressTab, string][] = [
    ['weekly', 'Tổng quan tuần'],
    ['tracks', 'Chuyển pha & Điểm thi'],
    ['review', 'Weekly Review'],
    ['export', 'Xuất dữ liệu'],
  ]

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tiến độ học tập · mọi môn</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Gộp thời gian học trong app (ước tính) và ngoài app (Udemy, lab, docs). Ô chưa nhập luôn giữ là <i>chưa nhập</i>, không tính là 0.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button kind="primary" size="sm" onClick={() => setSessionOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Ghi phiên học
          </Button>
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            {[4, 8, 12].map(n => (
              <button key={n} type="button" onClick={() => setWeeksN(n)}
                className={`rounded-lg px-2.5 py-1 font-medium ${weeksN === n
                  ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'}`}>
                {n} tuần
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors ${tab === id
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: WEEKLY OVERVIEW */}
      {tab === 'weekly' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ov.tracks.map(t => (
              <TrackCard key={t.track} t={t} selected={selectedTrack === t.track}
                onSelect={() => { setSelectedTrack(selectedTrack === t.track ? 'ALL' : t.track); setSTrack(t.track) }}
                onSaved={() => { toast('Đã cập nhật mốc học'); reload() }} />
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <Panel title="Giờ học theo tuần (kế hoạch vs thực tế)"
              action={<select aria-label="Lọc theo môn" value={selectedTrack}
                onChange={e => setSelectedTrack(e.target.value as TrackId | 'ALL')}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="ALL">Tất cả môn</option>
                {ov.tracks.map(t => <option key={t.track} value={t.track}>{t.title_vi}</option>)}
              </select>}>
              <WeeklyHoursChart rows={chartRows} title={selectedTrack === 'ALL' ? 'Tất cả môn' : activeTrack.title_vi} />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-left text-slate-500">
                    <tr><th className="py-1">Tuần</th><th className="text-right">Trong app</th><th className="text-right">Ngoài app</th>
                      <th className="text-right">Tổng</th><th className="text-right">Mục tiêu</th><th className="text-right">Đạt</th></tr>
                  </thead>
                  <tbody>
                    {[...chartRows].reverse().slice(0, 6).map(r => (
                      <tr key={r.week} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="py-1.5 tabular-nums">{r.week}</td>
                        <td className="text-right tabular-nums">{fmtHours(r.auto_minutes)}</td>
                        <td className="text-right tabular-nums">{fmtHours(r.manual_minutes)}</td>
                        <td className="text-right font-medium tabular-nums">{fmtHours(r.total_minutes)}</td>
                        <td className="text-right tabular-nums">{r.target_minutes != null ? fmtHours(r.target_minutes) : <i className="text-slate-400">chưa nhập</i>}</td>
                        <td className="text-right tabular-nums">{r.adherence != null ? `${r.adherence}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title={`Phiên học ngoài app (${sessions.length})`}
              action={<Button size="sm" onClick={() => setSessionOpen(true)}><Plus className="h-3.5 w-3.5" /> Thêm</Button>}>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có phiên học ngoài app nào (Udemy, đọc docs, làm lab…). Bấm <b>+ Thêm</b> để ghi nhận.</p>
              ) : (
                <ul className="max-h-80 space-y-1.5 overflow-y-auto text-xs">
                  {sessions.slice(0, 20).map(s => (
                    <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
                      <span className="min-w-0 truncate">
                        <b className="tabular-nums">{dm(s.date)}</b> · {s.track} · <b>{fmtHours(s.minutes)}</b> ({KIND_LABEL[s.kind]})
                        {s.note && <span className="text-slate-500"> — {s.note}</span>}
                      </span>
                      <button type="button" title="Xoá" onClick={async () => { await api.deleteProgressSession(s.id); toast('Đã xoá phiên học', 'info'); reload() }}
                        className="shrink-0 text-slate-400 hover:text-rose-600">✕</button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}

      {/* TAB 2: TRACKS & SCORES */}
      {tab === 'tracks' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Chọn môn:</span>
            {ov.tracks.map(t => (
              <button key={t.track} type="button" onClick={() => setSelectedTrack(t.track)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${activeTrack.track === t.track
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'border border-slate-300 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800'}`}>
                {t.title_vi}
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={`Checklist chuyển pha · ${activeTrack.title_vi}`}
              action={<Button size="sm" onClick={() => setLabOpen(true)}><Plus className="h-3.5 w-3.5" /> Thêm Lab</Button>}>
              <ul className="space-y-3 text-sm">
                {activeTrack.checklist.map(item => (
                  <li key={item.key} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{item.label}</span>
                      <Tag tone={item.value === true ? 'emerald' : item.value === false ? 'rose' : 'slate'}>
                        {item.value === true ? 'Đạt' : item.value === false ? 'Chưa đạt' : 'Chưa đủ dữ liệu'}
                      </Tag>
                    </div>
                    {item.detail && <p className="mt-1 text-xs text-slate-500">{item.detail}</p>}
                    {item.key === 'self_explain' && (
                      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                        {([['Chưa đánh giá', null], ['Tự giải thích được ✓', true], ['Chưa tự giải thích được', false]] as const).map(([lbl, val]) => (
                          <button key={lbl} type="button"
                            onClick={async () => { await api.setSelfExplain(activeTrack.track, val); toast('Đã cập nhật trạng thái tự giải thích'); reload() }}
                            className={`rounded-lg border px-2 py-1 ${activeTrack.self_explain === val
                              ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200'
                              : 'border-slate-300 dark:border-slate-700'}`}>
                            {lbl}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <h3 className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Minh chứng Lab / sản phẩm ({activeTrack.labs.length})
                </h3>
                {activeTrack.labs.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có minh chứng Lab nào cho môn này.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {activeTrack.labs.map(l => (
                      <li key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                        <div className="min-w-0">
                          <span className="font-medium">{l.title}</span>
                          {l.task_ref && <span className="ml-1.5"><Tag>Task {l.task_ref}</Tag></span>}
                          <span className="ml-2 text-slate-500 tabular-nums">{l.done_at}</span>
                          {l.url && <a href={l.url} target="_blank" rel="noreferrer" className="ml-2 text-indigo-600 hover:underline dark:text-indigo-300">Link ↗</a>}
                        </div>
                        <button type="button" title="Xoá" onClick={async () => { await api.deleteProgressLab(l.id); toast('Đã xoá Lab', 'info'); reload() }}
                          className="text-slate-400 hover:text-rose-600">✕</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Panel>

            <Panel title={`Xu hướng điểm thi thử · ${activeTrack.title_vi}`}
              action={<Button size="sm" onClick={() => setScoreOpen(true)}><Plus className="h-3.5 w-3.5" /> Nhập điểm ngoài</Button>}>
              {activeTrack.mock_trend.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Chưa có lượt chế độ <b>Thi thử</b> nào cho {activeTrack.title_vi}
                  {activeTrack.practice_count > 0 ? ` (đã làm ${activeTrack.practice_count} lượt Luyện tập)` : ''}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-left text-slate-500">
                      <tr><th className="py-1">Ngày</th><th>Lượt thi</th><th className="text-right">Đúng %</th><th className="text-right">Ước lượng</th><th className="text-right">Ngưỡng</th></tr>
                    </thead>
                    <tbody>
                      {[...activeTrack.mock_trend].reverse().map(m => (
                        <tr key={m.attempt_id} className="border-t border-slate-100 dark:border-slate-800">
                          <td className="py-1.5 pr-2 tabular-nums">{dm(m.submitted_at)}</td>
                          <td className="pr-2"><a href={attemptHref(activeTrack, m.attempt_id)} className="text-indigo-600 hover:underline dark:text-indigo-300">{m.title}</a></td>
                          <td className="text-right tabular-nums">{m.accuracy != null ? `${m.accuracy}%` : '—'}</td>
                          <td className="text-right tabular-nums">{fmtReadiness(m.readiness)}</td>
                          <td className="text-right">
                            {m.readiness?.likely_pass === true ? <Tag tone="emerald">Đạt</Tag>
                              : m.readiness?.likely_pass === false ? <Tag tone="rose">Chưa</Tag> : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <h3 className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Điểm thi bên ngoài / Skill Builder / Thi thật ({activeTrack.external_scores.length})
                </h3>
                {activeTrack.external_scores.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có điểm bên ngoài nào được lưu.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {activeTrack.external_scores.map(sc => (
                      <li key={sc.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                        <span>
                          <b className="tabular-nums">{sc.date}</b> · {SCORE_KIND[sc.kind]} · <b className="tabular-nums">{sc.score}/{sc.max_score}</b>
                          {sc.passed !== null && <span className="ml-1.5"><Tag tone={sc.passed ? 'emerald' : 'rose'}>{sc.passed ? 'Đỗ' : 'Chưa đỗ'}</Tag></span>}
                          {sc.note && <span className="ml-1 text-slate-500">— {sc.note}</span>}
                        </span>
                        <button type="button" title="Xoá" onClick={async () => { await api.deleteProgressScore(sc.id); toast('Đã xoá điểm', 'info'); reload() }}
                          className="text-slate-400 hover:text-rose-600">✕</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* TAB 3: WEEKLY REVIEW */}
      {tab === 'review' && (
        <WeeklyReviewPanel thisWeek={ov.this_week} initial={ov.review} onSaved={reload} />
      )}

      {/* TAB 4: EXPORT */}
      {tab === 'export' && (
        <Panel title="Xuất dữ liệu (Export JSON / CSV theo spec quản lý cá nhân)">
          <p className="mb-4 text-sm text-slate-500">
            Tên entity chuẩn: <code>StudySession</code>, <code>ExamAttempt</code>, <code>Certification</code>, <code>Review</code>.
            File CSV có UTF-8 BOM để mở thẳng bằng Excel.
          </p>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href={api.progressExportUrl('json')} download
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-emerald-500">
              <Download className="h-4 w-4" /> Tải toàn bộ (JSON)
            </a>
            {ENTITIES.map(([ent, lbl]) => (
              <a key={ent} href={api.progressExportUrl('csv', ent)} download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700">
                <Download className="h-3.5 w-3.5" /> CSV · {lbl} ({ent})
              </a>
            ))}
          </div>
        </Panel>
      )}

      {/* MODALS */}
      <Modal open={sessionOpen} onClose={() => setSessionOpen(false)} title="Ghi phiên học ngoài app">
        <form onSubmit={addSession} className="space-y-3 text-sm">
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Môn / Track</span>
            <select value={sTrack} onChange={e => setSTrack(e.target.value as TrackId)} className={INPUT}>
              {ov.tracks.map(t => <option key={t.track} value={t.track}>{t.title_vi}</option>)}
            </select></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Ngày</span>
              <input type="date" required max={ov.today} value={sDate} onChange={e => setSDate(e.target.value)} className={INPUT} /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Số phút</span>
              <input type="number" required min={1} max={1440} value={sMin} onChange={e => setSMin(e.target.value)} className={INPUT} /></label>
          </div>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Hình thức</span>
            <select value={sKind} onChange={e => setSKind(e.target.value as StudyKind)} className={INPUT}>
              {(Object.keys(KIND_LABEL) as StudyKind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Ghi chú (tuỳ chọn)</span>
            <input value={sNote} onChange={e => setSNote(e.target.value)} className={INPUT} placeholder="Udemy bài Lambda, đọc docs IAM..." /></label>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setSessionOpen(false)}>Huỷ</Button>
            <Button type="submit" kind="primary" disabled={busy}>Lưu phiên học</Button>
          </div>
        </form>
      </Modal>

      <Modal open={labOpen} onClose={() => setLabOpen(false)} title={`Thêm minh chứng Lab · ${activeTrack.title_vi}`}>
        <form onSubmit={addLab} className="space-y-3 text-sm">
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Tên lab / sản phẩm</span>
            <input required value={lTitle} onChange={e => setLTitle(e.target.value)} className={INPUT} placeholder="vd: Spring Boot + ECS + RDS" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Task / bài</span>
              <input value={lRef} onChange={e => setLRef(e.target.value)} className={INPUT} placeholder="vd: 1.2" /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Ngày hoàn thành</span>
              <input type="date" required value={lDate} onChange={e => setLDate(e.target.value)} className={INPUT} /></label>
          </div>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">URL repo / ghi chú (tuỳ chọn)</span>
            <input type="url" value={lUrl} onChange={e => setLUrl(e.target.value)} className={INPUT} placeholder="https://..." /></label>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setLabOpen(false)}>Huỷ</Button>
            <Button type="submit" kind="primary" disabled={busy}>Lưu minh chứng</Button>
          </div>
        </form>
      </Modal>

      <Modal open={scoreOpen} onClose={() => setScoreOpen(false)} title={`Nhập điểm thi ngoài · ${activeTrack.title_vi}`}>
        <form onSubmit={addScore} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Loại điểm</span>
              <select value={scKind} onChange={e => setScKind(e.target.value as ProgressScore['kind'])} className={INPUT}>
                {(Object.keys(SCORE_KIND) as ProgressScore['kind'][]).map(k => <option key={k} value={k}>{SCORE_KIND[k]}</option>)}
              </select></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Ngày thi</span>
              <input type="date" required value={scDate} onChange={e => setScDate(e.target.value)} className={INPUT} /></label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Điểm đạt</span>
              <input type="number" step="0.5" min={0} required value={scScore} onChange={e => setScScore(e.target.value)} className={INPUT} /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Điểm tối đa</span>
              <input type="number" step="0.5" min={1} required value={scMax} onChange={e => setScMax(e.target.value)} className={INPUT} /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Kết quả</span>
              <select value={scPassed} onChange={e => setScPassed(e.target.value as '' | '1' | '0')} className={INPUT}>
                <option value="">Chưa rõ</option>
                <option value="1">Đạt / Đỗ</option>
                <option value="0">Chưa đạt</option>
              </select></label>
          </div>
          <label className="block"><span className="mb-1 block text-xs text-slate-500">Ghi chú</span>
            <input value={scNote} onChange={e => setScNote(e.target.value)} className={INPUT} placeholder="vd: Skill Builder Official Practice" /></label>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setScoreOpen(false)}>Huỷ</Button>
            <Button type="submit" kind="primary" disabled={busy}>Lưu điểm</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
