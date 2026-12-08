import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowUpRight, Award, Briefcase, Calendar, CheckCircle2, ChevronLeft, ChevronRight,
  Circle, Clock, Compass, Cpu, Edit3, Flame, Globe, Heart, HelpCircle, Info, Landmark, Layers,
  Map as MapIcon, Plus, RotateCcw, ShieldCheck, Sparkles, Star, Target, Trash2, TrendingUp, Wallet,
} from 'lucide-react'
import {
  api,
  type GanttBar,
  type MilestoneStatus,
  type PersonalRoadmap,
  type ProgressOverview,
  type ProgressTrack,
  type RoadmapDecision,
  type RoadmapFund,
  type RoadmapMilestone,
  type RoadmapPillar,
  type TrackId,
} from '../../api'
import { Button, ConfirmDialog, ErrorBox, Loading, Modal, Panel, Tag, toast, type TagTone } from '../../ui'

const INPUT = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'

type RoadmapTab = 'timeline' | 'gates' | 'decisions' | 'finance'

const PILLAR_META: Record<RoadmapPillar, { label: string; tone: TagTone; icon: typeof Cpu; barBg: string; dot: string }> = {
  technical: { label: 'Technical & Cloud', tone: 'indigo', icon: Cpu, barBg: 'bg-indigo-500', dot: 'bg-indigo-500' },
  language: { label: 'Ngoại ngữ', tone: 'teal', icon: Globe, barBg: 'bg-teal-500', dot: 'bg-teal-500' },
  management: { label: 'Management & PM', tone: 'amber', icon: Briefcase, barBg: 'bg-amber-500', dot: 'bg-amber-500' },
  business: { label: 'Business & Finance', tone: 'emerald', icon: Landmark, barBg: 'bg-emerald-500', dot: 'bg-emerald-500' },
  life: { label: 'Đời sống & Tài sản', tone: 'rose', icon: Heart, barBg: 'bg-rose-500', dot: 'bg-rose-500' },
}

const STATUS_META: Record<MilestoneStatus, { label: string; tone: TagTone; next: MilestoneStatus; icon: typeof Circle }> = {
  planned: { label: 'Dự kiến', tone: 'slate', next: 'in_progress', icon: Circle },
  in_progress: { label: 'Đang làm', tone: 'sky', next: 'done', icon: Clock },
  done: { label: 'Hoàn thành', tone: 'emerald', next: 'planned', icon: CheckCircle2 },
  blocked: { label: 'Bị chặn', tone: 'rose', next: 'in_progress', icon: AlertTriangle },
}

const WORKLOAD_BADGE: Record<string, { label: string; tone: TagTone }> = {
  light: { label: 'Mùa nhẹ · 12g/tuần', tone: 'emerald' },
  normal: { label: 'Bình thường · 10g/tuần', tone: 'slate' },
  mixed: { label: 'Có đợt OT · cần điều tiết', tone: 'amber' },
  high: { label: 'OT cao · 6g/tuần', tone: 'rose' },
}

function ganttBarStyle(pillar: RoadmapPillar, intensity: GanttBar['intensity']) {
  if (intensity === 'exam') {
    return 'bg-gradient-to-r from-rose-600 to-amber-500 text-white font-semibold shadow-xs ring-1 ring-rose-500/30'
  }
  const styles: Record<RoadmapPillar, Record<'light' | 'focus' | 'sprint', string>> = {
    technical: {
      light: 'bg-indigo-100/90 text-indigo-800 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800',
      focus: 'bg-indigo-500/90 text-white font-medium shadow-2xs',
      sprint: 'bg-indigo-700 text-white font-semibold shadow-xs',
    },
    language: {
      light: 'bg-teal-100/90 text-teal-800 border border-teal-200 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-800',
      focus: 'bg-teal-500/90 text-white font-medium shadow-2xs',
      sprint: 'bg-teal-700 text-white font-semibold shadow-xs',
    },
    management: {
      light: 'bg-amber-100/90 text-amber-900 border border-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
      focus: 'bg-amber-500/90 text-white font-medium shadow-2xs',
      sprint: 'bg-amber-600 text-white font-semibold shadow-xs',
    },
    business: {
      light: 'bg-emerald-100/90 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800',
      focus: 'bg-emerald-500/90 text-white font-medium shadow-2xs',
      sprint: 'bg-emerald-700 text-white font-semibold shadow-xs',
    },
    life: {
      light: 'bg-rose-100/90 text-rose-900 border border-rose-200 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800',
      focus: 'bg-rose-500/90 text-white font-medium shadow-2xs',
      sprint: 'bg-rose-600 text-white font-semibold shadow-xs',
    },
  }
  return styles[pillar][intensity]
}

const fmtVnd = (n: number | null | undefined) => {
  if (n == null) return null
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')} tỷ`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`
  return `${n.toLocaleString('vi-VN')} đ`
}

const fmtHours = (min: number) => {
  if (min <= 0) return '0p'
  const h = Math.floor(min / 60), m = min % 60
  return h ? `${h}g${m ? ` ${m}p` : ''}` : `${m}p`
}

