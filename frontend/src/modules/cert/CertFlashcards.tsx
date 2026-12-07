import { useCallback, useEffect, useState } from 'react'
import { api, type CertCard, type CertDomain } from '../../api'
import { Button, ErrorBox, Loading, Panel, StatusBadge, Tag, readPref, writePref } from '../../ui'

const TRACK = 'AWS_DVA_C03' as const
const RATINGS = [
  { id: 'again', label: 'Lại', key: '1', cls: 'bg-rose-600 hover:bg-rose-500' },
  { id: 'hard', label: 'Khó', key: '2', cls: 'bg-amber-600 hover:bg-amber-500' },
  { id: 'good', label: 'Được', key: '3', cls: 'bg-emerald-600 hover:bg-emerald-500' },
  { id: 'easy', label: 'Dễ', key: '4', cls: 'bg-sky-600 hover:bg-sky-500' },
] as const
const CRAM_RATINGS = [
  { id: 'again', label: 'Quên', key: '1', cls: 'bg-rose-600 hover:bg-rose-500' },
  { id: 'good', label: 'Nhớ', key: '3', cls: 'bg-emerald-600 hover:bg-emerald-500' },
] as const
const hashParam = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k)
type Mode = 'srs' | 'intensive' | 'cram'

export default function CertFlashcards() {
  const [domains, setDomains] = useState<CertDomain[]>([])
  const [section, setSection] = useState(() => hashParam('section') ?? '')
  const [unit, setUnit] = useState(() => hashParam('unit') ?? '')
  const [mode, setMode] = useState<Mode>(() => readPref('cert.srs.mode', 'srs'))
  const [newLimit, setNewLimit] = useState<number>(() => readPref('cert.srs.newLimit', 20))
  const [shuffle, setShuffle] = useState<boolean>(() => readPref('cert.srs.shuffle', false))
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
  const ratings = cram ? CRAM_RATINGS : RATINGS

  useEffect(() => {
    api.certOverview(TRACK).then(o => setDomains(o.domains)).catch(setErr)
  }, [])

  const load = useCallback(() => {
    setQueue(null); setShown(false); setDone(0); setForgot(0)
    const p = { section: section || undefined, unit: unit || undefined }
    const req = cram
      ? api.certCardsCram(TRACK, { ...p, source: cramSource, n: 50 })
      : api.certCardsDue(TRACK, { ...p, new_limit: newLimit, shuffle: shuffle ? 'true' : undefined, intensive: intensive ? 'true' : undefined })
    req.then(setQueue).catch(setErr)
  }, [section, unit, cram, intensive, newLimit, shuffle, cramSource])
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
      if (['SELECT', 'INPUT'].includes((e.target as HTMLElement)?.tagName)) return
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setShown(true) }
      const r = ratings.find(x => x.key === e.key)
      if (r && shown) answer(r.id)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [shown, answer, ratings])

  if (err) return <ErrorBox error={err} />
  const tasks = domains.flatMap(d => (!section || d.key === section) ? d.tasks : [])

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Flashcard SRS · AWS DVA-C03</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => { const n = !showVi; setShowVi(n); writePref('cert.showVi', n) }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800">
            {showVi ? 'Song ngữ EN + VI' : 'Chỉ EN'}
          </button>
          <select aria-label="Chế độ ôn" value={mode}
            onChange={e => { const v = e.target.value as Mode; setMode(v); writePref('cert.srs.mode', v) }}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
            <option value="srs">Theo lịch SRS</option>
            <option value="intensive">SRS cấp tốc</option>
            <option value="cram">Ôn tổng hợp</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select aria-label="Domain" value={section} onChange={e => { setSection(e.target.value); setUnit('') }}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
          <option value="">Tất cả Domain</option>
          {domains.map(d => <option key={d.key} value={d.key}>D{d.number}: {d.title.vi}</option>)}
        </select>
        <select aria-label="Task" value={unit} onChange={e => setUnit(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
          <option value="">Tất cả Task</option>
          {tasks.map(t => <option key={t.id} value={t.id}>Task {t.id}</option>)}
        </select>
        {cram ? (
          <select aria-label="Nguồn thẻ" value={cramSource} onChange={e => setCramSource(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
            <option value="all">Tất cả thẻ</option>
            <option value="studied">Đã học</option>
            <option value="weak">Hay quên</option>
          </select>
        ) : (
          <>
            <label className="flex items-center gap-1">Thẻ mới/ngày
              <input type="number" min={0} max={500} value={newLimit}
                onChange={e => { const v = Math.max(0, Math.min(500, Number(e.target.value) || 0)); setNewLimit(v); writePref('cert.srs.newLimit', v) }}
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800" />
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={shuffle} onChange={e => { setShuffle(e.target.checked); writePref('cert.srs.shuffle', e.target.checked) }} />
              Xáo trộn
            </label>
          </>
        )}
      </div>

      {queue === null ? <Loading /> : !card ? (
        <Panel title={done ? 'Hoàn thành phiên ôn' : 'Chưa có thẻ đến hạn'}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {done
              ? `Bạn đã ôn ${done} thẻ (quên ${forgot}).`
              : 'Hiện chưa có thẻ SRS nào đến hạn hoặc chưa nhập file flashcards JSON cho AWS DVA-C03.'}
          </p>
          <div className="mt-3 flex gap-2">
            <Button onClick={load}>Tải lại hàng đợi</Button>
            <a href="#/cert/overview" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              Xem Exam Guide
            </a>
          </div>
        </Panel>
      ) : (
        <Panel title={
          <span className="flex flex-wrap items-center gap-2">
            <Tag tone="indigo">Task {card.unit}</Tag>
            {card.skill_id && <Tag>Skill {card.skill_id}</Tag>}
            <StatusBadge status={card.verification_status} />
          </span>
        } action={<span className="text-xs tabular-nums text-slate-500">Còn {queue.length} · Đã ôn {done}</span>}>
          <div className="py-6 text-center">
            <p className="text-lg font-semibold leading-relaxed">{card.front_en}</p>
            {showVi && <p className="mt-2 text-sm text-slate-500">{card.front_vi}</p>}
          </div>

          {!shown ? (
            <div className="text-center">
              <Button kind="primary" onClick={() => setShown(true)}>Hiện đáp án (Space)</Button>
            </div>
          ) : (
            <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <p className="text-base leading-relaxed">{card.back_en}</p>
                {showVi && <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{card.back_vi}</p>}
              </div>
              {card.references?.length > 0 && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {card.references.map(r => (
                    <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-300">
                      ↗ {r.title}
                    </a>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ratings.map(r => (
                  <button key={r.id} type="button" disabled={busy} onClick={() => answer(r.id)}
                    className={`rounded-lg px-3 py-2 text-sm font-medium text-white transition-colors disabled:opacity-50 ${r.cls}`}>
                    {r.label} <span className="text-xs opacity-75">({r.key})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
