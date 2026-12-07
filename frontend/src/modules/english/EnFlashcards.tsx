import { useCallback, useEffect, useState } from 'react'
import { api, type EnCard } from '../../api'
import { Button, ErrorBox, Loading, Panel, StatusBadge, Tag, readPref, writePref } from '../../ui'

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
const TOPICS = [
  ['', 'Tất cả chủ đề'],
  ['work', 'Work & IT (Công việc)'],
  ['education', 'Education & Learning (Giáo dục)'],
  ['technology', 'Technology & Digital (Công nghệ)'],
  ['environment', 'Environment & Society (Môi trường & Xã hội)'],
  ['health', 'Health & Lifestyle (Sức khoẻ & Đời sống)'],
  ['travel', 'Travel & Culture (Du lịch & Văn hoá)'],
  ['communication', 'Communication & Connectors (Từ nối Viết/Nói)'],
  ['daily_life', 'Daily Life & Services (Sinh hoạt)'],
] as const
type Mode = 'srs' | 'intensive' | 'cram'

function speakEn(text: string) {
  try {
    if (typeof speechSynthesis === 'undefined') return
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-US'
    u.rate = 0.95
    speechSynthesis.speak(u)
  } catch { /* ignore */ }
}

export default function EnFlashcards() {
  const [topic, setTopic] = useState('')
  const [mode, setMode] = useState<Mode>(() => readPref('en.srs.mode', 'srs'))
  const [newLimit, setNewLimit] = useState<number>(() => readPref('en.srs.newLimit', 20))
  const [shuffle, setShuffle] = useState<boolean>(() => readPref('en.srs.shuffle', false))
  const [cramSource, setCramSource] = useState<string>('all')
  const [queue, setQueue] = useState<EnCard[] | null>(null)
  const [shown, setShown] = useState(false)
  const [done, setDone] = useState(0)
  const [forgot, setForgot] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)

  const cram = mode === 'cram'
  const intensive = mode === 'intensive'
  const ratings = cram ? CRAM_RATINGS : RATINGS

  const load = useCallback(() => {
    setQueue(null); setShown(false); setDone(0); setForgot(0)
    const req = cram
      ? api.enCardsCram({ topic: topic || undefined, source: cramSource, n: 50 })
      : api.enCardsDue({
          topic: topic || undefined, new_limit: newLimit,
          shuffle: shuffle ? 'true' : undefined, intensive: intensive ? 'true' : undefined,
        })
    req.then(setQueue).catch(setErr)
  }, [topic, cram, intensive, newLimit, shuffle, cramSource])
  useEffect(() => { load() }, [load])

  const card = queue?.[0]
  const answer = useCallback(async (rating: string) => {
    if (!card || busy) return
    setBusy(true)
    try {
      const updated = cram && rating !== 'again' && card.status !== 'new'
        ? (await api.recalled(card.card_id), {} as Partial<EnCard>)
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

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Từ vựng CEFR-B1 · SRS (VSTEP)</h1>
        <select aria-label="Chế độ ôn" value={mode}
          onChange={e => { const v = e.target.value as Mode; setMode(v); writePref('en.srs.mode', v) }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
          <option value="srs">Theo lịch SRS</option>
          <option value="intensive">SRS cấp tốc</option>
          <option value="cram">Ôn tổng hợp</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select aria-label="Chủ đề" value={topic} onChange={e => setTopic(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
          {TOPICS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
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
                onChange={e => { const v = Math.max(0, Math.min(500, Number(e.target.value) || 0)); setNewLimit(v); writePref('en.srs.newLimit', v) }}
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800" />
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={shuffle} onChange={e => { setShuffle(e.target.checked); writePref('en.srs.shuffle', e.target.checked) }} />
              Xáo trộn
            </label>
          </>
        )}
      </div>

      {queue === null ? <Loading /> : !card ? (
        <Panel title={done ? 'Hoàn thành phiên ôn' : 'Chưa có thẻ đến hạn'}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {done ? `Bạn đã ôn ${done} thẻ (quên ${forgot}).` : 'Hiện chưa có thẻ từ vựng B1 nào đến hạn trong bộ lọc này.'}
          </p>
          <div className="mt-3 flex gap-2">
            <Button onClick={load}>Tải lại hàng đợi</Button>
            <a href="#/en/overview" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              Tổng quan VSTEP
            </a>
          </div>
        </Panel>
      ) : (
        <Panel title={
          <span className="flex flex-wrap items-center gap-2">
            <Tag tone="indigo">{card.unit}</Tag>
            {card.pos && <Tag>{card.pos}</Tag>}
            {card.source && <Tag>{card.source}</Tag>}
            <StatusBadge status={card.verification_status} />
          </span>
        } action={<span className="text-xs tabular-nums text-slate-500">Còn {queue.length} · Đã ôn {done}</span>}>
          <div className="py-6 text-center">
            <div className="flex items-center justify-center gap-2">
              <span className="text-2xl font-bold">{card.front_en}</span>
              <button type="button" onClick={() => speakEn(card.front_en)}
                className="rounded-md px-1.5 py-0.5 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Phát âm tiếng Anh bằng giọng máy trình duyệt">
                🔊 <span className="text-[10px]">giọng máy</span>
              </button>
            </div>
            {card.ipa && <p className="mt-1 font-mono text-sm text-slate-500">{card.ipa}</p>}
          </div>

          {!shown ? (
            <div className="text-center">
              <Button kind="primary" onClick={() => setShown(true)}>Hiện nghĩa & ví dụ (Space)</Button>
            </div>
          ) : (
            <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <p className="text-lg font-semibold text-indigo-700 dark:text-indigo-300">{card.front_vi}</p>
                <p className="mt-1 text-sm leading-relaxed">{card.back_en}</p>
                <p className="mt-0.5 text-xs text-slate-500">{card.back_vi}</p>
              </div>
              {card.example_en && (
                <div className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{card.example_en}</span>
                    <button type="button" onClick={() => speakEn(card.example_en!)} className="text-xs text-slate-500 hover:underline">🔊 đọc câu</button>
                  </div>
                  {card.example_vi && <p className="mt-1 text-xs text-slate-500">{card.example_vi}</p>}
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
