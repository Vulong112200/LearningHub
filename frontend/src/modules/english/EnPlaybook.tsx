import { useEffect, useState } from 'react'
import { Check, Copy, Volume2 } from 'lucide-react'
import { api, type EnPlaybook } from '../../api'
import { Button, ErrorBox, Loading, Panel, Tag } from '../../ui'

type TabKey = 'mapping' | 'writing' | 'speaking' | 'grammar' | 'lr'

const TABS: [TabKey, string][] = [
  ['mapping', 'Quy đổi & Lộ trình B2'],
  ['writing', 'Khung Writing B2'],
  ['speaking', 'Khung Speaking B2'],
  ['grammar', '12 Ngữ pháp B2'],
  ['lr', 'Mẹo Nghe · Đọc'],
]

function speakSample(text: string) {
  try {
    if (typeof speechSynthesis === 'undefined') return
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-US'
    u.rate = 0.95
    speechSynthesis.speak(u)
  } catch { /* ignore */ }
}

export default function EnPlaybookPage() {
  const [data, setData] = useState<EnPlaybook | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [tab, setTab] = useState<TabKey>('writing')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => { api.enPlaybook().then(setData).catch(setErr) }, [])

  if (err) return <ErrorBox error={err} />
  if (!data) return <Loading />

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 1800)
    } catch { /* ignore */ }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{data.title}</h1>
            <Tag tone="teal">VSTEP B2 · TOEIC 4 kỹ năng</Tag>
          </div>
          <p className="mt-1 text-sm text-slate-500">{data.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="#/en/writing" className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500">
            Thực hành Viết →
          </a>
          <a href="#/en/speaking" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
            Thực hành Nói →
          </a>
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === k
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'mapping' && (
        <div className="space-y-4">
          <Panel title="Bảng quy đổi chuẩn B2: VSTEP ↔ TOEIC 4 kỹ năng">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Kỹ năng</th>
                    <th className="pr-3">VSTEP B2 (Bậc 4/6)</th>
                    <th className="pr-3">TOEIC B2 (Chuẩn ETS)</th>
                    <th>Trọng tâm dễ kiếm điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {data.score_mapping.map(row => (
                    <tr key={row.skill} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="whitespace-nowrap py-2.5 pr-3 font-semibold">{row.skill}</td>
                      <td className="whitespace-nowrap pr-3"><Tag tone="teal">{row.vstep_b2}</Tag></td>
                      <td className="whitespace-nowrap pr-3"><Tag tone="indigo">{row.toeic_b2}</Tag></td>
                      <td className="py-2.5 text-xs text-slate-600 dark:text-slate-300">{row.focus_vi}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Lộ trình 16 tuần thực chiến lên B2 (1 – 1.5 giờ/ngày)">
            <div className="grid gap-3 md:grid-cols-3">
              {data.roadmap.map(step => (
                <div key={step.phase} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="font-semibold text-teal-700 dark:text-teal-300">{step.phase}</div>
                  <p className="mt-2 text-xs text-slate-700 dark:text-slate-200"><b>Hằng ngày:</b> {step.daily_vi}</p>
                  <p className="mt-1.5 text-xs text-slate-500"><b>Mục tiêu:</b> {step.goal_vi}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'writing' && (
        <div className="space-y-4">
          {data.writing_templates.map(wt => (
            <Panel key={wt.id} title={wt.title}
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag tone="teal">{wt.exam}</Tag>
                  <Tag>{wt.target_words}</Tag>
                  <Button onClick={() => void copyText(wt.id, wt.template)}>
                    <span className="inline-flex items-center gap-1 text-xs">
                      {copiedId === wt.id ? <><Check className="h-3.5 w-3.5 text-emerald-600" /> Đã chép</> : <><Copy className="h-3.5 w-3.5" /> Chép khung</>}
                    </span>
                  </Button>
                </div>
              }>
              <p className="mb-2 text-xs text-slate-500">{wt.when_vi}</p>
              <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-sm leading-relaxed dark:border-slate-800 dark:bg-slate-900">
                {wt.template}
              </pre>
              <ul className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {wt.tips_vi.map(tip => <li key={tip}>• {tip}</li>)}
              </ul>
            </Panel>
          ))}
        </div>
      )}

      {tab === 'speaking' && (
        <div className="space-y-4">
          {data.speaking_templates.map(sp => (
            <Panel key={sp.id} title={sp.title}
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag tone="teal">{sp.exam}</Tag>
                  <Tag>{sp.duration}</Tag>
                  <Button onClick={() => speakSample(sp.sample)}>
                    <span className="inline-flex items-center gap-1 text-xs"><Volume2 className="h-3.5 w-3.5" /> Nghe mẫu</span>
                  </Button>
                </div>
              }>
              <p className="text-xs font-medium text-teal-700 dark:text-teal-300">Cấu trúc: {sp.structure}</p>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-sm leading-relaxed dark:border-slate-800 dark:bg-slate-900">
                {sp.sample}
              </pre>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {sp.phrases.map(p => <Tag key={p} tone="indigo">{p}</Tag>)}
              </div>
            </Panel>
          ))}
        </div>
      )}

      {tab === 'grammar' && (
        <div className="grid gap-3 md:grid-cols-2">
          {data.grammar_b2.map(g => (
            <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Tag tone="teal">{g.id}</Tag>
                <h3 className="text-sm font-semibold">{g.title}</h3>
              </div>
              <div className="mt-2 rounded bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-indigo-700 dark:bg-slate-800 dark:text-indigo-300">
                {g.formula}
              </div>
              <p className="mt-2 text-sm text-slate-800 dark:text-slate-100"><b>VD:</b> {g.example}</p>
              <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300"><b>Lưu ý / Bẫy:</b> {g.trap_vi}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'lr' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="🎧 Chiến thuật Listening B2 (VSTEP & TOEIC)">
            <ul className="space-y-3 text-sm">
              {data.lr_tactics.listening.map(item => (
                <li key={item.title} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="font-semibold text-teal-700 dark:text-teal-300">{item.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.detail_vi}</p>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="📖 Chiến thuật Reading B2 (VSTEP & TOEIC)">
            <ul className="space-y-3 text-sm">
              {data.lr_tactics.reading.map(item => (
                <li key={item.title} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="font-semibold text-indigo-700 dark:text-indigo-300">{item.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.detail_vi}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  )
}
