import { useCallback, useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { api, type EnCard } from '../../api'
import { ErrorBox, StatusBadge, Tag, fmtSrsGap, previewSrsIntervals, readPref, writePref } from '../../ui'
import { CRAM_RATINGS, FlashcardEmpty, FlashcardShell, SRS_RATINGS } from '../../components/FlashcardShell'

const TOPICS = [
  ['', 'Tất cả chủ đề'],
  ['business_toeic', 'B2 · Business & TOEIC (Công sở)'],
  ['writing_connectors', 'B2 · Writing Connectors (Từ nối & Mở/Kết bài)'],
  ['speaking_phrases', 'B2 · Speaking Phrases (Khung nói & Fillers)'],
  ['academic_b2', 'B2 · Academic & Paraphrase (VSTEP)'],
  ['phrasal_verbs', 'B2 · Phrasal Verbs (Cụm động từ hay thi)'],
  ['collocations_b2', 'B2 · Collocations (Cụm ăn điểm B2)'],
  ['work', 'B1 · Work & IT (Công việc)'],
  ['education', 'B1 · Education & Learning (Giáo dục)'],
  ['technology', 'B1 · Technology & Digital (Công nghệ)'],
  ['environment', 'B1 · Environment & Society (Môi trường)'],
  ['health', 'B1 · Health & Lifestyle (Sức khoẻ)'],
  ['travel', 'B1 · Travel & Culture (Du lịch)'],
  ['communication', 'B1 · Communication (Giao tiếp)'],
  ['daily_life', 'B1 · Daily Life & Services (Sinh hoạt)'],
] as const
type Mode = 'srs' | 'intensive' | 'cram'
const MODE_LABEL = { srs: 'Theo lịch SRS', intensive: 'SRS cấp tốc', cram: 'Ôn tổng hợp' } as const
const INPUT = 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800'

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
  const [level, setLevel] = useState<'' | 'B1' | 'B2'>('')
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
  const ratings = cram ? CRAM_RATINGS : SRS_RATINGS

  const load = useCallback(() => {
    setQueue(null); setShown(false); setDone(0); setForgot(0)
    const req = cram
      ? api.enCardsCram({ topic: topic || undefined, level: level || undefined, source: cramSource, n: 50 })
      : api.enCardsDue({
          topic: topic || undefined, level: level || undefined, new_limit: newLimit,
          shuffle: shuffle ? 'true' : undefined, intensive: intensive ? 'true' : undefined,
        })
    req.then(setQueue).catch(setErr)
  }, [topic, level, cram, intensive, newLimit, shuffle, cramSource])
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
  const topicLabel = TOPICS.find(([k]) => k === topic)?.[1] ?? 'Tất cả chủ đề'

  return (
    <FlashcardShell
      title="Từ vựng CEFR B1–B2 · SRS (VSTEP & TOEIC)"
      accent="teal"
      summaryPills={[MODE_LABEL[mode], level || 'B1 + B2', topicLabel]}
      loading={queue === null}
      remaining={queue?.length ?? 0}
      done={done}
      forgot={forgot}
      cram={cram}
      shown={shown}
      onShow={() => setShown(true)}
      onRate={answer}
      busy={busy}
      intervals={card ? previewSrsIntervals(card, intensive) : undefined}
      cardMetaLeft={card && (
        <>
          <Tag tone={card.level === 'B2' ? 'indigo' : 'teal'}>{card.level ?? 'B1'}</Tag>
          <Tag tone="teal">{card.unit}</Tag>
          {card.pos && <Tag>{card.pos}</Tag>}
          {card.source && <Tag>{card.source}</Tag>}
          <StatusBadge status={card.verification_status} />
        </>
      )}
      cardMetaRight={card && (
        <span className="tabular-nums">{card.status === 'new' ? 'Thẻ mới' : `Khoảng hiện tại: ${fmtSrsGap(card.interval_days)}`}</span>
      )}
      front={card && (
        <div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{card.front_en}</span>
            <button type="button" onClick={() => speakEn(card.front_en)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              title="Phát âm tiếng Anh bằng giọng máy trình duyệt">
              <Volume2 className="h-4 w-4" />
              <span className="text-[10px]">giọng máy</span>
            </button>
          </div>
          {card.ipa && <p className="mt-1.5 font-mono text-sm text-slate-500">{card.ipa}</p>}
        </div>
      )}
      back={card && (
        <div className="space-y-3 text-left">
          <div>
            <p className="text-lg font-semibold text-teal-700 dark:text-teal-300">{card.front_vi}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{card.back_en}</p>
            <p className="mt-0.5 text-xs text-slate-500">{card.back_vi}</p>
          </div>
          {card.example_en && (
            <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium text-slate-800 dark:text-slate-100">{card.example_en}</span>
                <button type="button" onClick={() => speakEn(card.example_en!)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700">
                  <Volume2 className="h-3.5 w-3.5" /> đọc
                </button>
              </div>
              {card.example_vi && <p className="mt-1 text-xs text-slate-500">{card.example_vi}</p>}
            </div>
          )}
        </div>
      )}
      filters={
        <>
          <select aria-label="Chế độ ôn" value={mode} className={INPUT}
            onChange={e => { const v = e.target.value as Mode; setMode(v); writePref('en.srs.mode', v) }}>
            <option value="srs">Theo lịch SRS</option>
            <option value="intensive">SRS cấp tốc</option>
            <option value="cram">Ôn tổng hợp</option>
          </select>
          <select aria-label="Cấp độ" value={level} onChange={e => setLevel(e.target.value as '' | 'B1' | 'B2')} className={INPUT}>
            <option value="">Cấp độ: B1 + B2</option>
            <option value="B2">Chỉ B2 (240 thẻ nâng cao)</option>
            <option value="B1">Chỉ B1 (160 thẻ nền)</option>
          </select>
          <select aria-label="Chủ đề" value={topic} onChange={e => setTopic(e.target.value)} className={INPUT}>
            {TOPICS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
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
                  onChange={e => { const v = Math.max(0, Math.min(500, Number(e.target.value) || 0)); setNewLimit(v); writePref('en.srs.newLimit', v) }}
                  className={`${INPUT} w-16`} />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={shuffle} onChange={e => { setShuffle(e.target.checked); writePref('en.srs.shuffle', e.target.checked) }} />
                Xáo trộn
              </label>
            </>
          )}
        </>
      }
      emptyState={queue !== null && !card ? (
        <FlashcardEmpty
          title={done ? 'Hoàn thành phiên ôn Tiếng Anh B1–B2!' : 'Chưa có thẻ đến hạn'}
          message={done ? `Bạn đã ôn ${done} thẻ (quên ${forgot}).` : 'Hiện chưa có thẻ từ vựng nào đến hạn trong bộ lọc này.'}
          onReload={load}
          reloadLabel="Tải lại hàng đợi"
          extra={
            <a href="#/en/overview" className="inline-flex items-center rounded-xl border border-slate-300 px-3.5 py-1.5 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              Tổng quan B2
            </a>
          }
        />
      ) : undefined}
    />
  )
}
