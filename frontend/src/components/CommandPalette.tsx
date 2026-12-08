import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Search, X } from 'lucide-react'

export type CommandItem = {
  id: string
  group: string
  label: string
  hint?: string
  keywords?: string
  icon?: ReactNode
  href?: string
  action?: () => void
}

function norm(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

export default function CommandPalette({ open, onClose, items }: {
  open: boolean; onClose: () => void; items: CommandItem[]
}) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setIdx(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  const filtered = useMemo(() => {
    const nq = norm(q.trim())
    if (!nq) return items
    return items.filter(it => norm(`${it.group} ${it.label} ${it.hint ?? ''} ${it.keywords ?? ''}`).includes(nq))
  }, [items, q])

  const run = (it: CommandItem) => {
    onClose()
    if (it.action) it.action()
    else if (it.href) location.hash = it.href
  }

  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => (filtered.length ? (i + 1) % filtered.length : 0)) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0)) }
      else if (e.key === 'Enter' && filtered[idx]) { e.preventDefault(); run(filtered[idx]) }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [open, filtered, idx])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 pt-[12vh] backdrop-blur-xs" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Tìm nhanh" onClick={e => e.stopPropagation()}
        className="animate-fade-in w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input ref={inputRef} value={q} onChange={e => { setQ(e.target.value); setIdx(0) }}
            placeholder="Đi nhanh tới trang, môn học, thao tác… (vd: flashcards, aws, writing, n4)"
            className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400" />
          <button type="button" onClick={onClose} aria-label="Đóng"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Không tìm thấy mục nào khớp “{q}”.</p>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((it, i) => {
                const active = i === idx
                return (
                  <li key={it.id}>
                    <button type="button" onMouseEnter={() => setIdx(i)} onClick={() => run(it)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors ${active
                        ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-950/70 dark:text-indigo-100'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'}`}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {it.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{it.label}</span>
                        <span className="block truncate text-xs text-slate-500">{it.group}{it.hint ? ` · ${it.hint}` : ''}</span>
                      </span>
                      {active && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-indigo-500" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
          <span>↑↓ di chuyển · Enter mở · Esc đóng</span>
          <span>Phím tắt: Ctrl + K</span>
        </div>
      </div>
    </div>
  )
}
