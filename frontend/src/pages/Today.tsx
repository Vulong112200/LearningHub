import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, CalendarClock, Cloud, Compass, Flame, Globe, Layers, Sparkles, Target, TrendingUp } from 'lucide-react'
import { api, type CertOverview, type Dashboard as JaDashboard, type EnOverview, type ProgressOverview } from '../api'
import { ErrorBox, Loading, Panel, StartButton, StatCard, Tag, fmtDuration, jaTrack, useCertTrack, useJaLevel } from '../ui'
import { TodayPlan } from './Plan'

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Chào buổi sáng'
  if (h < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

const fmtHours = (min: number) => {
  if (min <= 0) return '0 phút'
  const h = Math.floor(min / 60), m = min % 60
  return h ? `${h}g${m ? ` ${m}p` : ''}` : `${m}p`
}

export default function Today() {
  const [jaLevel] = useJaLevel()
  const [certTrack] = useCertTrack()
  const track = jaTrack(jaLevel)
  const [ja, setJa] = useState<JaDashboard | null>(null)
  const [cert, setCert] = useState<CertOverview | null>(null)
  const [en, setEn] = useState<EnOverview | null>(null)
  const [prog, setProg] = useState<ProgressOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setLoaded(false)
    Promise.allSettled([
      api.dashboard(track),
      api.certOverview(certTrack),
      api.enOverview(),
      api.progressOverview(4),
    ]).then(([rJa, rCert, rEn, rProg]) => {
      if (rJa.status === 'fulfilled') setJa(rJa.value)
      if (rCert.status === 'fulfilled') setCert(rCert.value)
      if (rEn.status === 'fulfilled') setEn(rEn.value)
      if (rProg.status === 'fulfilled') setProg(rProg.value)
      if (rJa.status === 'rejected' && rCert.status === 'rejected' && rEn.status === 'rejected') {
        setErr(rJa.reason)
      }
      setLoaded(true)
    })
  }, [track, certTrack])

  if (err) return <ErrorBox error={err} />
  if (!loaded) return <Loading />

  const jaDue = ja
    ? (ja.due_now.jp_vi ?? 0) + (ja.due_now.vi_jp ?? 0) + (ja.due_by_entity.grammar ?? 0) + (ja.due_by_entity.kanji ?? 0) + (ja.due_by_entity.number ?? 0)
    : 0
  const certDue = cert?.srs.due_now ?? 0
  const enDue = en?.srs.due_now ?? 0
  const totalDue = jaDue + certDue + enDue

  const lastWeekIdx = (prog?.weeks.length ?? 0) - 1
  const thisWeekMinutes = lastWeekIdx >= 0
    ? (prog?.tracks ?? []).reduce((a, t) => a + (t.weeks[lastWeekIdx]?.total_minutes ?? 0), 0)
    : 0
  const targetList = lastWeekIdx >= 0
    ? (prog?.tracks ?? []).map(t => t.weeks[lastWeekIdx]?.target_minutes).filter((x): x is number => x != null)
    : []
  const thisWeekTarget = targetList.length ? targetList.reduce((a, b) => a + b, 0) : null
  const thisWeekAdherence = thisWeekTarget ? Math.round((100 * thisWeekMinutes) / thisWeekTarget) : null
  const upcomingExams = (prog?.tracks ?? [])
    .filter(t => t.days_left !== null && t.days_left >= 0)
    .sort((a, b) => (a.days_left ?? 9999) - (b.days_left ?? 9999))
  const nextExam = upcomingExams[0]
  const todayLabel = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })

  return (
    <div className="animate-fade-in space-y-6">
      {/* Hero header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400 capitalize">{todayLabel}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{greeting()}! Hôm nay học gì?</h1>
          <p className="mt-1 text-sm text-slate-500">Tổng hợp thẻ SRS đến hạn, kế hoạch và tiến độ tuần của cả 3 môn tại một nơi.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="#/progress/roadmap"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            <Compass className="h-4 w-4 text-teal-600" /> Lộ trình 2027+
          </a>
          <a href="#/progress/overview"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            <TrendingUp className="h-4 w-4 text-emerald-600" /> Tiến độ tuần
          </a>
          {totalDue > 0 && (
            <a href={jaDue > 0 ? '#/flashcards' : certDue > 0 ? '#/cert/flashcards' : '#/en/flashcards'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-500">
              <Sparkles className="h-4 w-4" /> Ôn ngay ({totalDue} thẻ đến hạn)
            </a>
          )}
        </div>
      </div>

      {/* Top 4 KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Tổng thẻ SRS đến hạn"
          value={totalDue}
          hint={`Nhật ${jaDue} · AWS ${certDue} · Anh ${enDue}`}
          icon={<Layers className="h-4 w-4" />}
          accent="indigo"
        />
        <StatCard
          label="Giờ học tuần này"
          value={fmtHours(thisWeekMinutes)}
          hint={thisWeekTarget != null
            ? `Mục tiêu ${fmtHours(thisWeekTarget)} (${thisWeekAdherence ?? 0}%)`
            : 'Vào Tiến độ để đặt mục tiêu tuần'}
          icon={<Target className="h-4 w-4" />}
          accent="emerald"
          href="#/progress/overview"
        />
        <StatCard
          label={`Tiếng Nhật (${jaLevel}) hôm nay`}
          value={ja ? `${ja.done_today}/${ja.daily_goal}` : '—'}
          hint={ja ? `Chuỗi ${ja.streak_days} ngày · ${fmtDuration(ja.study_seconds_today)}` : undefined}
          icon={<Flame className="h-4 w-4" />}
          accent="rose"
          href="#/dashboard"
        />
        <StatCard
          label="Kỳ thi gần nhất"
          value={nextExam ? `Còn ${nextExam.days_left} ngày` : 'Chưa đặt lịch'}
          hint={nextExam ? `${nextExam.title_vi} (${nextExam.exam_date})` : 'Đặt ngày thi ở trang Tiến độ'}
          icon={<CalendarClock className="h-4 w-4" />}
          accent="amber"
          href="#/progress/overview"
        />
      </div>

      {/* 3 Subject Action Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Japanese */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-base font-bold text-indigo-600 jp dark:bg-indigo-950/70 dark:text-indigo-300">日</span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tiếng Nhật · JLPT {jaLevel}</h2>
                  <p className="text-xs text-slate-500">{ja ? `${ja.exam.attempts_submitted} lượt thi · ${ja.exam.mistakes_pending} câu sai chờ ôn` : 'Đang tải…'}</p>
                </div>
              </div>
              <Tag tone={jaDue > 0 ? 'indigo' : 'emerald'}>{jaDue} đến hạn</Tag>
            </div>
            {ja && (
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs dark:bg-slate-800/60">
                <div><div className="text-slate-500">Từ vựng</div><div className="mt-0.5 font-semibold tabular-nums">{(ja.due_now.jp_vi ?? 0) + (ja.due_now.vi_jp ?? 0)}</div></div>
                <div><div className="text-slate-500">Ngữ pháp</div><div className="mt-0.5 font-semibold tabular-nums">{ja.due_by_entity.grammar ?? 0}</div></div>
                <div><div className="text-slate-500">Kanji</div><div className="mt-0.5 font-semibold tabular-nums">{ja.due_by_entity.kanji ?? 0}</div></div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="#/flashcards" className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500">
              Ôn SRS <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <a href="#/exam" className="inline-flex items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              Thi thử
            </a>
            <a href="#/dashboard" className="inline-flex items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              Chi tiết
            </a>
          </div>
        </section>

        {/* AWS DVA-C03 */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-amber-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-amber-800">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                  <Cloud className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{cert?.guide?.exam_code ?? cert?.track.short_code ?? certTrack.replace(/^AWS_/, 'AWS ')}</h2>
                  <p className="text-xs text-slate-500">{cert ? `${cert.totals.lessons_completed ?? 0}/${cert.totals.lessons} bài · ${cert.totals.verified_questions} câu verified` : 'Chứng chỉ AWS'}</p>
                </div>
              </div>
              <Tag tone={certDue > 0 ? 'amber' : 'emerald'}>{certDue} đến hạn</Tag>
            </div>
            {cert && (
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs dark:bg-slate-800/60">
                <div><div className="text-slate-500">Thẻ thuộc</div><div className="mt-0.5 font-semibold tabular-nums">{cert.srs.mastered}/{cert.srs.total}</div></div>
                <div><div className="text-slate-500">Lượt thi</div><div className="mt-0.5 font-semibold tabular-nums">{cert.exam.attempts_submitted}</div></div>
                <div><div className="text-slate-500">Lab</div><div className="mt-0.5 font-semibold tabular-nums">{cert.labs.length}</div></div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="#/cert/flashcards" className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-medium text-white hover:bg-amber-500">
              Ôn thẻ AWS <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <a href="#/cert/lessons" className="inline-flex items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              Bài học
            </a>
            <a href="#/cert/exam" className="inline-flex items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              Luyện đề
            </a>
          </div>
        </section>

        {/* English VSTEP B1 */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-teal-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-800">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300">
                  <Globe className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tiếng Anh · VSTEP B1</h2>
                  <p className="text-xs text-slate-500">Nhịp 20–30 phút/ngày · 4 kỹ năng</p>
                </div>
              </div>
              <Tag tone={enDue > 0 ? 'teal' : 'emerald'}>{enDue} đến hạn</Tag>
            </div>
            {en && (
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs dark:bg-slate-800/60">
                <div><div className="text-slate-500">Từ B1 thuộc</div><div className="mt-0.5 font-semibold tabular-nums">{en.srs.mastered}/{en.srs.total}</div></div>
                <div><div className="text-slate-500">Writing</div><div className="mt-0.5 font-semibold tabular-nums">{en.submissions.writing?.count ?? 0} bài</div></div>
                <div><div className="text-slate-500">Speaking</div><div className="mt-0.5 font-semibold tabular-nums">{en.submissions.speaking?.count ?? 0} lượt</div></div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="#/en/flashcards" className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-medium text-white hover:bg-teal-500">
              Ôn từ B1 <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <a href="#/en/lr" className="inline-flex items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              Nghe·Đọc
            </a>
            <a href="#/en/writing" className="inline-flex items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              Writing
            </a>
          </div>
        </section>
      </div>

      {/* Today's Plan (if set) */}
      <TodayPlan />

      {/* Smart Recommendations from Japanese engine */}
      {ja && ja.recommendations.length > 0 && (
        <Panel title={<span className="inline-flex items-center gap-1.5"><BookOpen className="h-4 w-4 text-indigo-500" /> Gợi ý học tiếp · Tiếng Nhật ({jaLevel})</span>}
          action={<a href="#/dashboard" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-300">Mở Tổng quan Tiếng Nhật →</a>}>
          <ol className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {ja.recommendations.slice(0, 4).map(r => (
              <li key={r.kind} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div>
                  <div className="jp font-medium text-slate-800 dark:text-slate-100">{r.title}</div>
                  <div className="text-xs text-slate-500">{r.reason}</div>
                </div>
                {r.start
                  ? <StartButton body={r.start}>Bắt đầu</StartButton>
                  : <a href={r.href} className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Mở →</a>}
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  )
}
