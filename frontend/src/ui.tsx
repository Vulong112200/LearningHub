import { useEffect, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Download, Info, Upload, Volume2, X } from 'lucide-react'
import { api, type AttemptStart, type CertTrackId, type Issue, type Status, type TrackId } from './api'

const STATUS: Record<string, [string, string]> = {
  verified: ['Đã xác minh', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'],
  normalized: ['Chưa xác minh', 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'],
  needs_review: ['Cần duyệt', 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200'],
  rejected: ['Đã loại', 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'],
  extracted: ['Đã trích', 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'],
  raw: ['RAW', 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'],
}

export function StatusBadge({ status, by }: { status: Status | string; by?: string | null }) {
  const [base, cls] = STATUS[status] ?? [status, 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300']
  const label = status === 'verified' && by ? `${base} · ${by === 'user' ? 'bạn' : 'AI + từ điển'}` : base
  const title = status === 'verified' && by === 'ai'
    ? 'Đã qua 2 vòng rà soát AI độc lập, đối chiếu JMdict/KANJIDIC2 và các luật kiểm tra tự động' : undefined
  return <span title={title} className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}>{label}</span>
}

export type TagTone = 'slate' | 'indigo' | 'amber' | 'rose' | 'emerald' | 'teal' | 'sky'

export function Tag({ children, tone = 'slate' }: { children: ReactNode; tone?: TagTone }) {
  const tones: Record<TagTone, string> = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    indigo: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    rose: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
    teal: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200',
    sky: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  }
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

export function Panel({ title, children, action, className = '' }: {
  title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string
}) {
  return (
    <section className={`rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/95 ${className}`}>
      {(title || action) && (
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function StatCard({ label, value, hint, icon, href, accent = 'indigo' }: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; href?: string
  accent?: 'indigo' | 'teal' | 'amber' | 'emerald' | 'rose'
}) {
  const accentBg = {
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
    teal: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
  }[accent]

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
        {icon && <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${accentBg}`}>{icon}</div>}
      </div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </>
  )

  const cls = 'block rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition-all dark:border-slate-800 dark:bg-slate-900/95'
  return href
    ? <a href={href} className={`${cls} hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm dark:hover:border-indigo-700`}>{body}</a>
    : <div className={cls}>{body}</div>
}

export function Button({ children, onClick, kind = 'default', size = 'md', disabled, type = 'button', title, className = '' }: {
  children: ReactNode; onClick?: () => void; kind?: 'default' | 'primary' | 'danger' | 'ghost'
  size?: 'sm' | 'md'; disabled?: boolean; type?: 'button' | 'submit'; title?: string; className?: string
}) {
  const kinds = {
    default: 'border border-slate-300/90 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400/80 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-800',
    primary: 'bg-indigo-600 text-white shadow-xs hover:bg-indigo-500 active:bg-indigo-700',
    danger: 'bg-rose-600 text-white shadow-xs hover:bg-rose-500 active:bg-rose-700',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100',
  }
  const sizes = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3.5 py-1.5 text-sm',
  }
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${kinds[kind]} ${className}`}>
      {children}
    </button>
  )
}

const SEV: Record<Issue['severity'], string> = {
  error: 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40',
  warning: 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
  info: 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50',
}

export function IssueList({ issues }: { issues: Issue[] }) {
  const open = issues.filter(i => !i.resolved)
  if (!open.length) return <p className="text-sm text-slate-500">Không có vấn đề mở.</p>
  return (
    <ul className="space-y-2">
      {open.map(i => (
        <li key={i.issue_id} className={`rounded-xl border p-2.5 text-sm ${SEV[i.severity]}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag tone={i.severity === 'error' ? 'rose' : i.severity === 'warning' ? 'amber' : 'slate'}>{i.severity}</Tag>
            <Tag tone={i.origin === 'ai_review' ? 'indigo' : 'slate'}>{i.origin === 'ai_review' ? 'AI rà soát' : i.origin === 'user' ? 'Người dùng' : 'Luật tự động'}</Tag>
            <code className="text-xs text-slate-500">{i.code}</code>
          </div>
          <p className="mt-1">{i.message}</p>
          {i.suggestion && <p className="mt-1 text-slate-600 dark:text-slate-300">Đề xuất: <span className="jp font-medium">{i.suggestion}</span></p>}
        </li>
      ))}
    </ul>
  )
}

export function Loading() {
  return (
    <div className="space-y-4 py-2" role="status" aria-label="Đang tải">
      <div className="h-7 w-52 animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map(k => (
          <div key={k} className="h-24 animate-pulse rounded-2xl border border-slate-200/60 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-3 h-6 w-16 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="h-44 animate-pulse rounded-2xl border border-slate-200/60 bg-white dark:border-slate-800 dark:bg-slate-900" />
      <span className="sr-only">Đang tải…</span>
    </div>
  )
}

export function ErrorBox({ error }: { error: unknown }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>Lỗi: {error instanceof Error ? error.message : String(error)} — kiểm tra backend (<code>python -m hub serve</code>) đang chạy.</div>
    </div>
  )
}

// ------------------------------------------------------------------ Modal & ConfirmDialog
export function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; maxWidth?: string
}) {
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}
        className={`animate-fade-in w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Xác nhận', cancelLabel = 'Huỷ', danger, busy, onConfirm, onCancel }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; cancelLabel?: string
  danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</div>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onCancel} disabled={busy}>{cancelLabel}</Button>
        <Button kind={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>{confirmLabel}</Button>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Lightweight Toast
type ToastItem = { id: number; text: string; tone: 'success' | 'error' | 'info' }
const TOAST_EVENT = 'hub:toast'
let toastSeq = 1

export function toast(text: string, tone: ToastItem['tone'] = 'success') {
  try {
    window.dispatchEvent(new CustomEvent<ToastItem>(TOAST_EVENT, { detail: { id: toastSeq++, text, tone } }))
  } catch { /* ignore */ }
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([])
  useEffect(() => {
    const on = (e: Event) => {
      const item = (e as CustomEvent<ToastItem>).detail
      setItems(prev => [...prev.slice(-3), item])
      setTimeout(() => setItems(prev => prev.filter(x => x.id !== item.id)), 3600)
    }
    window.addEventListener(TOAST_EVENT, on)
    return () => window.removeEventListener(TOAST_EVENT, on)
  }, [])
  if (!items.length) return null
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
      {items.map(t => {
        const cls = t.tone === 'error'
          ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100'
          : t.tone === 'info'
            ? 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
            : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100'
        const Icon = t.tone === 'error' ? AlertCircle : t.tone === 'info' ? Info : CheckCircle2
        return (
          <div key={t.id} className={`animate-fade-in pointer-events-auto flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg ${cls}`}>
            <Icon className="h-4 w-4 shrink-0" />
            <span>{t.text}</span>
          </div>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------ Global Backup & Restore Modal
export function BackupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)

  async function doRestore(file: File) {
    setBusy(true)
    try {
      const r = await api.restore(file)
      const text = `Đã khôi phục: ${r.counts.srs_cards} thẻ, ${r.counts.review_log} lượt ôn, ${r.counts.exam_attempts} lượt thi.`
        + (r.pre_restore_backup ? ` Bản cũ lưu tại: data/database/backups/${r.pre_restore_backup}.` : '')
      setMsg(text)
      toast('Đã khôi phục bản sao lưu thành công')
    } catch (e) {
      const m = `Không khôi phục được: ${e instanceof Error ? e.message : String(e)}`
      setMsg(m)
      toast(m, 'error')
    } finally {
      setBusy(false)
      setPendingFile(null)
    }
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title="Sao lưu & Khôi phục dữ liệu">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Toàn bộ tiến độ SRS, lịch sử thi thử, phiên học, Weekly Review và mục bạn đã duyệt đều nằm trong 1 tệp SQLite duy nhất.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a href={api.backupUrl} download onClick={() => toast('Đang tải bản sao lưu…', 'info')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-500">
            <Download className="h-4 w-4" /> Tải bản sao lưu (.sqlite)
          </a>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            <Upload className="h-4 w-4" /> {busy ? 'Đang khôi phục…' : 'Khôi phục từ file…'}
            <input type="file" accept=".sqlite,.db" className="sr-only" disabled={busy}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPendingFile(f) }} />
          </label>
        </div>
        {msg && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-800 dark:text-slate-200" role="status">{msg}</p>}
        <p className="mt-4 text-xs text-slate-500">
          Bản hiện tại luôn được tự động sao lưu vào <code>data/database/backups/</code> trước khi ghi đè. Sau khi khôi phục bản cũ, có thể chạy <code>hub import</code> để cập nhật nội dung học mới mà vẫn giữ nguyên tiến độ.
        </p>
      </Modal>

      <ConfirmDialog
        open={!!pendingFile}
        title="Xác nhận khôi phục dữ liệu"
        message={<>Khôi phục từ tệp <b>{pendingFile?.name}</b>? Toàn bộ dữ liệu hiện tại sẽ được thay bằng bản sao lưu này (bản hiện tại sẽ được tự lưu lại trước).</>}
        confirmLabel="Khôi phục"
        danger
        busy={busy}
        onCancel={() => setPendingFile(null)}
        onConfirm={() => { if (pendingFile) void doRestore(pendingFile) }}
      />
    </>
  )
}

// ------------------------------------------------------------------ SRS interval preview (mirrors backend/hub/learning/srs.py)
const INTENSIVE_STEPS = [10 / 1440, 1, 2, 4, 7] as const

export function fmtSrsGap(days: number): string {
  if (days >= 1) {
    const r = Math.round(days)
    return r >= 30 ? `${Math.round(r / 30)} tháng` : `${r} ngày`
  }
  if (days * 24 >= 1) return `${Math.round(days * 24)} giờ`
  return `${Math.max(1, Math.round(days * 1440))} phút`
}

export function previewSrsIntervals(
  card: { ease?: number; interval_days?: number; reps?: number },
  intensive: boolean,
  examDate?: string | null,
): Record<'again' | 'hard' | 'good' | 'easy', string> {
  const ease0 = card.ease ?? 2.5
  const interval0 = card.interval_days ?? 0
  const reps = card.reps ?? 0
  const daysLeft = examDate
    ? Math.ceil((new Date(`${examDate}T00:00:00`).getTime() - Date.now()) / 86400e3) - 1
    : null

  const calc = (rating: 'hard' | 'good' | 'easy'): number => {
    const ease = Math.max(1.3, ease0 + (rating === 'hard' ? -0.15 : rating === 'easy' ? 0.15 : 0))
    if (intensive) {
      const delta = rating === 'hard' ? -1 : rating === 'easy' ? 1 : 0
      const idx = Math.max(0, Math.min(INTENSIVE_STEPS.length - 1, reps + delta))
      let iv: number = INTENSIVE_STEPS[idx]
      if (daysLeft !== null && daysLeft >= 1) iv = Math.min(iv, daysLeft)
      return iv
    }
    if (reps === 0) return rating === 'easy' ? 4 : 1
    if (reps === 1) return rating === 'hard' ? 3 : rating === 'good' ? 6 : 8
    const mult = rating === 'hard' ? 1.2 : rating === 'good' ? ease : ease * 1.3
    return Math.max(interval0 + 1, Math.round(interval0 * mult))
  }

  return {
    again: '10 phút',
    hard: fmtSrsGap(calc('hard')),
    good: fmtSrsGap(calc('good')),
    easy: fmtSrsGap(calc('easy')),
  }
}

/** Browser speech synthesis. Clearly labelled: NOT original audio. */
export function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'ja-JP'
    u.rate = 0.9
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
  } catch { /* unsupported browser */ }
}

export function SpeakButton({ text }: { text: string }) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  return (
    <button type="button" onClick={() => speak(text)} title="Phát âm bằng giọng máy của trình duyệt (không phải audio gốc)"
      className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      aria-label={`Phát âm ${text} (giọng máy)`}>
      <Volume2 className="h-3.5 w-3.5" />
      <span className="text-[10px]">giọng máy</span>
    </button>
  )
}

/** "1 giờ 5 phút" / "12 phút" / "< 1 phút". */
export function fmtDuration(sec: number) {
  const m = Math.round(sec / 60)
  if (m < 1) return '< 1 phút'
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`
}

/** Starts a practice/exam attempt and opens it on the exam page. */
export function StartButton({ body, children, kind = 'default' }: { body: AttemptStart; children: ReactNode; kind?: 'default' | 'primary' }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  return (
    <span className="inline-flex items-center gap-2">
      <Button kind={kind} disabled={busy} onClick={async () => {
        setBusy(true); setErr(null)
        try { location.hash = `#/exam?id=${(await api.startAttempt(body)).attempt_id}` } catch (e) { setErr(e) } finally { setBusy(false) }
      }}>{children}</Button>
      {err ? <span role="alert" className="text-xs text-rose-600">{err instanceof Error ? err.message : String(err)}</span> : null}
    </span>
  )
}

export function readPref<T>(k: string, d: T): T {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d }
}
export function writePref(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked */ }
}

export type JaLevel = 'N5' | 'N4'
export const jaTrack = (lv: JaLevel): TrackId => (lv === 'N4' ? 'JLPT_N4' : 'JLPT_N5')
const JA_EVENT = 'hub:ja-level'

export function setJaLevel(lv: JaLevel) {
  writePref('ja.level', lv)
  try { window.dispatchEvent(new CustomEvent(JA_EVENT, { detail: lv })) } catch { /* ssr */ }
}

export function useJaLevel(): [JaLevel, (lv: JaLevel) => void] {
  const [lv, setLv] = useState<JaLevel>(() => readPref<JaLevel>('ja.level', 'N5'))
  useEffect(() => {
    const on = (e: Event) => setLv((e as CustomEvent<JaLevel>).detail ?? readPref<JaLevel>('ja.level', 'N5'))
    window.addEventListener(JA_EVENT, on)
    return () => window.removeEventListener(JA_EVENT, on)
  }, [])
  return [lv, setJaLevel]
}

export const CERT_TRACK_OPTIONS: readonly { track: CertTrackId; short: string; label: string }[] = [
  { track: 'AWS_DVA_C03', short: 'DVA-C03', label: 'AWS Developer – Associate (DVA-C03)' },
  { track: 'AWS_SAA_C03', short: 'SAA-C03', label: 'AWS Solutions Architect – Associate (SAA-C03)' },
]
const CERT_EVENT = 'hub:cert-track'

export function setCertTrack(tr: CertTrackId) {
  writePref('cert.track', tr)
  try { window.dispatchEvent(new CustomEvent(CERT_EVENT, { detail: tr })) } catch { /* ssr */ }
}

export function useCertTrack(): [CertTrackId, (tr: CertTrackId) => void] {
  const [tr, setTr] = useState<CertTrackId>(() => readPref<CertTrackId>('cert.track', 'AWS_DVA_C03'))
  useEffect(() => {
    const on = (e: Event) => setTr((e as CustomEvent<CertTrackId>).detail ?? readPref<CertTrackId>('cert.track', 'AWS_DVA_C03'))
    window.addEventListener(CERT_EVENT, on)
    return () => window.removeEventListener(CERT_EVENT, on)
  }, [])
  return [tr, setCertTrack]
}
