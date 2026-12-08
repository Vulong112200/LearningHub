import { useCallback, useEffect, useState } from 'react'
import { api, type Card, type SrsEntity } from '../api'
import { ErrorBox, SpeakButton, StatusBadge, Tag, fmtSrsGap, jaTrack, previewSrsIntervals, readPref, useJaLevel, writePref } from '../ui'
import { CRAM_RATINGS, FlashcardEmpty, FlashcardShell, SRS_RATINGS } from '../components/FlashcardShell'

const CRAM_SOURCES = [['studied', 'Từ đã học'], ['weak', 'Từ hay quên'], ['all', 'Tất cả']] as const
const ENTITIES: [SrsEntity, string][] = [['vocabulary', 'Từ vựng'], ['grammar', 'Ngữ pháp'], ['kanji', 'Kanji'], ['number', 'Số đếm']]
const MODE_LABEL = { srs: 'Theo lịch SRS', intensive: 'SRS cấp tốc', cram: 'Ôn tổng hợp' } as const

function shuffled<T>(a: T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] }
  return b
}
const numOrNull = (v: string) => (v === '' ? null : Math.max(1, Number(v) || 1))
type Mode = 'srs' | 'intensive' | 'cram'
const daysUntil = (iso: string) => Math.ceil((new Date(`${iso}T00:00`).getTime() - Date.now()) / 86400e3)
const hashEntity = () => {
  const e = new URLSearchParams(location.hash.split('?')[1] ?? '').get('entity')
  return ENTITIES.some(([k]) => k === e) ? (e as SrsEntity) : null
}

const INPUT = 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800'

