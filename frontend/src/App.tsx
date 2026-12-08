import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import {
  BarChart3, BookA, BookMarked, BookOpen, CalendarCheck2, CheckSquare, Cloud, Compass, Database,
  FileCheck2, FlaskConical, Globe, Hash, Headphones, Home, Languages, Layers, Library as LibraryIcon,
  Menu, MessageSquare, Mic, Moon, PanelLeftClose, PanelLeftOpen, PenLine, Search, Sun, TrendingUp, X,
} from 'lucide-react'
import { BackupModal, CERT_TRACK_OPTIONS, ToastHost, readPref, setCertTrack, setJaLevel, useCertTrack, useJaLevel, writePref, type JaLevel } from './ui'
import CommandPalette, { type CommandItem } from './components/CommandPalette'
import Today from './pages/Today'
import Analytics from './pages/Analytics'
import Dashboard from './pages/Dashboard'
import Exam from './pages/Exam'
import Flashcards from './pages/Flashcards'
import Grammar from './pages/Grammar'
import Kanji from './pages/Kanji'
import Kaiwa from './pages/Kaiwa'
import Library from './pages/Library'
import Listening from './pages/Listening'
import Numbers from './pages/Numbers'
import Plan from './pages/Plan'
import Review from './pages/Review'
import Vocabulary from './pages/Vocabulary'
import CertExam from './modules/cert/CertExam'
import CertFlashcards from './modules/cert/CertFlashcards'
import CertLabs from './modules/cert/CertLabs'
import CertLessons from './modules/cert/CertLessons'
import CertOverviewPage from './modules/cert/CertOverview'
import EnFlashcards from './modules/english/EnFlashcards'
import EnListeningReading from './modules/english/EnListeningReading'
import EnOverviewPage from './modules/english/EnOverview'
import EnPlaybookPage from './modules/english/EnPlaybook'
import EnSpeaking from './modules/english/EnSpeaking'
import EnWriting from './modules/english/EnWriting'
import Progress from './modules/progress/Progress'
import Roadmap from './modules/progress/Roadmap'

type Route = { id: string; label: string; el: ComponentType; icon: ReactNode; section?: string; keywords?: string }
type AccentKey = 'indigo' | 'teal' | 'amber' | 'emerald'
type Module = {
  id: string
  label: string
  short: string
  prefix: string
  accent: AccentKey
  icon: ReactNode
  routes: readonly Route[]
}

