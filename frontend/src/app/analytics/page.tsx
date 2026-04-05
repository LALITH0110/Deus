"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import { ShieldCheck } from "lucide-react"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { LiveClock } from "@/components/dashboard/LiveClock"
import {
  fetchFraudStats,
  fetchAccounts,
  fetchAnalytics,
  TransactionSocket,
  type FraudStats,
  type Account,
  type AnalyticsData,
} from "@/lib/api"

type Range = "7d" | "30d" | "90d"

const RANGE_CONFIG: Record<Range, { days: number; interval: number; label: string }> = {
  "7d":  { days: 7,  interval: 7,  label: "7-day rolling window" },
  "30d": { days: 30, interval: 30, label: "30-day rolling window" },
  "90d": { days: 90, interval: 90, label: "90-day rolling window" },
}

const VOLUME_SCALE: Record<Range, number> = { "7d": 128.4, "30d": 542.1, "90d": 1641.3 }
const ADOPTION_SCALE: Record<Range, string> = { "7d": "94.7%", "30d": "93.1%", "90d": "89.4%" }
const MTTR_SCALE: Record<Range, string> = { "7d": "0.8s", "30d": "0.9s", "90d": "1.1s" }

const STATIC_TOP_ACCOUNTS = [
  { name: "Nexus Institutional", volume: 42_100_000, quantum: true },
  { name: "Meridian Capital", volume: 18_720_000, quantum: true },
  { name: "Apex Trading LLC", volume: 31_450_000, quantum: true },
  { name: "Harrington Private", volume: 14_900_000, quantum: false },
  { name: "Ironclad Asset Mgmt", volume: 21_230_000, quantum: true },
]

function generateData(days: number) {
  const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
  if (days <= 7) {
    return DAY_NAMES.flatMap((day) =>
      Array.from({ length: 8 }, (_, i) => ({
        label: `${day} ${String(i * 3).padStart(2, "0")}:00`,
        secured: Math.round(350 + Math.sin((i / 8) * Math.PI * 2) * 100 + Math.random() * 270),
        flagged: Math.round(Math.max(0, 10 + Math.sin(i) * 7 + Math.random() * 18)),
      }))
    )
  }
  if (days <= 30) {
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(Date.now() - (days - 1 - i) * 86_400_000)
      return {
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        secured: Math.round(2800 + Math.sin((i / days) * Math.PI * 2) * 600 + Math.random() * 1000),
        flagged: Math.round(Math.max(0, 60 + Math.sin(i) * 20 + Math.random() * 80)),
      }
    })
  }
  return Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
    const weekStart = new Date(Date.now() - (Math.ceil(days / 7) - 1 - i) * 7 * 86_400_000)
    return {
      label: `W${i + 1}`,
      secured: Math.round(18000 + Math.sin((i / 13) * Math.PI * 2) * 3000 + Math.random() * 5000),
      flagged: Math.round(Math.max(0, 400 + Math.sin(i) * 120 + Math.random() * 400)),
    }
  })
}

// Fallback only — replaced by real DB data when available
const THREAT_DATA_FALLBACK = [
  { type: "Velocity", count: 0 },
  { type: "Replay",   count: 0 },
  { type: "Large Tx", count: 0 },
]