export default function Flashcards() {
  const [jaLevel] = useJaLevel()
  const track = jaTrack(jaLevel)
  const [entity, setEntity] = useState<SrsEntity>(() => hashEntity() ?? readPref('srs.entity', 'vocabulary'))
  const [vocabDirection, setDirection] = useState<'jp_vi' | 'vi_jp'>(() => readPref('srs.direction', 'jp_vi'))
  const direction = entity === 'vocabulary' ? vocabDirection : 'jp_vi'
  const [newLimit, setNewLimit] = useState<number>(() => readPref('srs.newLimit', 20))
  const [mode, setMode] = useState<Mode>(() => readPref('srs.mode', 'srs'))
  const [examDate, setExamDate] = useState<string | null>(null)
  const [lessonFrom, setLessonFrom] = useState<number | null>(() => readPref('srs.lessonFrom', null))
  const [lessonTo, setLessonTo] = useState<number | null>(() => readPref('srs.lessonTo', null))
  const [shuffle, setShuffle] = useState<boolean>(() => readPref('srs.shuffle', false))
  const [cramSource, setCramSource] = useState<string>(() => readPref('srs.cramSource', 'studied'))
  const [cramN, setCramN] = useState<number>(() => readPref('srs.cramN', 50))
  const [queue, setQueue] = useState<Card[] | null>(null)
  const [shown, setShown] = useState(false)
  const [done, setDone] = useState(0)
  const [forgot, setForgot] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const cram = mode === 'cram'
  const intensive = mode === 'intensive'
  const ratings = cram ? CRAM_RATINGS : SRS_RATINGS

  useEffect(() => {
    if (jaLevel === 'N4' && entity === 'number') setEntity('vocabulary')
  }, [jaLevel, entity])
  useEffect(() => {
    if (jaLevel === 'N4') {
      api.tracks().then(ts => setExamDate(ts.find(t => t.track === 'JLPT_N4')?.exam_date ?? null)).catch(setErr)
    } else {
      api.settings().then(s => setExamDate(s.exam_date)).catch(setErr)
    }
  }, [jaLevel])

  const load = useCallback(() => {
    setQueue(null); setShown(false); setDone(0); setForgot(0)
    const p = { direction, entity, lesson_from: lessonFrom, lesson_to: lessonTo, track }
    const req = cram ? api.cram({ ...p, source: cramSource, n: cramN })
      : api.due({ ...p, new_limit: newLimit, shuffle: shuffle ? 'true' : undefined, intensive: intensive ? 'true' : undefined })
        .then(q => (shuffle ? shuffled(q) : q))
    req.then(setQueue).catch(setErr)
  }, [direction, newLimit, entity, cram, intensive, lessonFrom, lessonTo, shuffle, cramSource, cramN, track])
  useEffect(() => { load() }, [load])

  const card = queue?.[0]
  const answer = useCallback(async (rating: string) => {
    if (!card || busy) return
    setBusy(true)
    try {
      const updated: Partial<Card> = cram && rating !== 'again' && card.status !== 'new'
        ? (await api.recalled(card.card_id), {}) : await api.answer(card.card_id, rating, intensive)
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
      const r = ratings.find(r => r.key === e.key)
      if (r && shown) answer(r.id)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [shown, answer, ratings])

  if (err) return <ErrorBox error={err} />

  const entityLabel = ENTITIES.find(([k]) => k === entity)?.[1] ?? entity
  const summaryPills = [
    entityLabel,
    entity === 'vocabulary' ? (direction === 'jp_vi' ? 'Nhật → Việt' : 'Việt → Nhật') : '',
    MODE_LABEL[mode],
    lessonFrom || lessonTo ? `Bài ${lessonFrom ?? '1'}–${lessonTo ?? 'cuối'}` : '',
  ]

  const front = card && (
    entity === 'grammar' ? <span className="jp text-3xl font-semibold sm:text-4xl">{card.pattern}</span>
      : entity === 'kanji' ? <span className="jp text-7xl font-semibold sm:text-8xl">{card.kanji}</span>
        : entity === 'number' ? <span><span className="jp block text-5xl font-semibold">{card.jp}</span><span className="mt-2 block text-sm text-slate-500">{card.category_vi}</span></span>
          : direction === 'jp_vi' ? <span className="jp text-5xl font-semibold sm:text-6xl">{card.word}</span>
            : <span className="text-2xl font-medium sm:text-3xl">{card.meaning_vi}</span>
  )

  const back = card && (
    entity === 'grammar' ? (
      <div className="space-y-3 text-left">
        <div className="text-center text-xl font-semibold text-indigo-700 dark:text-indigo-300">{card.meaning_vi}</div>
        {card.grammar_name_vi && <div className="text-center text-sm text-slate-500">{card.grammar_name_vi}</div>}
        <p className="jp rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60"><span className="text-slate-500">Cách dùng: </span>{card.formation}</p>
        {card.examples?.map((x, i) => (
          <div key={i} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            <p className="jp">{x.jp} <SpeakButton text={x.jp} /></p>
            <p className="mt-0.5 text-slate-500">{x.vi}</p>
          </div>
        ))}
        <a href={`#/grammar?id=${card.entity_id}`} className="block text-center text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-300">Xem chi tiết điểm ngữ pháp →</a>
      </div>
    ) : entity === 'kanji' ? (
      <div className="space-y-3 text-center">
        <div className="text-xl">{card.han_viet && <b className="mr-2 uppercase text-indigo-700 dark:text-indigo-300">{card.han_viet}</b>}{card.meaning_vi}</div>
        <div className="jp text-sm text-slate-600 dark:text-slate-300">
          {card.onyomi?.length ? <span className="mr-3">音: {card.onyomi.join('、')}</span> : null}
          {card.kunyomi?.length ? <span>訓: {card.kunyomi.join('、')}</span> : null}
        </div>
        {card.example_words?.length ? (
          <ul className="mx-auto max-w-md space-y-1 rounded-xl bg-slate-50 p-3 text-left text-sm dark:bg-slate-800/60">
            {card.example_words.slice(0, 4).map(w => (
              <li key={w.word}><span className="jp font-medium">{w.word}</span> <span className="jp text-slate-500">({w.reading})</span> {w.meaning_vi}</li>
            ))}
          </ul>
        ) : null}
      </div>
    ) : (
      <div className="space-y-2.5 text-center">
        <div className="jp text-2xl">
          {direction === 'vi_jp' && <span className="mr-2 font-semibold">{card.word}</span>}
          {card.reading} <SpeakButton text={card.reading || card.word || ''} />
        </div>
        <div className="text-sm text-slate-500">{[card.romaji, card.han_viet].filter(Boolean).join(' · ')}</div>
        {direction === 'jp_vi' && <div className="text-xl font-semibold text-indigo-700 dark:text-indigo-300">{card.meaning_vi}</div>}
        {card.alt_readings?.length ? <div className="jp text-xs text-slate-500">Cũng đọc: {card.alt_readings.join('、')}</div> : null}
        {card.note_vi && <div className="text-sm text-amber-700 dark:text-amber-300">{card.note_vi}</div>}
        {card.example_jp && (
          <div className="mx-auto max-w-md rounded-xl bg-slate-50 p-3 text-left text-sm dark:bg-slate-800/60">
            <p className="jp">{card.example_jp}</p>
            {card.example_vi && <p className="mt-0.5 text-slate-500">{card.example_vi}</p>}
          </div>
        )}
      </div>
    )
  )

  return (
    <FlashcardShell
      title={`Ôn tập SRS · JLPT ${jaLevel}`}
      accent="indigo"
      summaryPills={summaryPills}
      loading={!queue}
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
          {card.lesson_number ? <Tag tone="indigo">Bài {card.lesson_number}</Tag> : card.deck ? <Tag>{card.deck}</Tag> : null}
          {card.verification_status !== 'verified' && <StatusBadge status={card.verification_status} />}
        </>
      )}
      cardMetaRight={card && (
        <span className="tabular-nums">{card.status === 'new' ? 'Thẻ mới' : `Khoảng hiện tại: ${fmtSrsGap(card.interval_days)}`}</span>
      )}
      front={front}
      back={back}
      filters={
        <>
          <select aria-label="Loại thẻ" className={INPUT} value={entity}
            onChange={e => { const v = e.target.value as SrsEntity; setEntity(v); writePref('srs.entity', v) }}>
            {ENTITIES.filter(([k]) => jaLevel === 'N5' || k !== 'number').map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {entity === 'vocabulary' && (
            <select aria-label="Chiều ôn" className={INPUT} value={direction}
              onChange={e => { const v = e.target.value as 'jp_vi' | 'vi_jp'; setDirection(v); writePref('srs.direction', v) }}>
              <option value="jp_vi">Nhật → Việt</option>
              <option value="vi_jp">Việt → Nhật</option>
            </select>
          )}
          <select aria-label="Chế độ" className={INPUT} value={mode}
            onChange={e => { const v = e.target.value as Mode; setMode(v); writePref('srs.mode', v) }}>
            <option value="srs">Theo lịch SRS</option>
            <option value="intensive">SRS cấp tốc</option>
            <option value="cram">Ôn tổng hợp</option>
          </select>
          {(entity === 'vocabulary' || entity === 'grammar') && (
            <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">Bài
              <input type="number" min={1} value={lessonFrom ?? ''} placeholder="đầu" aria-label="Từ bài" className={`${INPUT} w-16`}
                onChange={e => { const v = numOrNull(e.target.value); setLessonFrom(v); writePref('srs.lessonFrom', v) }} />–
              <input type="number" min={1} value={lessonTo ?? ''} placeholder="cuối" aria-label="Đến bài" className={`${INPUT} w-16`}
                onChange={e => { const v = numOrNull(e.target.value); setLessonTo(v); writePref('srs.lessonTo', v) }} />
            </label>
          )}
          {cram ? (
            <>
              <select aria-label="Nguồn thẻ" className={INPUT} value={cramSource}
                onChange={e => { setCramSource(e.target.value); writePref('srs.cramSource', e.target.value) }}>
                {CRAM_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">Số thẻ
                <input type="number" min={1} max={500} value={cramN} aria-label="Số thẻ mỗi lượt" className={`${INPUT} w-16`}
                  onChange={e => { const v = Math.max(1, Math.min(500, Number(e.target.value) || 1)); setCramN(v); writePref('srs.cramN', v) }} />
              </label>
            </>
          ) : (
            <>
              <select aria-label="Thứ tự" className={INPUT} value={shuffle ? 'random' : 'lesson'}
                onChange={e => { const v = e.target.value === 'random'; setShuffle(v); writePref('srs.shuffle', v) }}>
                <option value="lesson">Theo bài</option>
                <option value="random">Ngẫu nhiên</option>
              </select>
              <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">Thẻ mới/ngày
                <input type="number" min={0} max={500} value={newLimit} aria-label="Số thẻ mới mỗi ngày" className={`${INPUT} w-16`}
                  onChange={e => { const v = Math.max(0, Math.min(500, Number(e.target.value) || 0)); setNewLimit(v); writePref('srs.newLimit', v) }} />
              </label>
              {intensive && (
                <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">Ngày thi
                  <input type="date" value={examDate ?? ''} aria-label="Ngày thi" className={INPUT}
                    onChange={e => (jaLevel === 'N4'
                      ? api.saveTrack('JLPT_N4', { exam_date: e.target.value || null }).then(t => setExamDate(t.exam_date))
                      : api.saveSettings({ exam_date: e.target.value || null }).then(s => setExamDate(s.exam_date))).catch(setErr)} />
                </label>
              )}
            </>
          )}
        </>
      }
      filterNotice={
        cram ? 'Thẻ chưa học: Quên/Nhớ đều vào lịch SRS. Thẻ đã học: chỉ Quên mới đổi lịch, Nhớ chỉ bỏ khỏi "Từ hay quên".'
          : intensive ? `${examDate && daysUntil(examDate) > 0 ? `Còn ${daysUntil(examDate)} ngày. ` : ''}Lịch nén: 10 phút → 1 → 2 → 4 → 7 ngày, luôn ôn lại trước ngày thi.`
            : undefined
      }
      emptyState={queue && !card ? (
        <FlashcardEmpty
          title={done ? 'Hoàn thành phiên ôn!' : 'Không có thẻ cần ôn'}
          message={cram
            ? (done ? `Xong lượt! Nhớ ${done - forgot} · Quên ${forgot} (thẻ quên đã được đưa lại vào lịch SRS).` : 'Không có thẻ nào khớp bộ lọc. "Từ đã học" chỉ gồm thẻ bạn đã học ở chế độ SRS.')
            : (done ? `Tuyệt vời! Bạn đã ôn ${done} lượt trong phiên này.` : 'Hiện không có thẻ đến hạn và đã hết hạn mức thẻ mới hôm nay.')}
          onReload={load}
          reloadLabel={cram ? 'Lượt mới' : 'Tải lại'}
        />
      ) : undefined}
    />
  )
}