const ACCENT: Record<AccentKey, { activeNav: string; activeMod: string; badge: string }> = {
  indigo: {
    activeNav: 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-950/70 dark:text-indigo-200',
    activeMod: 'bg-indigo-600 text-white shadow-xs',
    badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  },
  teal: {
    activeNav: 'bg-teal-50 text-teal-700 font-semibold dark:bg-teal-950/70 dark:text-teal-200',
    activeMod: 'bg-teal-600 text-white shadow-xs',
    badge: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  },
  amber: {
    activeNav: 'bg-amber-50 text-amber-800 font-semibold dark:bg-amber-950/70 dark:text-amber-200',
    activeMod: 'bg-amber-600 text-white shadow-xs',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  emerald: {
    activeNav: 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/70 dark:text-emerald-200',
    activeMod: 'bg-emerald-600 text-white shadow-xs',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
}

const ic = 'h-4 w-4 shrink-0'

const HOME_ROUTES: readonly Route[] = [
  { id: 'today', label: 'Hôm nay', el: Today, icon: <Home className={ic} />, keywords: 'home command center hom nay' },
]

const JA_ROUTES: readonly Route[] = [
  { id: 'dashboard', label: 'Tổng quan', el: Dashboard, icon: <Home className={ic} />, section: 'Học hằng ngày', keywords: 'tong quan n5 n4' },
  { id: 'plan', label: 'Kế hoạch', el: Plan, icon: <CalendarCheck2 className={ic} />, section: 'Học hằng ngày', keywords: 'ke hoach checklist' },
  { id: 'flashcards', label: 'Ôn tập SRS', el: Flashcards, icon: <Layers className={ic} />, section: 'Học hằng ngày', keywords: 'flashcard srs the' },
  { id: 'listening', label: 'Luyện nghe', el: Listening, icon: <Headphones className={ic} />, section: 'Học hằng ngày', keywords: 'nghe choukai audio' },
  { id: 'exam', label: 'Thi thử', el: Exam, icon: <FileCheck2 className={ic} />, section: 'Học hằng ngày', keywords: 'thi thu luyen de mock' },
  { id: 'vocabulary', label: 'Từ vựng', el: Vocabulary, icon: <BookA className={ic} />, section: 'Kho kiến thức', keywords: 'tu vung minna vocab' },
  { id: 'grammar', label: 'Ngữ pháp', el: Grammar, icon: <BookOpen className={ic} />, section: 'Kho kiến thức', keywords: 'ngu phap bunpou' },
  { id: 'kanji', label: 'Kanji', el: Kanji, icon: <Languages className={ic} />, section: 'Kho kiến thức', keywords: 'han tu kanji' },
  { id: 'numbers', label: 'Số đếm', el: Numbers, icon: <Hash className={ic} />, section: 'Kho kiến thức', keywords: 'so dem ngay thang' },
  { id: 'kaiwa', label: 'Hội thoại', el: Kaiwa, icon: <MessageSquare className={ic} />, section: 'Kho kiến thức', keywords: 'hoi thoai kaiwa' },
  { id: 'analytics', label: 'Thống kê', el: Analytics, icon: <BarChart3 className={ic} />, section: 'Theo dõi & Dữ liệu', keywords: 'thong ke analytics' },
  { id: 'review', label: 'Duyệt dữ liệu', el: Review, icon: <CheckSquare className={ic} />, section: 'Theo dõi & Dữ liệu', keywords: 'duyet review data' },
  { id: 'library', label: 'Thư viện nguồn', el: Library, icon: <LibraryIcon className={ic} />, section: 'Theo dõi & Dữ liệu', keywords: 'nguon source library' },
]

const EN_ROUTES: readonly Route[] = [
  { id: 'overview', label: 'Tổng quan B2', el: EnOverviewPage, icon: <Globe className={ic} />, keywords: 'english vstep toeic b2' },
  { id: 'playbook', label: 'Cẩm nang B2', el: EnPlaybookPage, icon: <BookOpen className={ic} />, keywords: 'cam nang b2 template grammar writing speaking toeic vstep' },
  { id: 'lr', label: 'Listening · Reading', el: EnListeningReading, icon: <Headphones className={ic} />, keywords: 'nghe doc reading listening toeic vstep' },
  { id: 'writing', label: 'Writing', el: EnWriting, icon: <PenLine className={ic} />, keywords: 'viet essay email toeic vstep' },
  { id: 'speaking', label: 'Speaking', el: EnSpeaking, icon: <Mic className={ic} />, keywords: 'noi thu am speaking toeic vstep' },
  { id: 'flashcards', label: 'Từ vựng B1–B2 (SRS)', el: EnFlashcards, icon: <Layers className={ic} />, keywords: 'vocab flashcard english b1 b2 collocation' },
]

const CERT_ROUTES: readonly Route[] = [
  { id: 'overview', label: 'Exam Guide', el: CertOverviewPage, icon: <BookMarked className={ic} />, keywords: 'aws dva c03 guide domain' },
  { id: 'lessons', label: 'Bài học', el: CertLessons, icon: <BookOpen className={ic} />, keywords: 'aws lessons topic' },
  { id: 'flashcards', label: 'Flashcard SRS', el: CertFlashcards, icon: <Layers className={ic} />, keywords: 'aws flashcard srs' },
  { id: 'exam', label: 'Thi thử / Luyện đề', el: CertExam, icon: <FileCheck2 className={ic} />, keywords: 'aws exam mock' },
  { id: 'labs', label: 'Lab minh chứng', el: CertLabs, icon: <FlaskConical className={ic} />, keywords: 'aws lab evidence' },
]

const PROGRESS_ROUTES: readonly Route[] = [
  { id: 'overview', label: 'Tiến độ chung', el: Progress, icon: <TrendingUp className={ic} />, keywords: 'tien do weekly review export' },
  { id: 'roadmap', label: 'Lộ trình & Mục tiêu', el: Roadmap, icon: <Compass className={ic} />, keywords: 'lo trinh ke hoach muc tieu roadmap career 2027 2028' },
]

const SUBJECT_MODULES: readonly Module[] = [
  { id: 'ja', label: 'Tiếng Nhật', short: 'Nhật', prefix: '', accent: 'indigo', icon: <span className="jp text-sm font-bold leading-none">日</span>, routes: JA_ROUTES },
  { id: 'en', label: 'Tiếng Anh B2', short: 'Anh B2', prefix: 'en', accent: 'teal', icon: <Globe className={ic} />, routes: EN_ROUTES },
  { id: 'cert', label: 'Chứng chỉ AWS', short: 'AWS', prefix: 'cert', accent: 'amber', icon: <Cloud className={ic} />, routes: CERT_ROUTES },
  { id: 'progress', label: 'Tiến độ', short: 'Tiến độ', prefix: 'progress', accent: 'emerald', icon: <TrendingUp className={ic} />, routes: PROGRESS_ROUTES },
]

const HOME_MODULE: Module = {
  id: 'home', label: 'Hôm nay', short: 'Hôm nay', prefix: '', accent: 'indigo', icon: <Home className={ic} />, routes: HOME_ROUTES,
}

function resolve(rawHash: string): { mod: Module; route: Route; query: string } {
  const clean = rawHash.replace(/^#\/?/, '')
  const [path, query = ''] = clean.split('?')
  if (!path || path === 'today') return { mod: HOME_MODULE, route: HOME_ROUTES[0], query }
  const [head, ...rest] = path.split('/')
  const mod = SUBJECT_MODULES.find(m => m.prefix && m.prefix === head) ?? SUBJECT_MODULES[0]
  const id = (mod.prefix ? rest.join('/') : path) || mod.routes[0].id
  return { mod, route: mod.routes.find(r => r.id === id) ?? mod.routes[0], query }
}

const href = (m: Module, r: Route) => `#/${m.prefix ? `${m.prefix}/` : ''}${r.id}`

function useFullHash() {
  const [h, setH] = useState(() => location.hash)
  useEffect(() => {
    const on = () => setH(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return h
}

function toggleTheme(currentDark: boolean, setDark: (v: boolean) => void) {
  const next = !currentDark
  document.documentElement.classList.toggle('dark', next)
  try { localStorage.setItem('theme', next ? 'dark' : 'light') } catch { /* ignore */ }
  setDark(next)
}

export default function App() {
  const fullHash = useFullHash()
  const { mod, route: current, query } = resolve(fullHash)
  const [jaLevel] = useJaLevel()
  const [certTrack] = useCertTrack()
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [collapsed, setCollapsed] = useState<boolean>(() => readPref('ui.sidebarCollapsed', false))
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)

  // Auto focus mode when actively taking an exam/practice attempt
  const focusMode = (current.id === 'exam' && new URLSearchParams(query).has('id'))

  // Global Ctrl+K shortcut
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen(o => !o)
      }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])

  // Close mobile drawer on navigation
  useEffect(() => { setMobileOpen(false) }, [fullHash])

  const commandItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      { id: 'home:today', group: 'Trung tâm', label: 'Hôm nay (Tổng hợp 3 môn)', href: '#/today', icon: <Home className={ic} />, keywords: 'home today hom nay' },
    ]
    for (const m of SUBJECT_MODULES) {
      for (const r of m.routes) {
        items.push({
          id: `${m.id}:${r.id}`,
          group: m.label,
          label: r.label,
          hint: r.section,
          href: href(m, r),
          icon: r.icon,
          keywords: `${m.label} ${r.keywords ?? ''}`,
        })
      }
    }
    items.push(
      {
        id: 'act:level', group: 'Thao tác nhanh',
        label: `Chuyển Tiếng Nhật sang ${jaLevel === 'N5' ? 'JLPT N4' : 'JLPT N5'}`,
        icon: <Languages className={ic} />, keywords: 'n5 n4 level cap do',
        action: () => setJaLevel(jaLevel === 'N5' ? 'N4' : 'N5'),
      },
      {
        id: 'act:cert', group: 'Thao tác nhanh',
        label: `Chuyển Chứng chỉ AWS sang ${certTrack === 'AWS_DVA_C03' ? 'SAA-C03' : 'DVA-C03'}`,
        icon: <Cloud className={ic} />, keywords: 'aws dva saa cert chung chi',
        action: () => setCertTrack(certTrack === 'AWS_DVA_C03' ? 'AWS_SAA_C03' : 'AWS_DVA_C03'),
      },
      {
        id: 'act:theme', group: 'Thao tác nhanh',
        label: dark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối',
        icon: dark ? <Sun className={ic} /> : <Moon className={ic} />, keywords: 'dark light theme sang toi',
        action: () => toggleTheme(dark, setDark),
      },
      {
        id: 'act:backup', group: 'Thao tác nhanh',
        label: 'Mở Sao lưu & Khôi phục dữ liệu',
        icon: <Database className={ic} />, keywords: 'backup restore sqlite sao luu',
        action: () => setBackupOpen(true),
      },
    )
    return items
  }, [jaLevel, certTrack, dark])

  const Page = current.el
  const accent = ACCENT[mod.accent]

  // Group routes by section for sidebar rendering (used by Japanese 13 routes)
  const navModule = mod.id === 'home' ? SUBJECT_MODULES[0] : mod
  const groupedRoutes = useMemo(() => {
    const map = new Map<string, Route[]>()
    for (const r of navModule.routes) {
      const s = r.section ?? ''
      map.set(s, [...(map.get(s) ?? []), r])
    }
    return [...map.entries()]
  }, [navModule])

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className={`flex h-14 items-center border-b border-slate-200/80 px-3 dark:border-slate-800 ${isCompact ? 'justify-center' : 'justify-between'}`}>
        <a href="#/today" className="flex items-center gap-2.5 font-bold tracking-tight text-slate-900 dark:text-slate-50">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-xs font-bold text-white shadow-xs">LH</span>
          {!isCompact && <span className="text-sm">Learning Hub</span>}
        </a>
        {mobileOpen && (
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Main scroll area */}
      <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {/* Today shortcut */}
        <a href="#/today" title="Hôm nay (Tổng hợp 3 môn)"
          aria-current={mod.id === 'home' ? 'page' : undefined}
          className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors ${isCompact ? 'justify-center' : ''} ${mod.id === 'home'
            ? 'bg-indigo-600 font-semibold text-white shadow-xs'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
          <Home className={ic} />
          {!isCompact && <span>Hôm nay</span>}
        </a>

        {/* Subject Switcher */}
        <div>
          {!isCompact && <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Môn học</div>}
          <div className={isCompact ? 'space-y-1' : 'grid grid-cols-2 gap-1.5'}>
            {SUBJECT_MODULES.map(m => {
              const active = mod.id === m.id
              return (
                <a key={m.id} href={href(m, m.routes[0])} title={m.label}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${isCompact ? 'justify-center' : ''} ${active
                    ? ACCENT[m.accent].activeMod
                    : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                  {m.icon}
                  {!isCompact && <span className="truncate">{m.short}</span>}
                </a>
              )
            })}
          </div>
        </div>

        {/* Routes of active subject */}
        {mod.id !== 'home' && (
          <nav aria-label={`Điều hướng ${navModule.label}`} className="space-y-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
            {groupedRoutes.map(([section, routes]) => (
              <div key={section || 'main'} className="space-y-0.5">
                {!isCompact && section && (
                  <div className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{section}</div>
                )}
                {routes.map(r => {
                  const active = r.id === current.id
                  return (
                    <a key={r.id} href={href(navModule, r)} title={r.label}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors ${isCompact ? 'justify-center' : ''} ${active
                        ? accent.activeNav
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'}`}>
                      {r.icon}
                      {!isCompact && <span className="truncate">{r.label}</span>}
                    </a>
                  )
                })}
              </div>
            ))}
          </nav>
        )}
      </div>

      {/* Footer tools */}
      <div className="space-y-1 border-t border-slate-200/80 p-2.5 dark:border-slate-800">
        <button type="button" onClick={() => setBackupOpen(true)} title="Sao lưu & Khôi phục dữ liệu"
          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 ${isCompact ? 'justify-center' : ''}`}>
          <Database className={ic} />
          {!isCompact && <span>Sao lưu & Khôi phục</span>}
        </button>
        <button type="button"
          onClick={() => { const next = !collapsed; setCollapsed(next); writePref('ui.sidebarCollapsed', next) }}
          title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          className={`hidden w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:flex dark:text-slate-400 dark:hover:bg-slate-800 ${isCompact ? 'justify-center' : ''}`}>
          {collapsed ? <PanelLeftOpen className={ic} /> : <PanelLeftClose className={ic} />}
          {!isCompact && <span>Thu gọn menu</span>}
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-slate-50/90 dark:bg-slate-950">
      {/* Desktop Sidebar (hidden in Exam Focus Mode) */}
      {!focusMode && (
        <aside className={`sticky top-0 hidden h-screen shrink-0 border-r border-slate-200/90 bg-white transition-[width] duration-200 lg:block dark:border-slate-800 dark:bg-slate-900 ${collapsed ? 'w-16' : 'w-60'}`}>
          {renderSidebarContent(collapsed)}
        </aside>
      )}

      {/* Mobile Drawer */}
      {!focusMode && mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 bg-white shadow-2xl dark:bg-slate-900">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal 1-row Topbar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex min-w-0 items-center gap-2.5">
            {!focusMode && (
              <button type="button" onClick={() => setMobileOpen(true)} aria-label="Mở menu"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800">
                <Menu className="h-5 w-5" />
              </button>
            )}
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              {focusMode && (
                <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-200">
                  Chế độ tập trung
                </span>
              )}
              <span className="hidden truncate text-slate-400 sm:inline">{mod.label}</span>
              {mod.id !== 'home' && <span className="hidden text-slate-300 sm:inline dark:text-slate-700">/</span>}
              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{current.label}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {(mod.id === 'ja' || mod.id === 'home') && !focusMode && (
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="Cấp độ JLPT">
                {(['N5', 'N4'] as JaLevel[]).map(lv => (
                  <button key={lv} type="button" onClick={() => setJaLevel(lv)} aria-pressed={jaLevel === lv}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${jaLevel === lv
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>
                    {lv}
                  </button>
                ))}
              </div>
            )}
            {mod.id === 'cert' && !focusMode && (
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="Chứng chỉ AWS">
                {CERT_TRACK_OPTIONS.map(opt => (
                  <button key={opt.track} type="button" onClick={() => setCertTrack(opt.track)} title={opt.label}
                    aria-pressed={certTrack === opt.track}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${certTrack === opt.track
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>
                    {opt.short}
                  </button>
                ))}
              </div>
            )}

            {!focusMode && (
              <button type="button" onClick={() => setCmdOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:text-slate-200">
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tìm nhanh…</span>
                <kbd className="hidden rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400 shadow-2xs sm:inline dark:bg-slate-900">Ctrl K</kbd>
              </button>
            )}

            <button type="button" aria-label="Đổi giao diện sáng/tối" title="Đổi giao diện sáng/tối"
              onClick={() => toggleTheme(dark, setDark)}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              <span className="hidden md:inline">{dark ? 'Sáng' : 'Tối'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          <Page />
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} items={commandItems} />
      <BackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
      <ToastHost />
    </div>
  )
}
