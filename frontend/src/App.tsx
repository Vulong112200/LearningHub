import { useEffect, useState, type ComponentType } from 'react'
import { setJaLevel, useJaLevel, type JaLevel } from './ui'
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
import EnSpeaking from './modules/english/EnSpeaking'
import EnWriting from './modules/english/EnWriting'
import Progress from './modules/progress/Progress'

// Learning Hub (ADR-037): one app, modules grouped as Ngôn ngữ / Chứng chỉ / Tiến độ. A module is listed only once it
// has working screens (no placeholder screens). Japanese keeps its original un-prefixed routes (#/exam, #/grammar...)
// so saved links and plan tasks stay valid; every other module lives under its own prefix (#/cert/..., #/en/...).
type Route = { id: string; label: string; el: ComponentType }
type Module = { id: string; group: keyof typeof GROUPS; label: string; badge: string; prefix: string; routes: readonly Route[] }

const GROUPS = { lang: 'Ngôn ngữ', cert: 'Chứng chỉ', progress: 'Tiến độ' } as const

const JA_ROUTES: readonly Route[] = [
  { id: 'dashboard', label: 'Tổng quan', el: Dashboard },
  { id: 'plan', label: 'Kế hoạch', el: Plan },
  { id: 'vocabulary', label: 'Từ vựng', el: Vocabulary },
  { id: 'grammar', label: 'Ngữ pháp', el: Grammar },
  { id: 'kanji', label: 'Kanji', el: Kanji },
  { id: 'numbers', label: 'Số đếm', el: Numbers },
  { id: 'kaiwa', label: 'Hội thoại', el: Kaiwa },
  { id: 'flashcards', label: 'Ôn tập SRS', el: Flashcards },
  { id: 'listening', label: 'Luyện nghe', el: Listening },
  { id: 'exam', label: 'Thi thử', el: Exam },
  { id: 'analytics', label: 'Thống kê', el: Analytics },
  { id: 'review', label: 'Duyệt dữ liệu', el: Review },
  { id: 'library', label: 'Thư viện nguồn', el: Library },
]

const EN_ROUTES: readonly Route[] = [
  { id: 'overview', label: 'Tổng quan VSTEP', el: EnOverviewPage },
  { id: 'lr', label: 'Listening · Reading', el: EnListeningReading },
  { id: 'writing', label: 'Writing', el: EnWriting },
  { id: 'speaking', label: 'Speaking', el: EnSpeaking },
  { id: 'flashcards', label: 'Từ vựng B1 (SRS)', el: EnFlashcards },
]

const CERT_ROUTES: readonly Route[] = [
  { id: 'overview', label: 'Exam Guide', el: CertOverviewPage },
  { id: 'lessons', label: 'Bài học', el: CertLessons },
  { id: 'flashcards', label: 'Flashcard SRS', el: CertFlashcards },
  { id: 'exam', label: 'Thi thử / Luyện đề', el: CertExam },
  { id: 'labs', label: 'Lab minh chứng', el: CertLabs },
]

const PROGRESS_ROUTES: readonly Route[] = [
  { id: 'overview', label: 'Tiến độ chung', el: Progress },
]

const MODULES: readonly Module[] = [
  { id: 'ja', group: 'lang', label: 'Tiếng Nhật', badge: '日', prefix: '', routes: JA_ROUTES },
  { id: 'en', group: 'lang', label: 'Tiếng Anh B1', badge: 'EN', prefix: 'en', routes: EN_ROUTES },
  { id: 'cert', group: 'cert', label: 'AWS DVA-C03', badge: '☁', prefix: 'cert', routes: CERT_ROUTES },
  { id: 'progress', group: 'progress', label: 'Tiến độ', badge: '◎', prefix: 'progress', routes: PROGRESS_ROUTES },
]

/** '#/cert/exam?id=..' -> module cert, page exam; un-prefixed paths belong to the Japanese module. */
function resolve(path: string): { mod: Module; route: Route } {
  const [head, ...rest] = path.split('/')
  const mod = MODULES.find(m => m.prefix && m.prefix === head) ?? MODULES[0]
  const id = (mod.prefix ? rest.join('/') : path) || mod.routes[0].id
  return { mod, route: mod.routes.find(r => r.id === id) ?? mod.routes[0] }
}

const href = (m: Module, r: Route) => `#/${m.prefix ? `${m.prefix}/` : ''}${r.id}`

function useHashRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('?')[0]
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  return (
    <button type="button" aria-label="Đổi giao diện sáng/tối" title="Đổi giao diện sáng/tối"
      className="rounded-lg px-2 py-1 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
      onClick={() => {
        const next = !dark
        document.documentElement.classList.toggle('dark', next)
        try { localStorage.setItem('theme', next ? 'dark' : 'light') } catch { /* storage blocked */ }
        setDark(next)
      }}>
      {dark ? '☀︎ Sáng' : '☾ Tối'}
    </button>
  )
}

export default function App() {
  const { mod, route: current } = resolve(useHashRoute())
  const [jaLevel] = useJaLevel()
  const Page = current.el
  const groups = (Object.keys(GROUPS) as (keyof typeof GROUPS)[])
    .map(g => [g, MODULES.filter(m => m.group === g)] as const).filter(([, ms]) => ms.length)
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-2">
          <a href={href(MODULES[0], MODULES[0].routes[0])} className="flex shrink-0 items-center gap-2 font-semibold">
            <span className="rounded-md bg-indigo-600 px-1.5 text-white">LH</span>
            <span className="hidden sm:inline">Learning Hub</span>
          </a>
          <nav className="flex flex-1 items-center gap-3 overflow-x-auto" aria-label="Chọn môn học">
            {groups.map(([g, ms]) => (
              <div key={g} className="flex items-center gap-1">
                <span className="text-xs uppercase tracking-wide text-slate-400">{GROUPS[g]}</span>
                {ms.map(m => (
                  <a key={m.id} href={href(m, m.routes[0])} aria-current={m.id === mod.id ? 'true' : undefined}
                    className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-sm ${m.id === mod.id
                      ? 'bg-slate-900 font-semibold text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                    <span className="jp">{m.badge}</span>{m.label}
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
          <nav className="flex flex-1 gap-1 overflow-x-auto" aria-label={`Điều hướng ${mod.label}`}>
            {mod.routes.map(r => (
              <a key={r.id} href={href(mod, r)} aria-current={r.id === current.id ? 'page' : undefined}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${r.id === current.id
                  ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                {r.label}
              </a>
            ))}
          </nav>
          {mod.id === 'ja' && (
            <div className="flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="Cấp độ JLPT">
              {(['N5', 'N4'] as JaLevel[]).map(lv => (
                <button key={lv} type="button" onClick={() => setJaLevel(lv)} aria-pressed={jaLevel === lv}
                  className={`rounded-md px-2 py-1 font-semibold ${jaLevel === lv ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'}`}>
                  {lv}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Page />
      </main>
    </div>
  )
}