type TooltipEntry = { name?: string; value?: number; color?: string }

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="rounded-lg px-3 py-2 text-xs"
      style={{ background: "oklch(0.11 0.015 250)", border: "1px solid oklch(0.22 0.015 250)" }}
    >
      <p className="font-semibold mb-1 text-muted-foreground">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full" style={{ background: entry.color }} />
          <span className="text-foreground/80 capitalize">{entry.name}:</span>
          <span className="font-semibold tabular-nums">{entry.value?.toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>("7d")
  const [fraudStats, setFraudStats] = useState<FraudStats | null>(null)
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null)

  // Use real DB data for 7d chart; fall back to generated for 30d/90d (no historic data yet)
  const chartData = useMemo(() => {
    if (range === "7d" && analyticsData?.volume_by_day?.length) {
      return analyticsData.volume_by_day
    }
    return generateData(RANGE_CONFIG[range].days)
  }, [range, analyticsData])
  const socketRef = useRef<TransactionSocket | null>(null)

  useEffect(() => {
    fetchFraudStats().then(setFraudStats).catch(() => {})
    fetchAccounts().then(setAccounts).catch(() => {})
    fetchAnalytics().then(setAnalyticsData).catch(() => {})

    socketRef.current = new TransactionSocket({
      onFraudStats: setFraudStats,
      // Re-fetch analytics on new threat events to keep charts fresh
      onDeusEvent: () => {
        fetchAnalytics().then(setAnalyticsData).catch(() => {})
      },
    })

    return () => socketRef.current?.destroy()
  }, [])

  const quantumAdoption = useMemo(() => {
    if (!fraudStats) return ADOPTION_SCALE[range]
    const pct = (fraudStats.quantum_verified_count / Math.max(1, fraudStats.total_transactions)) * 100
    return `${pct.toFixed(1)}%`
  }, [fraudStats, range])

  const topAccounts = useMemo(() => {
    if (!accounts || accounts.length === 0) return null
    return [...accounts].sort((a, b) => b.balance - a.balance)
  }, [accounts])

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <header
          className="shrink-0 flex items-center justify-between px-6 py-3"
          style={{ background: "oklch(0.09 0.015 250)", borderBottom: "1px solid oklch(0.22 0.015 250)" }}
        >
          <div>
            <h1 className="text-base font-bold tracking-tight">Analytics</h1>
            <p className="text-xs text-muted-foreground">Transaction intelligence and security metrics</p>
          </div>
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
              style={{ background: "oklch(0.72 0.18 200 / 0.07)", border: "1px solid oklch(0.72 0.18 200 / 0.15)" }}
            >
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest">System Time</span>
              <LiveClock />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-3">
            {[
              {
                label: `Total Volume (${range})`,
                value: fraudStats && range === "7d"
                  ? `$${(fraudStats.total_transactions * 125_000 / 1_000_000).toFixed(1)}M`
                  : `$${VOLUME_SCALE[range]}M`,
                change: range === "7d" ? "+12.3%" : range === "30d" ? "+9.1%" : "+6.4%",
                accent: "var(--quantum)",
              },
              {
                label: "Quantum Adoption",
                value: quantumAdoption,
                change: range === "7d" ? "+2.1%" : range === "30d" ? "+1.4%" : "+0.6%",
                accent: "var(--safe)",
              },
              {
                label: "Mean Time to Respond",
                value: MTTR_SCALE[range],
                change: range === "7d" ? "-0.2s" : range === "30d" ? "-0.1s" : "-0.3s",
                accent: "oklch(0.72 0.18 290)",
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl px-5 py-4"
                style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
              >
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">{s.label}</p>
                <p className="text-3xl font-bold tabular-nums mb-1" style={{ color: s.accent }}>{s.value}</p>
                <p className="text-xs" style={{ color: "var(--safe)" }}>{s.change} vs prior period</p>
              </div>
            ))}
          </div>

          {/* Area chart with range toggle */}
          <div
            className="rounded-xl p-4"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm font-semibold">Transaction Volume</p>
                <p className="text-xs text-muted-foreground">{RANGE_CONFIG[range].label}</p>
              </div>
              <div className="flex items-center gap-3">
                {/* Range toggle */}
                <div
                  className="flex items-center gap-0.5 p-0.5 rounded-lg"
                  style={{ background: "oklch(0.11 0.015 250)", border: "1px solid oklch(0.22 0.015 250)" }}
                >
                  {(["7d", "30d", "90d"] as Range[]).map((r) => (
                    <button
                      key={r}
                      onClick={() => setRange(r)}
                      className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-all"
                      style={{
                        background: range === r ? "oklch(0.72 0.18 200 / 0.2)" : "transparent",
                        color: range === r ? "var(--quantum)" : "oklch(0.45 0.015 250)",
                        border: range === r ? "1px solid oklch(0.72 0.18 200 / 0.3)" : "1px solid transparent",
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: "oklch(0.72 0.18 200 / 0.6)" }} />
                    <span className="text-muted-foreground">Quantum Secured</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: "oklch(0.65 0.22 25 / 0.6)" }} />
                    <span className="text-muted-foreground">Flagged</span>
                  </div>
                </div>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="securedGrad7" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.72 0.18 200)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="oklch(0.72 0.18 200)" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="flaggedGrad7" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.65 0.22 25)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="oklch(0.65 0.22 25)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.015 250)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} interval={RANGE_CONFIG[range].interval - 1} />
                <YAxis tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} tickFormatter={(v: number) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="secured" name="secured" stroke="oklch(0.72 0.18 200)" strokeWidth={2} fill="url(#securedGrad7)" dot={false} activeDot={{ r: 3, fill: "oklch(0.72 0.18 200)" }} />
                <Area type="monotone" dataKey="flagged" name="flagged" stroke="oklch(0.65 0.22 25)" strokeWidth={1.5} fill="url(#flaggedGrad7)" dot={false} activeDot={{ r: 3, fill: "oklch(0.65 0.22 25)" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Bottom panels */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-xl p-4"
              style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
            >
              <p className="text-sm font-semibold mb-0.5">Threats by Type</p>
              <p className="text-xs text-muted-foreground mb-3">
                {analyticsData ? "Live from DB" : `Last ${range}`}
              </p>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={analyticsData?.threats_by_type?.filter(t => t.type !== "Secured") ?? THREAT_DATA_FALLBACK}
                  margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.015 250)" vertical={false} />
                  <XAxis dataKey="type" tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: "oklch(0.11 0.015 250)",
                      border: "1px solid oklch(0.22 0.015 250)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Incidents" fill="oklch(0.65 0.22 25 / 0.7)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div
              className="rounded-xl p-4"
              style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
            >
              <p className="text-sm font-semibold mb-0.5">Top Accounts by Volume</p>
              <p className="text-xs text-muted-foreground mb-3">Last {range}</p>
              <div className="flex flex-col gap-2">
                {topAccounts
                  ? topAccounts.map((acc, i) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg"
                        style={{ background: "oklch(0.11 0.015 250)" }}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-bold tabular-nums w-4" style={{ color: "oklch(0.45 0.015 250)" }}>
                            #{i + 1}
                          </span>
                          <span className="text-xs font-medium">{acc.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold tabular-nums">${(acc.balance / 1_000_000).toFixed(1)}M</span>
                          {acc.quantum_coverage >= 90 && (
                            <div
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded"
                              style={{ background: "oklch(0.72 0.18 200 / 0.12)" }}
                            >
                              <ShieldCheck className="w-3 h-3" style={{ color: "var(--quantum)" }} />
                              <span className="text-[9px] font-bold tracking-wider" style={{ color: "var(--quantum)" }}>QS</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  : STATIC_TOP_ACCOUNTS.sort((a, b) => b.volume - a.volume).map((acc, i) => (
                      <div
                        key={acc.name}
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg"
                        style={{ background: "oklch(0.11 0.015 250)" }}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-bold tabular-nums w-4" style={{ color: "oklch(0.45 0.015 250)" }}>
                            #{i + 1}
                          </span>
                          <span className="text-xs font-medium">{acc.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold tabular-nums">${(acc.volume / 1_000_000).toFixed(1)}M</span>
                          {acc.quantum && (
                            <div
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded"
                              style={{ background: "oklch(0.72 0.18 200 / 0.12)" }}
                            >
                              <ShieldCheck className="w-3 h-3" style={{ color: "var(--quantum)" }} />
                              <span className="text-[9px] font-bold tracking-wider" style={{ color: "var(--quantum)" }}>QS</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
