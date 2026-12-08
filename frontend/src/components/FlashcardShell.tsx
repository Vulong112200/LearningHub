import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button, Tag, type TagTone } from '../ui'

export const SRS_RATINGS = [
  { id: 'again', label: 'Lại', key: '1', cls: 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700' },
  { id: 'hard', label: 'Khó', key: '2', cls: 'bg-amber-600 hover:bg-amber-500 active:bg-amber-700' },
  { id: 'good', label: 'Được', key: '3', cls: 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700' },
  { id: 'easy', label: 'Dễ', key: '4', cls: 'bg-sky-600 hover:bg-sky-500 active:bg-sky-700' },
] as const

export const CRAM_RATINGS = [
  { id: 'again', label: 'Quên', key: '1', cls: 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700' },
  { id: 'good', label: 'Nhớ', key: '3', cls: 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700' },
] as const

export function FlashcardShell({
  title,
  accent = 'indigo',
  summaryPills,
  topRight,
  filters,
  filterNotice,
  remaining,
  done,
  forgot,
  cram,
  cardMetaLeft,
  cardMetaRight,
  front,
  back,
  shown,
  onShow,
  onRate,
  busy,
  intervals,
  footerHint,
  emptyState,
  loading,
}: {
  title: string
  accent?: TagTone
  summaryPills: string[]
  topRight?: ReactNode
  filters: ReactNode
  filterNotice?: ReactNode
  remaining: number
  done: number
  forgot: number
  cram: boolean
  cardMetaLeft?: ReactNode
  cardMetaRight?: ReactNode
  front?: ReactNode
  back?: ReactNode
  shown: boolean
  onShow: () => void
  onRate: (rating: string) => void
  busy: boolean
  intervals?: Record<'again' | 'hard' | 'good' | 'easy', string>
  footerHint?: string
  emptyState?: ReactNode
  loading?: boolean
}) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const total = done + remaining
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  const ratings = cram ? CRAM_RATINGS : SRS_RATINGS

  const barCls = accent === 'amber' ? 'bg-amber-500' : accent === 'teal' ? 'bg-teal-500' : 'bg-indigo-500'

  return (
    <div className="animate-fade-in mx-auto max-w-2xl space-y-4">
      {/* Compact Zen Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {summaryPills.filter(Boolean).map((p, i) => (
              <Tag key={i} tone={i === 0 ? accent : 'slate'}>{p}</Tag>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {topRight}
          <Button size="sm" onClick={() => setFiltersOpen(v => !v)} aria-label="Bật tắt bộ lọc">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Bộ lọc</span>
            {filtersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      {/* Collapsible Filters */}
      {filtersOpen && (
        <div className="animate-fade-in rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">{filters}</div>
          {filterNotice && <div className="mt-2.5 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800">{filterNotice}</div>}
        </div>
      )}

      {/* Body */}
      {loading ? (
        <div className="h-72 animate-pulse rounded-3xl border border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : emptyState ? (
        emptyState
      ) : (
        <>
          {/* Session Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                Còn <b className="text-slate-700 dark:text-slate-200">{remaining}</b> thẻ ·{' '}
                {cram ? <>nhớ <b className="text-emerald-600 dark:text-emerald-400">{done - forgot}</b> · quên <b className="text-rose-600 dark:text-rose-400">{forgot}</b></>
                  : <>đã ôn <b className="text-slate-700 dark:text-slate-200">{done}</b></>}
              </span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full transition-all duration-300 ${barCls}`} style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Zen Card */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900" aria-live="polite">
            {(cardMetaLeft || cardMetaRight) && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-1.5">{cardMetaLeft}</div>
                <div>{cardMetaRight}</div>
              </div>
            )}

            <div className="flex min-h-36 flex-col items-center justify-center text-center">{front}</div>

            {!shown ? (
              <div className="mt-8 flex justify-center">
                <Button kind="primary" onClick={onShow} className="px-6 py-2.5 text-sm">
                  Hiện đáp án <kbd className="ml-1 rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px]">Space</kbd>
                </Button>
              </div>
            ) : (
              <div className="animate-fade-in mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                {back}
              </div>
            )}
          </section>

          {/* Rating Buttons */}
          {shown && (
            <div className={`animate-fade-in grid gap-2.5 ${cram ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {ratings.map(r => {
                const gapHint = !cram && intervals ? intervals[r.id] : null
                return (
                  <button key={r.id} type="button" disabled={busy} onClick={() => onRate(r.id)}
                    className={`flex flex-col items-center justify-center rounded-2xl px-3 py-3 text-white shadow-xs transition-all disabled:opacity-50 ${r.cls}`}>
                    <span className="text-sm font-semibold">
                      {r.label} <span className="font-mono text-xs opacity-75">({r.key})</span>
                    </span>
                    {gapHint && <span className="mt-0.5 text-[11px] opacity-85">{gapHint}</span>}
                  </button>
                )
              })}
            </div>
          )}

          <p className="text-center text-xs text-slate-400 dark:text-slate-500">
            {footerHint ?? `Phím tắt: Space hiện đáp án · ${cram ? '1 Quên · 3 Nhớ' : '1–4 chấm điểm'}`}
          </p>
        </>
      )}
    </div>
  )
}

export function FlashcardEmpty({ title, message, onReload, reloadLabel = 'Tải lại', extra }: {
  title: string; message: string; onReload: () => void; reloadLabel?: string; extra?: ReactNode
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{message}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button kind="primary" onClick={onReload}>
          <RotateCcw className="h-4 w-4" /> {reloadLabel}
        </Button>
        {extra}
      </div>
    </div>
  )
}