export default function Roadmap() {
  const [data, setData] = useState<PersonalRoadmap | null>(null)
  const [ov, setOv] = useState<ProgressOverview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState<RoadmapTab>('timeline')

  // Gantt & Monthly Inspector state
  const [ganttYear, setGanttYear] = useState<'2027' | '2028'>('2027')
  const [selectedMonth, setSelectedMonth] = useState<number>(1)

  // Filters
  const [yearFilter, setYearFilter] = useState<string>('ALL')
  const [pillarFilter, setPillarFilter] = useState<RoadmapPillar | 'ALL'>('ALL')
  const [statusFilter, setStatusFilter] = useState<MilestoneStatus | 'ALL'>('ALL')

  // Milestone modal
  const [msOpen, setMsOpen] = useState(false)
  const [editingMsId, setEditingMsId] = useState<string | null>(null)
  const [mPhase, setMPhase] = useState('2027-q1')
  const [mTitle, setMTitle] = useState('')
  const [mPillar, setMPillar] = useState<RoadmapPillar>('technical')
  const [mStatus, setMStatus] = useState<MilestoneStatus>('planned')
  const [mTarget, setMTarget] = useState('')
  const [mDeliverable, setMDeliverable] = useState('')
  const [mNote, setMNote] = useState('')

  // Decision modal
  const [decOpen, setDecOpen] = useState(false)
  const [dCategory, setDCategory] = useState('Nghề nghiệp')
  const [dTitle, setDTitle] = useState('')
  const [dDecision, setDDecision] = useState('')

  // Fund modal
  const [editingFund, setEditingFund] = useState<RoadmapFund | null>(null)
  const [fCur, setFCur] = useState('')
  const [fTarget, setFTarget] = useState('')
  const [fNote, setFNote] = useState('')

  // Reset confirm
  const [resetConfirm, setResetConfirm] = useState(false)

  const reload = useCallback(() => {
    Promise.all([api.progressRoadmap(), api.progressOverview(4).catch(() => null)])
      .then(([rm, prog]) => {
        setData(rm)
        setOv(prog)
        setErr(null)
      })
      .catch(setErr)
  }, [])

  useEffect(() => { reload() }, [reload])

  const persist = useCallback(async (next: PersonalRoadmap, message?: string) => {
    setData(next)
    setSaving(true)
    try {
      const saved = await api.saveProgressRoadmap(next)
      setData(saved)
      if (message) toast(message)
    } catch (e) {
      toast(`Lỗi lưu lộ trình: ${e instanceof Error ? e.message : String(e)}`, 'error')
      reload()
    } finally {
      setSaving(false)
    }
  }, [reload])

  const trackMap = useMemo(() => {
    const m = new Map<TrackId, ProgressTrack>()
    for (const t of ov?.tracks ?? []) m.set(t.track, t)
    return m
  }, [ov])

  const years = useMemo(() => {
    if (!data) return []
    return Array.from(new Set(data.phases.map(p => p.year)))
  }, [data])

  const stats = useMemo(() => {
    if (!data) return { total: 0, done: 0, inProgress: 0, blocked: 0, pct: 0, openDecisions: 0 }
    const total = data.milestones.length
    const done = data.milestones.filter(m => m.status === 'done').length
    const inProgress = data.milestones.filter(m => m.status === 'in_progress').length
    const blocked = data.milestones.filter(m => m.status === 'blocked').length
    const pct = total ? Math.round((done / total) * 100) : 0
    const openDecisions = data.decisions.filter(d => d.status === 'open').length
    return { total, done, inProgress, blocked, pct, openDecisions }
  }, [data])

  if (err) return <ErrorBox error={err} />
  if (!data) return <Loading />

  const lastWeekIdx = (ov?.weeks.length ?? 0) - 1
  const thisWeekMinutes = lastWeekIdx >= 0
    ? (ov?.tracks ?? []).reduce((a, t) => a + (t.weeks[lastWeekIdx]?.total_minutes ?? 0), 0)
    : 0
  const upcomingExam = (ov?.tracks ?? [])
    .filter(t => t.days_left !== null && t.days_left >= 0)
    .sort((a, b) => (a.days_left ?? 9999) - (b.days_left ?? 9999))[0]

  const yearGantt = data.gantt_tracks?.[ganttYear] ?? []
  const yearMonths = data.monthly_plans?.[ganttYear] ?? []
  const activeMonthPlan = yearMonths.find(m => m.month === selectedMonth) ?? yearMonths[0] ?? null

  // --- Handlers ---
  const openAddMilestone = (phaseId?: string) => {
    setEditingMsId(null)
    setMPhase(phaseId ?? data.phases[0]?.id ?? '2027-q1')
    setMTitle('')
    setMPillar('technical')
    setMStatus('planned')
    setMTarget('')
    setMDeliverable('')
    setMNote('')
    setMsOpen(true)
  }

  const openEditMilestone = (m: RoadmapMilestone) => {
    setEditingMsId(m.id)
    setMPhase(m.phase_id)
    setMTitle(m.title)
    setMPillar(m.pillar)
    setMStatus(m.status)
    setMTarget(m.target_date ?? '')
    setMDeliverable(m.deliverable ?? '')
    setMNote(m.note ?? '')
    setMsOpen(true)
  }

  const saveMilestone = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mTitle.trim()) return
    let milestones: RoadmapMilestone[]
    if (editingMsId) {
      milestones = data.milestones.map(m => m.id === editingMsId ? {
        ...m,
        phase_id: mPhase,
        title: mTitle.trim(),
        pillar: mPillar,
        status: mStatus,
        target_date: mTarget.trim() || null,
        deliverable: mDeliverable.trim() || null,
        note: mNote.trim() || null,
      } : m)
    } else {
      const id = `m-user-${Date.now()}`
      milestones = [...data.milestones, {
        id,
        phase_id: mPhase,
        title: mTitle.trim(),
        pillar: mPillar,
        status: mStatus,
        target_date: mTarget.trim() || null,
        deliverable: mDeliverable.trim() || null,
        hub_href: null,
        track: null,
        note: mNote.trim() || null,
      }]
    }
    setMsOpen(false)
    await persist({ ...data, milestones }, editingMsId ? 'Đã cập nhật cột mốc' : 'Đã thêm cột mốc mới')
  }

  const cycleStatus = async (m: RoadmapMilestone) => {
    const nextStatus = STATUS_META[m.status].next
    const milestones = data.milestones.map(x => x.id === m.id ? { ...x, status: nextStatus } : x)
    await persist({ ...data, milestones }, `${m.title}: ${STATUS_META[nextStatus].label}`)
  }

  const setMilestoneStatus = async (m: RoadmapMilestone, status: MilestoneStatus) => {
    const milestones = data.milestones.map(x => x.id === m.id ? { ...x, status } : x)
    await persist({ ...data, milestones })
  }

  const deleteMilestone = async (id: string) => {
    const milestones = data.milestones.filter(m => m.id !== id)
    await persist({ ...data, milestones }, 'Đã xoá cột mốc')
  }

  const updateDecision = async (id: string, patch: Partial<RoadmapDecision>) => {
    const decisions = data.decisions.map(d => d.id === id ? { ...d, ...patch } : d)
    await persist({ ...data, decisions }, 'Đã lưu quyết định')
  }

  const addDecision = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dTitle.trim()) return
    const decisions: RoadmapDecision[] = [...data.decisions, {
      id: `d-user-${Date.now()}`,
      category: dCategory.trim() || 'Khác',
      title: dTitle.trim(),
      status: dDecision.trim() ? 'decided' : 'open',
      decision: dDecision.trim(),
    }]
    setDTitle(''); setDDecision(''); setDecOpen(false)
    await persist({ ...data, decisions }, 'Đã thêm câu hỏi / quyết định')
  }

  const openEditFund = (f: RoadmapFund) => {
    setEditingFund(f)
    setFCur(f.current_vnd != null ? String(f.current_vnd) : '')
    setFTarget(f.target_vnd != null ? String(f.target_vnd) : '')
    setFNote(f.note ?? '')
  }

  const saveFund = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingFund) return
    const curVal = fCur.trim() === '' ? null : Math.max(0, Math.round(Number(fCur)))
    const tgtVal = fTarget.trim() === '' ? null : Math.max(0, Math.round(Number(fTarget)))
    const funds = data.funds.map(f => f.id === editingFund.id ? {
      ...f,
      current_vnd: Number.isNaN(curVal as number) ? null : curVal,
      target_vnd: Number.isNaN(tgtVal as number) ? null : tgtVal,
      note: fNote.trim(),
    } : f)
    setEditingFund(null)
    await persist({ ...data, funds }, 'Đã cập nhật quỹ mục tiêu')
  }

  const doReset = async () => {
    setResetConfirm(false)
    try {
      const fresh = await api.resetProgressRoadmap()
      setData(fresh)
      toast('Đã khôi phục lộ trình chuẩn v2')
    } catch (e) {
      toast(`Lỗi: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }

  const visiblePhases = data.phases.filter(p => yearFilter === 'ALL' || p.year === yearFilter)

  const TABS: { id: RoadmapTab; label: string; icon: typeof MapIcon; badge?: string }[] = [
    { id: 'timeline', label: 'Biểu đồ & Kế hoạch tháng', icon: MapIcon, badge: `${stats.done}/${stats.total}` },
    { id: 'gates', label: 'Quy tắc chuyển pha', icon: ShieldCheck },
    { id: 'decisions', label: 'Quyết định & Câu hỏi mở', icon: HelpCircle, badge: stats.openDecisions > 0 ? `${stats.openDecisions} mở` : undefined },
    { id: 'finance', label: 'Tài chính & Mục tiêu', icon: Wallet },
  ]

  return (
    <div className="animate-fade-in space-y-6">
      {/* HERO BANNER */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-700 p-6 text-white shadow-md sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-emerald-300/15 blur-3xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-xs">
                <Award className="h-3.5 w-3.5 text-amber-300" />
                <span>Hiện tại: <b>{data.profile.current_role ?? 'Senior Software Engineer'}</b></span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/35 px-3 py-1 text-xs font-medium backdrop-blur-xs">
                <Compass className="h-3.5 w-3.5 text-emerald-200" />
                <span>2027–2028: Tech Lead / System Builder</span>
              </span>
              {saving && <span className="animate-pulse text-xs text-emerald-200">· Đang lưu…</span>}
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Lộ trình Phát triển Cá nhân
            </h1>
            <p className="text-sm leading-relaxed text-emerald-50/95">
              {data.vision.summary}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-emerald-100/90">
              <span className="rounded-lg bg-white/10 px-2.5 py-1">Tuổi {data.profile.age} · {data.profile.experience_years} năm KN</span>
              <span className="rounded-lg bg-white/10 px-2.5 py-1">Quỹ giờ: {data.profile.weekly_hours_target}</span>
              <span className="rounded-lg bg-white/10 px-2.5 py-1">{data.profile.environment}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => openAddMilestone()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-xs transition-transform hover:-translate-y-0.5 hover:bg-emerald-50">
              <Plus className="h-3.5 w-3.5" /> Thêm cột mốc
            </button>
            <a href="#/progress/overview"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-medium text-white backdrop-blur-xs hover:bg-white/20">
              <TrendingUp className="h-3.5 w-3.5" /> Tiến độ tuần
            </a>
            <button type="button" onClick={() => setResetConfirm(true)} title="Khôi phục dữ liệu mặc định"
              className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 p-2 text-xs text-white/85 hover:bg-white/20">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Hero KPI strip */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <div className="flex items-center justify-between text-xs text-emerald-100">
              <span>Tiến độ cột mốc</span>
              <span className="font-bold tabular-nums">{stats.pct}%</span>
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums">{stats.done} / {stats.total}</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-white transition-all duration-300" style={{ width: `${stats.pct}%` }} />
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <div className="text-xs text-emerald-100">Đang triển khai</div>
            <div className="mt-1 text-xl font-bold tabular-nums">{stats.inProgress} cột mốc</div>
            <div className="mt-1 text-xs text-emerald-100/80">
              {stats.blocked > 0 ? `${stats.blocked} mục đang bị chặn` : 'Không có mục bị chặn'}
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <div className="text-xs text-emerald-100">Kỳ thi gần nhất</div>
            <div className="mt-1 text-xl font-bold tabular-nums">
              {upcomingExam ? `Còn ${upcomingExam.days_left} ngày` : 'Chưa đặt lịch'}
            </div>
            <div className="mt-1 truncate text-xs text-emerald-100/80">
              {upcomingExam ? `${upcomingExam.title_vi} (${upcomingExam.exam_date})` : 'Đặt ngày thi ở Tiến độ tuần'}
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <div className="text-xs text-emerald-100">Giờ học tuần này</div>
            <div className="mt-1 text-xl font-bold tabular-nums">{fmtHours(thisWeekMinutes)}</div>
            <div className="mt-1 text-xs text-emerald-100/80">
              Chuẩn 10g · OT 6g · Nhẹ 12g
            </div>
          </div>
        </div>
      </section>

      {/* SUB-NAVIGATION TABS */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800" role="tablist">
        {TABS.map(t => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button key={t.id} type="button" role="tab" aria-selected={active} onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${active
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
              {t.badge && (
                <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${active
                  ? 'bg-emerald-200/80 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100'
                  : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                  {t.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ==================== TAB 1: GANTT + MONTHLY + TIMELINE ==================== */}
      {tab === 'timeline' && (
        <div className="space-y-6">
          {/* 1. INTERACTIVE 12-MONTH GANTT CHART */}
          <Panel
            title={
              <span className="flex items-center gap-2">
                <span>Biểu đồ giai đoạn theo tháng (Gantt {ganttYear})</span>
                <Tag tone="indigo">Bấm vào T1–T12 để xem chi tiết</Tag>
              </span>
            }
            action={
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                {(['2027', '2028'] as const).map(y => (
                  <button key={y} type="button" onClick={() => setGanttYear(y)}
                    className={`rounded-lg px-3 py-1 font-semibold transition-colors ${ganttYear === y
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>
                    Năm {y}
                  </button>
                ))}
              </div>
            }
          >
            {/* Legend */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm border border-teal-300 bg-teal-100 dark:border-teal-800 dark:bg-teal-950" />Duy trì / Học nền</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-indigo-500" />Trọng tâm / Thực hành</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-teal-700" />Nước rút / Sprint</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-gradient-to-r from-rose-600 to-amber-500" />Tháng thi</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" />OT cao (6g/tuần)</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />Mùa nhẹ (12g/tuần)</span>
              </div>
            </div>

            {/* Gantt Scroll Container */}
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[820px] space-y-1.5">
                {/* Quarter Labels */}
                <div className="grid grid-cols-[155px_repeat(4,1fr)] gap-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <div className="text-left pl-1">Mạch học tập</div>
                  <div className="rounded-md bg-slate-100/80 py-0.5 dark:bg-slate-800/70">Q1 (T1–T3)</div>
                  <div className="rounded-md bg-slate-100/80 py-0.5 dark:bg-slate-800/70">Q2 (T4–T6)</div>
                  <div className="rounded-md bg-slate-100/80 py-0.5 dark:bg-slate-800/70">Q3 (T7–T9)</div>
                  <div className="rounded-md bg-slate-100/80 py-0.5 dark:bg-slate-800/70">Q4 (T10–T12)</div>
                </div>

                {/* Month Selector & Hour Budget Row */}
                <div className="grid grid-cols-[155px_repeat(12,minmax(0,1fr))] items-stretch gap-1">
                  <div className="flex flex-col justify-center rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    <span>Tháng &amp; Quỹ giờ</span>
                    <span className="text-[10px] font-normal text-slate-400">giờ học / tuần</span>
                  </div>
                  {yearMonths.map(mp => {
                    const isSel = mp.month === selectedMonth
                    const isHigh = mp.workload === 'high'
                    const isLight = mp.workload === 'light'
                    return (
                      <button key={mp.month} type="button" onClick={() => setSelectedMonth(mp.month)}
                        title={mp.workload_reason}
                        className={`flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition-all ${
                          isSel
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/30'
                            : isHigh
                              ? 'border-rose-200 bg-rose-50/80 text-rose-800 hover:border-rose-400 dark:border-rose-900/70 dark:bg-rose-950/35 dark:text-rose-200'
                              : isLight
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:border-emerald-400 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                        }`}>
                        <span className="text-xs font-bold tabular-nums">T{mp.month}</span>
                        <span className={`mt-0.5 text-[10px] font-semibold tabular-nums ${isSel ? 'text-emerald-100' : ''}`}>
                          {mp.hours_per_week}g {isHigh ? '· OT' : isLight ? '· Nhẹ' : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Swimlanes */}
                {yearGantt.map(track => {
                  const pm = PILLAR_META[track.pillar]
                  const Icon = pm.icon
                  return (
                    <div key={track.id} className="grid grid-cols-[155px_1fr] items-center gap-1 rounded-xl border border-slate-100 bg-slate-50/40 p-1 dark:border-slate-800/80 dark:bg-slate-800/20">
                      <div className="flex items-center justify-between gap-1.5 px-2 py-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${pm.dot}`} />
                          <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{track.label}</span>
                        </div>
                        {track.hub_href && (
                          <a href={track.hub_href} title={`Mở ${track.label}`} className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      <div className="relative grid grid-cols-12 gap-1 py-1">
                        {/* Vertical guide lines + highlight selected month */}
                        {Array.from({ length: 12 }, (_, idx) => {
                          const m = idx + 1
                          const isHigh = data.profile.ot_high_months.includes(m)
                          const isSel = m === selectedMonth
                          return (
                            <div key={m} style={{ gridColumn: `${m} / ${m + 1}`, gridRow: 1 }}
                              onClick={() => setSelectedMonth(m)}
                              className={`h-8 cursor-pointer rounded-lg transition-colors ${
                                isSel
                                  ? 'bg-emerald-500/12 ring-1 ring-emerald-500/40'
                                  : isHigh
                                    ? 'bg-rose-500/5'
                                    : 'hover:bg-slate-200/40 dark:hover:bg-slate-700/30'
                              }`} />
                          )
                        })}

                        {/* Bars */}
                        {track.bars.map((bar, bi) => (
                          <button key={bi} type="button"
                            onClick={() => setSelectedMonth(bar.start)}
                            title={`${bar.label}${bar.note ? ` — ${bar.note}` : ''}`}
                            style={{ gridColumn: `${bar.start} / ${bar.end + 1}`, gridRow: 1 }}
                            className={`z-10 my-0.5 flex h-7 items-center gap-1 overflow-hidden rounded-lg px-2 text-left text-[11px] transition-transform hover:scale-[1.01] ${ganttBarStyle(track.pillar, bar.intensity)}`}>
                            {bar.intensity === 'exam' && <Star className="h-3 w-3 shrink-0 fill-current" />}
                            <span className="truncate">{bar.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* OT Explanation Box */}
            {data.profile.ot_explanation && (
              <div className="mt-4 grid gap-2.5 text-xs md:grid-cols-2">
                <div className="flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/60 p-3 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                  <Flame className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <div>
                    <span className="font-semibold">Vì sao tháng 3 &amp; giữa tháng 12 giảm tải (6g/tuần)?</span>
                    <p className="mt-0.5 leading-relaxed opacity-90">{data.profile.ot_explanation.high}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <span className="font-semibold">Vì sao tháng 4–5 &amp; 8–10 tăng tốc (12g/tuần)?</span>
                    <p className="mt-0.5 leading-relaxed opacity-90">{data.profile.ot_explanation.light}</p>
                  </div>
                </div>
              </div>
            )}

            {/* SELECTED MONTH INSPECTOR */}
            {activeMonthPlan && (
              <div className="mt-5 rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/50 via-white to-slate-50 p-4 shadow-2xs dark:border-emerald-900/60 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-emerald-600 px-3 py-1 text-sm font-bold text-white">
                      Tháng {activeMonthPlan.month}/{ganttYear}
                    </span>
                    <Tag tone={WORKLOAD_BADGE[activeMonthPlan.workload]?.tone ?? 'slate'}>
                      {WORKLOAD_BADGE[activeMonthPlan.workload]?.label}
                    </Tag>
                    {activeMonthPlan.exam && (
                      <Tag tone="rose">
                        <Star className="h-3 w-3 fill-current" /> Thi {activeMonthPlan.exam}
                      </Tag>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setSelectedMonth(m => m > 1 ? m - 1 : 12)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" aria-label="Tháng trước">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => setSelectedMonth(m => m < 12 ? m + 1 : 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" aria-label="Tháng sau">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-start gap-2 rounded-xl bg-white/90 p-2.5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span><b className="text-slate-800 dark:text-slate-100">Nhịp công việc:</b> {activeMonthPlan.workload_reason}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Trọng tâm chính</span>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-50">{activeMonthPlan.primary_focus}</p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200/70 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-semibold text-slate-500">Duy trì song song</div>
                        <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-200">{activeMonthPlan.maintenance}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200/70 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-semibold text-slate-500">Đầu ra cuối tháng</div>
                        <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-200">{activeMonthPlan.deliverable}</p>
                      </div>
                    </div>
                  </div>

                  {/* Weekly Hour Allocation Bar */}
                  <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/90">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">Phân bổ quỹ giờ / tuần</span>
                        <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{activeMonthPlan.hours_per_week} giờ</span>
                      </div>

                      {/* Stacked bar */}
                      <div className="mt-2.5 flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        {activeMonthPlan.allocations.map((a, idx) => (
                          <div key={idx}
                            title={`${a.label}: ${a.hours}g/tuần`}
                            className={`h-full transition-all ${PILLAR_META[a.pillar].barBg} ${idx > 0 ? 'border-l border-white/60 dark:border-slate-900' : ''}`}
                            style={{ width: `${(a.hours / activeMonthPlan.hours_per_week) * 100}%` }} />
                        ))}
                      </div>

                      <ul className="mt-3 space-y-1.5 text-xs">
                        {activeMonthPlan.allocations.map((a, idx) => (
                          <li key={idx} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                              <span className={`h-2.5 w-2.5 rounded-full ${PILLAR_META[a.pillar].dot}`} />
                              <span>{a.label}</span>
                            </span>
                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {a.hours}g <span className="font-normal text-slate-400">({Math.round((a.hours / activeMonthPlan.hours_per_week) * 100)}%)</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-slate-800">
                      Tổng giờ các môn luôn khớp đúng quỹ {activeMonthPlan.hours_per_week}g/tuần của tháng {activeMonthPlan.month}.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </Panel>

          {/* 2. CAREER PROGRESSION & 3 PILLARS */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Lộ trình thăng tiến vai trò (từ Senior hiện tại)">
              <div className="space-y-2.5">
                {data.vision.stages.map(s => (
                  <div key={s.id} className={`rounded-2xl border p-3 transition-colors ${
                    s.completed
                      ? 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40'
                      : s.active
                        ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-700 dark:bg-emerald-950/30'
                        : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/50'
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{s.period}</span>
                      {s.completed && <Tag tone="indigo">Vai trò hiện tại ✓</Tag>}
                      {s.active && <Tag tone="emerald">Mục tiêu 2027–2028</Tag>}
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">{s.role}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{s.focus}</p>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="3 Trụ cột năng lực cốt lõi">
              <div className="space-y-2.5">
                {data.vision.pillars.map((p, i) => {
                  const colors = [
                    'from-indigo-50/80 to-white border-indigo-200/80 dark:from-indigo-950/40 dark:to-slate-900 dark:border-indigo-900/60',
                    'from-amber-50/80 to-white border-amber-200/80 dark:from-amber-950/40 dark:to-slate-900 dark:border-amber-900/60',
                    'from-emerald-50/80 to-white border-emerald-200/80 dark:from-emerald-950/40 dark:to-slate-900 dark:border-emerald-900/60',
                  ][i % 3]
                  return (
                    <div key={p.id} className={`rounded-2xl border bg-gradient-to-r p-3.5 ${colors}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-50">{p.title}</span>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{p.subtitle}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{p.desc}</p>
                    </div>
                  )
                })}
              </div>
            </Panel>
          </div>

          {/* 3. FILTER BAR FOR QUARTERLY MILESTONES */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-500">Cột mốc theo quý:</span>
              {(['ALL', ...years] as const).map(y => (
                <button key={y} type="button" onClick={() => setYearFilter(y)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${yearFilter === y
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}>
                  {y === 'ALL' ? 'Tất cả' : y}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Lọc theo trụ cột" value={pillarFilter}
                onChange={e => setPillarFilter(e.target.value as RoadmapPillar | 'ALL')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="ALL">Mọi trụ cột</option>
                {(Object.keys(PILLAR_META) as RoadmapPillar[]).map(k => (
                  <option key={k} value={k}>{PILLAR_META[k].label}</option>
                ))}
              </select>
              <select aria-label="Lọc theo trạng thái" value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as MilestoneStatus | 'ALL')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="ALL">Mọi trạng thái</option>
                {(Object.keys(STATUS_META) as MilestoneStatus[]).map(k => (
                  <option key={k} value={k}>{STATUS_META[k].label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 4. VERTICAL TIMELINE OF QUARTERS */}
          <div className="relative space-y-5 pl-6 before:absolute before:bottom-4 before:left-2.5 before:top-4 before:w-0.5 before:bg-gradient-to-b before:from-emerald-500 before:via-teal-400 before:to-slate-200 dark:before:to-slate-800">
            {visiblePhases.map(phase => {
              const allPhaseMs = data.milestones.filter(m => m.phase_id === phase.id)
              const filteredMs = allPhaseMs.filter(m =>
                (pillarFilter === 'ALL' || m.pillar === pillarFilter) &&
                (statusFilter === 'ALL' || m.status === statusFilter)
              )
              if ((pillarFilter !== 'ALL' || statusFilter !== 'ALL') && filteredMs.length === 0) return null

              const doneCount = allPhaseMs.filter(m => m.status === 'done').length
              const inProgCount = allPhaseMs.filter(m => m.status === 'in_progress').length
              const phasePct = allPhaseMs.length ? Math.round((doneCount / allPhaseMs.length) * 100) : 0
              const wl = WORKLOAD_BADGE[phase.workload_level] ?? WORKLOAD_BADGE.normal

              return (
                <div key={phase.id} className="relative">
                  <span className={`absolute -left-6 top-5 flex h-5 w-5 items-center justify-center rounded-full border-2 bg-white dark:bg-slate-950 ${
                    phasePct === 100 && allPhaseMs.length > 0
                      ? 'border-emerald-500 text-emerald-600'
                      : inProgCount > 0
                        ? 'border-indigo-500 text-indigo-600'
                        : 'border-slate-300 text-slate-400 dark:border-slate-700'
                  }`}>
                    <span className={`h-2 w-2 rounded-full ${
                      phasePct === 100 && allPhaseMs.length > 0
                        ? 'bg-emerald-500'
                        : inProgCount > 0
                          ? 'bg-indigo-500'
                          : 'bg-slate-300 dark:bg-slate-700'
                    }`} />
                  </span>

                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/95 dark:hover:border-slate-700">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                            {phase.period}
                          </span>
                          <span className="text-xs text-slate-500">{phase.date_range}</span>
                          <Tag tone={wl.tone}>{wl.label}</Tag>
                        </div>
                        <h2 className="mt-2 text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
                          {phase.title}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1"><Flame className="h-3.5 w-3.5 text-amber-500" /> {phase.workload_note}</span>
                          {phase.budget_note && (
                            <span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5 text-emerald-500" /> {phase.budget_note}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="text-right text-xs">
                          <div className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{doneCount}/{allPhaseMs.length} xong</div>
                          <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${phasePct}%` }} />
                          </div>
                        </div>
                        <Button size="sm" onClick={() => openAddMilestone(phase.id)} title="Thêm cột mốc vào quý này">
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {filteredMs.map(m => {
                        const pm = PILLAR_META[m.pillar]
                        const sm = STATUS_META[m.status]
                        const StatusIcon = sm.icon
                        const PillarIcon = pm.icon
                        const linkedTrack = m.track ? trackMap.get(m.track) : undefined

                        return (
                          <div key={m.id} className={`group flex flex-col justify-between rounded-2xl border p-3.5 transition-all ${
                            m.status === 'done'
                              ? 'border-emerald-200/80 bg-emerald-50/35 dark:border-emerald-900/50 dark:bg-emerald-950/15'
                              : m.status === 'in_progress'
                                ? 'border-sky-200/90 bg-sky-50/30 dark:border-sky-900/60 dark:bg-sky-950/15'
                                : m.status === 'blocked'
                                  ? 'border-rose-200 bg-rose-50/30 dark:border-rose-900/60 dark:bg-rose-950/15'
                                  : 'border-slate-200/80 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30'
                          }`}>
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <button type="button" onClick={() => cycleStatus(m)} title="Bấm để chuyển nhanh trạng thái"
                                  className="mt-0.5 shrink-0 text-slate-400 transition-transform hover:scale-110">
                                  <StatusIcon className={`h-5 w-5 ${
                                    m.status === 'done' ? 'text-emerald-600 dark:text-emerald-400'
                                      : m.status === 'in_progress' ? 'text-sky-600 dark:text-sky-400'
                                        : m.status === 'blocked' ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-slate-400'
                                  }`} />
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div className={`text-sm font-semibold leading-snug ${m.status === 'done' ? 'text-slate-500 line-through dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                                    {m.title}
                                  </div>
                                  {m.deliverable && (
                                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                      <span className="font-medium text-slate-500 dark:text-slate-400">Đầu ra:</span> {m.deliverable}
                                    </p>
                                  )}
                                  {m.note && (
                                    <p className="mt-1 text-xs italic text-slate-500 dark:text-slate-400">{m.note}</p>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                                  <button type="button" onClick={() => openEditMilestone(m)} title="Sửa cột mốc"
                                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button type="button" onClick={() => deleteMilestone(m.id)} title="Xoá cột mốc"
                                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 dark:border-slate-800/80">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Tag tone={pm.tone}><PillarIcon className="h-3 w-3" /> {pm.label}</Tag>
                                {m.target_date && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums text-slate-500">
                                    <Calendar className="h-3 w-3" /> {m.target_date}
                                  </span>
                                )}
                                {linkedTrack?.days_left != null && linkedTrack.days_left >= 0 && (
                                  <Tag tone="amber">Còn {linkedTrack.days_left} ngày</Tag>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <select aria-label="Trạng thái cột mốc" value={m.status}
                                  onChange={e => setMilestoneStatus(m, e.target.value as MilestoneStatus)}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  {(Object.keys(STATUS_META) as MilestoneStatus[]).map(st => (
                                    <option key={st} value={st}>{STATUS_META[st].label}</option>
                                  ))}
                                </select>
                                {m.hub_href && (
                                  <a href={m.hub_href}
                                    className="inline-flex items-center gap-0.5 rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900">
                                    Học ngay <ArrowUpRight className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: PHASE GATES & READINESS ==================== */}
      {tab === 'gates' && (
        <div className="space-y-6">
          <Panel title="4 Quy tắc chuyển pha (không chuyển chỉ vì đến ngày trên lịch)">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { n: '01', title: 'Mock test ổn định', desc: 'Đạt ngưỡng đỗ liên tiếp qua các đề thi thử chuẩn (không tính ăn may 1 lần).', icon: Target, cls: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300' },
                { n: '02', title: 'Tự giải thích được', desc: 'Có thể trình bày lại kiến thức, trade-off và cách xử lý bằng lời của chính mình.', icon: Sparkles, cls: 'text-teal-600 bg-teal-50 dark:bg-teal-950/60 dark:text-teal-300' },
                { n: '03', title: 'Có sản phẩm / Lab minh chứng', desc: 'Mỗi chứng chỉ gắn với ít nhất 1 lab thực hành, repo hoặc bài viết/báo cáo thật.', icon: Layers, cls: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300' },
                { n: '04', title: 'Ngân sách & sức khỏe cho phép', desc: 'Tách riêng quỹ học tập; giảm tải vào tháng OT cao (T3 chốt FY, giữa T12) để bền bỉ dài hạn.', icon: Heart, cls: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300' },
              ].map(rule => {
                const Icon = rule.icon
                return (
                  <div key={rule.n} className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/30">
                    <div className="flex items-center justify-between">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${rule.cls}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-400">GATE {rule.n}</span>
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">{rule.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{rule.desc}</p>
                  </div>
                )
              })}
            </div>
          </Panel>

          <Panel title="Trạng thái chuyển pha trực tiếp từ Learning Hub"
            action={<a href="#/progress/overview" className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400">Cập nhật tự đánh giá &amp; Lab →</a>}>
            {!ov ? (
              <p className="text-sm text-slate-500">Không tải được dữ liệu tiến độ môn học.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {ov.tracks.map(t => {
                  const passedCount = t.checklist.filter(c => c.value === true).length
                  return (
                    <div key={t.track} className="rounded-2xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{t.title_vi}</div>
                          <div className="text-xs text-slate-500">
                            {t.exam_date ? `Ngày thi: ${t.exam_date}` : 'Chưa đặt ngày thi'} · {t.labs.length} lab minh chứng
                          </div>
                        </div>
                        <Tag tone={passedCount === t.checklist.length ? 'emerald' : passedCount > 0 ? 'amber' : 'slate'}>
                          {passedCount}/{t.checklist.length} đạt
                        </Tag>
                      </div>
                      <ul className="mt-3 space-y-2 text-xs">
                        {t.checklist.map(c => (
                          <li key={c.key} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                            <span className="font-medium text-slate-700 dark:text-slate-200">{c.label}</span>
                            <Tag tone={c.value === true ? 'emerald' : c.value === false ? 'rose' : 'slate'}>
                              {c.value === true ? 'Đạt' : c.value === false ? 'Chưa đạt' : 'Chưa đủ dữ liệu'}
                            </Tag>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ==================== TAB 3: DECISIONS & OPEN QUESTIONS ==================== */}
      {tab === 'decisions' && (
        <Panel title="Quyết định đã chốt & Câu hỏi cần xác nhận"
          action={<Button kind="primary" size="sm" onClick={() => setDecOpen(true)}><Plus className="h-3.5 w-3.5" /> Thêm mục</Button>}>
          <p className="mb-4 text-xs text-slate-500">
            Đồng bộ từ <code>08_decisions_and_open_questions.md</code>. Ghi lại câu trả lời sau khi xác minh chính sách công ty hoặc làm bài test đầu vào để khoá kế hoạch 2027–2028.
          </p>
          <div className="space-y-3">
            {data.decisions.map(d => (
              <DecisionRow key={d.id} item={d} onSave={patch => updateDecision(d.id, patch)}
                onDelete={() => persist({ ...data, decisions: data.decisions.filter(x => x.id !== d.id) }, 'Đã xoá mục')} />
            ))}
          </div>
        </Panel>
      )}

      {/* ==================== TAB 4: FINANCE & LIFE GOALS ==================== */}
      {tab === 'finance' && (
        <div className="space-y-4">
          <Panel title="Quỹ tài chính & Mục tiêu đời sống"
            action={<span className="text-xs text-slate-500">Ô chưa nhập luôn giữ là <i>chưa nhập</i>, không tính là 0</span>}>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {data.funds.map(f => {
                const cur = fmtVnd(f.current_vnd)
                const tgt = fmtVnd(f.target_vnd)
                const pct = f.current_vnd != null && f.target_vnd != null && f.target_vnd > 0
                  ? Math.min(100, Math.round((f.current_vnd / f.target_vnd) * 100))
                  : null

                return (
                  <div key={f.id} className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/30">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{f.name}</h3>
                          <p className="mt-0.5 text-xs text-slate-500">{f.horizon}</p>
                        </div>
                        <button type="button" onClick={() => openEditFund(f)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Cập nhật
                        </button>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-white p-2.5 text-xs dark:bg-slate-900">
                        <div>
                          <div className="text-slate-400">Hiện có</div>
                          <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {cur ?? <span className="font-normal italic text-slate-400">chưa nhập</span>}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Mục tiêu</div>
                          <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {tgt ?? <span className="font-normal italic text-slate-400">chưa nhập</span>}
                          </div>
                        </div>
                      </div>

                      {pct !== null && (
                        <div className="mt-2.5">
                          <div className="mb-1 flex justify-between text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            <span>Tiến độ quỹ</span>
                            <span className="tabular-nums">{pct}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )}
                    </div>

                    {f.note && <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{f.note}</p>}
                  </div>
                )
              })}
            </div>
          </Panel>
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      <Modal open={msOpen} onClose={() => setMsOpen(false)} title={editingMsId ? 'Sửa cột mốc lộ trình' : 'Thêm cột mốc mới'}>
        <form onSubmit={saveMilestone} className="space-y-3 text-sm">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Giai đoạn / Quý</span>
            <select value={mPhase} onChange={e => setMPhase(e.target.value)} className={INPUT}>
              {data.phases.map(p => <option key={p.id} value={p.id}>{p.period} — {p.title}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Tên cột mốc / Mục tiêu</span>
            <input required value={mTitle} onChange={e => setMTitle(e.target.value)} className={INPUT} placeholder="vd: Xây ứng dụng AI RAG hỗ trợ đọc spec tiếng Nhật" />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Trụ cột</span>
              <select value={mPillar} onChange={e => setMPillar(e.target.value as RoadmapPillar)} className={INPUT}>
                {(Object.keys(PILLAR_META) as RoadmapPillar[]).map(k => <option key={k} value={k}>{PILLAR_META[k].label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Trạng thái</span>
              <select value={mStatus} onChange={e => setMStatus(e.target.value as MilestoneStatus)} className={INPUT}>
                {(Object.keys(STATUS_META) as MilestoneStatus[]).map(k => <option key={k} value={k}>{STATUS_META[k].label}</option>)}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Mốc thời gian dự kiến (tuỳ chọn)</span>
            <input value={mTarget} onChange={e => setMTarget(e.target.value)} className={INPUT} placeholder="vd: 2027-08 hoặc Q3/2027" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Đầu ra / Minh chứng kỳ vọng</span>
            <textarea rows={2} value={mDeliverable} onChange={e => setMDeliverable(e.target.value)} className={INPUT} placeholder="Sản phẩm, điểm mock hoặc tài liệu chứng minh hoàn thành..." />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Ghi chú thêm</span>
            <input value={mNote} onChange={e => setMNote(e.target.value)} className={INPUT} placeholder="Rủi ro, lưu ý OT, chi phí..." />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setMsOpen(false)}>Huỷ</Button>
            <Button type="submit" kind="primary" disabled={saving}>{editingMsId ? 'Lưu thay đổi' : 'Thêm cột mốc'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={decOpen} onClose={() => setDecOpen(false)} title="Thêm câu hỏi / quyết định cần chốt">
        <form onSubmit={addDecision} className="space-y-3 text-sm">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Nhóm</span>
            <input value={dCategory} onChange={e => setDCategory(e.target.value)} className={INPUT} placeholder="Chứng chỉ, Tiếng Anh, Tài chính..." />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Nội dung cần xác nhận</span>
            <input required value={dTitle} onChange={e => setDTitle(e.target.value)} className={INPUT} placeholder="vd: Xác nhận lịch thi JLPT N4 kỳ tháng 7/2027" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Quyết định / Ghi chú (để trống nếu chưa chốt)</span>
            <textarea rows={2} value={dDecision} onChange={e => setDDecision(e.target.value)} className={INPUT} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setDecOpen(false)}>Huỷ</Button>
            <Button type="submit" kind="primary">Thêm</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editingFund)} onClose={() => setEditingFund(null)} title={`Cập nhật · ${editingFund?.name ?? ''}`}>
        <form onSubmit={saveFund} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Hiện có (VNĐ · để trống = chưa nhập)</span>
              <input type="number" min={0} step={100000} value={fCur} onChange={e => setFCur(e.target.value)} className={INPUT} placeholder="chưa nhập" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Mục tiêu (VNĐ · để trống = chưa nhập)</span>
              <input type="number" min={0} step={100000} value={fTarget} onChange={e => setFTarget(e.target.value)} className={INPUT} placeholder="chưa nhập" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Ghi chú</span>
            <textarea rows={2} value={fNote} onChange={e => setFNote(e.target.value)} className={INPUT} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setEditingFund(null)}>Huỷ</Button>
            <Button type="submit" kind="primary">Lưu quỹ</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirm}
        onCancel={() => setResetConfirm(false)}
        onConfirm={doReset}
        title="Khôi phục lộ trình chuẩn?"
        message="Thao tác này sẽ đặt lại toàn bộ cột mốc, biểu đồ tháng, quyết định và quỹ về bản chuẩn v2. Các thay đổi bạn tự chỉnh trên web sẽ bị ghi đè."
        confirmLabel="Khôi phục mặc định"
        danger
      />
    </div>
  )
}

function DecisionRow({ item, onSave, onDelete }: {
  item: RoadmapDecision
  onSave: (patch: Partial<RoadmapDecision>) => void
  onDelete: () => void
}) {
  const [text, setText] = useState(item.decision)
  const dirty = text !== item.decision

  useEffect(() => { setText(item.decision) }, [item.decision])

  return (
    <div className={`rounded-2xl border p-4 transition-colors ${item.status === 'decided'
      ? 'border-emerald-200/80 bg-emerald-50/35 dark:border-emerald-900/50 dark:bg-emerald-950/15'
      : 'border-slate-200/90 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={item.status === 'decided' ? 'emerald' : 'amber'}>
              {item.status === 'decided' ? 'Đã chốt' : 'Cần xác nhận'}
            </Tag>
            <Tag tone="slate">{item.category}</Tag>
          </div>
          <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" onClick={() => onSave({ status: item.status === 'decided' ? 'open' : 'decided' })}>
            {item.status === 'decided' ? 'Mở lại' : 'Đánh dấu đã chốt'}
          </Button>
          <button type="button" onClick={onDelete} title="Xoá" className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <input value={text} onChange={e => setText(e.target.value)}
          placeholder="Ghi kết quả xác minh hoặc quyết định đã chọn..."
          className={`${INPUT} flex-1`} />
        {dirty && (
          <Button kind="primary" size="sm" onClick={() => onSave({ decision: text.trim(), status: text.trim() ? 'decided' : item.status })}>
            Lưu
          </Button>
        )}
      </div>
    </div>
  )
}
