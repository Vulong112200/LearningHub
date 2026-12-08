import { useCallback, useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { api, type CertCard, type CertDomain } from '../../api'
import { ErrorBox, StatusBadge, Tag, fmtSrsGap, previewSrsIntervals, readPref, useCertTrack, writePref } from '../../ui'
import { CRAM_RATINGS, FlashcardEmpty, FlashcardShell, SRS_RATINGS } from '../../components/FlashcardShell'

const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)
type Mode = 'srs' | 'intensive' | 'cram'
const MODE_LABEL = { srs: 'Theo lịch SRS', intensive: 'SRS cấp tốc', cram: 'Ôn tổng hợp' } as const
const INPUT = 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800'

export default function CertFlashcards() {
  const [track] = useCertTrack()
  const [trackTitle, setTrackTitle] = useState('')
  const [domains, setDomains] = useState<CertDomain[]>([])
  const [examDate, setExamDate] = useState<string | null>(null)
  const [section, setSection] = useState(() => hashParam('section') ?? '')
  const [unit, setUnit] = useState(() => hashParam('unit') ?? '')
  const [mode, setMode] = useState<Mode>(() => readPref(`cert.${track}.srs.mode`, readPref('cert.srs.mode', 'srs')))
  const [newLimit, setNewLimit] = useState<number>(() => readPref(`cert.${track}.srs.newLimit`, readPref('cert.srs.newLimit', 20)))
  const [shuffle, setShuffle] = useState<boolean>(() => readPref(`cert.${track}.srs.shuffle`, readPref('cert.srs.shuffle', false)))
  const [cramSource, setCramSource] = useState<string>('all')
  const [showVi, setShowVi] = useState<boolean>(() => readPref('cert.showVi', true))
  const [queue, setQueue] = useState<CertCard[] | null>(null)
  const [shown, setShown] = useState(false)
  const [done, setDone] = useState(0)
  const [forgot, setForgot] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)

  const cram = mode === 'cram'
  const intensive = mode === 'intensive'
  const ratings = cram ? CRAM_RATINGS : SRS_RATINGS

  useEffect(() => {
    setSection(''); setUnit(hashParam('unit') ?? '')
    api.certOverview(track).then(o => {
      setDomains(o.domains)
      setExamDate(o.track.exam_date)
      setTrackTitle(o.track.short_code ?? o.track.title_vi)
    }).catch(setErr)
  }, [track])

  const load = useCallback(() => {
    setQueue(null); setShown(false); setDone(0); setForgot(0)
    const p = { section: section || undefined, unit: unit || undefined }
    const req = cram
      ? api.certCardsCram(track, { ...p, source: cramSource, n: 50 })
      : api.certCardsDue(track, { ...p, new_limit: newLimit, shuffle: shuffle ? 'true' : undefined, intensive: intensive ? 'true' : undefined })
    req.then(setQueue).catch(setErr)
  }, [track, section, unit, cram, intensive, newLimit, shuffle, cramSource])
  useEffect(() => { load() }, [load])

  const card = queue?.[0]
  const answer = useCallback(async (rating: string) => {
    if (!card || busy) return
    setBusy(true)
    try {
      const updated = cram && rating !== 'again' && card.status !== 'new'
        ? (await api.recalled(card.card_id), {} as Partial<CertCard>)
        : await api.answer(card.card_id, rating, intensive)
      setDone(n => n + 1)
      if (rating === 'again') setForgot(n => n + 1)
      const soon = updated.due_at != null && new Date(updated.due_at).getTime() - Date.now() < 20 * 60e3
      setQueue(q => (q ? [...q.slice(1), ...(soon ? [{ ...card, ...updated }] : [])] : q))
      setShown(false)
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }, [card, busy, cram, intensive])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (['SELECT', 'INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setShown(true) }
      const r = ratings.find(x => x.key === e.key)
      if (r && shown) answer(r.id)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [shown, answer, ratings])

  if (err) return <ErrorBox error={err} />
  const tasks = domains.flatMap(d => (!section || d.key === section) ? d.tasks : [])
  const secObj = domains.find(d => d.key === section)

  return (
    <FlashcardShell
      title={`Flashcard SRS · ${trackTitle || track}`}
      accent="amber"
      summaryPills={[
        MODE_LABEL[mode],
        secObj ? `D${secObj.number}` : 'Tất cả Domain',
        unit ? `Task ${unit}` : '',
        showVi ? 'Song ngữ EN + VI' : 'Chỉ EN',
      ]}
      topRight={
        <button type="button" onClick={() => { const n = !showVi; setShowVi(n); writePref('cert.showVi', n) }}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {showVi ? 'EN + VI' : 'Chỉ EN'}
        </button>
      }
      loading={queue === null}
      remaining={queue?.length ?? 0}
      done={done}
      forgot={forgot}
      cram={cram}
      shown={shown}
      onShow={() => setShown(true)}
      onRate={answer}
      busy={busy}
      intervals={card ? previewSrsIntervals(card, intensive, examDate) : undefined}
      cardMetaLeft={card && (
        <>
          <Tag tone="amber">Task {card.unit}</Tag>
          {card.skill_id && <Tag>Skill {card.skill_id}</Tag>}
          <StatusBadge status={card.verification_status} />
        </>
      )}
      cardMetaRight={card && (
        <span className="tabular-nums">{card.status === 'new' ? 'Thẻ mới' : `Khoảng hiện tại: ${fmtSrsGap(card.interval_days)}`}</span>
      )}
      front={card && (
        <div className="max-w-xl">
          <p className="text-lg font-semibold leading-relaxed text-slate-900 sm:text-xl dark:text-slate-50">{card.front_en}</p>
          {showVi && <p className="mt-2.5 text-sm leading-relaxed text-slate-500">{card.front_vi}</p>}
        </div>
      )}
      back={card && (
        <div className="space-y-3 text-left">
          <p className="text-base leading-relaxed text-slate-800 dark:text-slate-100">{card.back_en}</p>
          {showVi && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{card.back_vi}</p>}
          {card.references?.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              {card.references.map(r => (
                <a key={r.url} href={r.url} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline dark:text-amber-300">
                  <ExternalLink className="h-3 w-3" /> {r.title}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      filters={
        <>
          <select aria-label="Chế độ ôn" value={mode} className={INPUT}
            onChange={e => { const v = e.target.value as Mode; setMode(v); writePref(`cert.${track}.srs.mode`, v) }}>
            <option value="srs">Theo lịch SRS</option>
            <option value="intensive">SRS cấp tốc</option>
            <option value="cram">Ôn tổng hợp</option>
          </select>
          <select aria-label="Domain" value={section} onChange={e => { setSection(e.target.value); setUnit('') }} className={INPUT}>
            <option value="">Tất cả Domain</option>
            {domains.map(d => <option key={d.key} value={d.key}>D{d.number}: {d.title.vi}</option>)}
          </select>
          <select aria-label="Task" value={unit} onChange={e => setUnit(e.target.value)} className={INPUT}>
            <option value="">Tất cả Task</option>
            {tasks.map(t => <option key={t.id} value={t.id}>Task {t.id}</option>)}
          </select>
          {cram ? (
            <select aria-label="Nguồn thẻ" value={cramSource} onChange={e => setCramSource(e.target.value)} className={INPUT}>
              <option value="all">Tất cả thẻ</option>
              <option value="studied">Đã học</option>
              <option value="weak">Hay quên</option>
            </select>
          ) : (
            <>
              <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">Thẻ mới/ngày
                <input type="number" min={0} max={500} value={newLimit}
                  onChange={e => { const v = Math.max(0, Math.min(500, Number(e.target.value) || 0)); setNewLimit(v); writePref(`cert.${track}.srs.newLimit`, v) }}
                  className={`${INPUT} w-16`} />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={shuffle} onChange={e => { setShuffle(e.target.checked); writePref(`cert.${track}.srs.shuffle`, e.target.checked) }} />
                Xáo trộn
              </label>
            </>
          )}
        </>
      }
      emptyState={queue !== null && !card ? (
        <FlashcardEmpty
          title={done ? `Hoàn thành phiên ôn ${trackTitle || track}!` : 'Chưa có thẻ đến hạn'}
          message={done
            ? `Bạn đã ôn ${done} thẻ (quên ${forgot}).`
            : 'Hiện chưa có thẻ SRS nào đến hạn cho bộ lọc này.'}
          onReload={load}
          reloadLabel="Tải lại hàng đợi"
          extra={
            <a href="#/cert/overview" className="inline-flex items-center rounded-xl border border-slate-300 px-3.5 py-1.5 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              Xem Exam Guide
            </a>
          }
        />
      ) : undefined}
    />
  )
}
