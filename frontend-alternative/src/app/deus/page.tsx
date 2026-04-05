"use client"

import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Bot, AlertTriangle, Lock, RotateCcw, ShieldCheck, Zap } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { LiveClock } from "@/components/dashboard/LiveClock"
import { AuditReportButton } from "@/components/dashboard/AuditReportButton"
import { type DeusEvent } from "@/lib/mock-data"
import {
  TransactionSocket,
  fetchFraudStats,
  fetchAnalytics,
  fetchResponseStats,
  type FraudStats,
  type ResponseStats,
  type AnalyticsData,
} from "@/lib/api"

const MAX_EVENTS = 50

const EVENT_CONFIG: Record<DeusEvent["type"], { Icon: React.ElementType; color: string; bg: string }> = {
  detection: { Icon: AlertTriangle, color: "var(--warning)",         bg: "oklch(0.78 0.16 60 / 0.1)"  },
  freeze:    { Icon: Lock,          color: "var(--danger)",          bg: "oklch(0.65 0.22 25 / 0.1)"  },
  rollback:  { Icon: RotateCcw,     color: "oklch(0.72 0.18 290)",   bg: "oklch(0.72 0.18 290 / 0.1)" },
  recovery:  { Icon: ShieldCheck,   color: "var(--safe)",            bg: "oklch(0.75 0.18 145 / 0.1)" },
}

const SEVERITY_COLORS: Record<DeusEvent["severity"], string> = {
  critical: "var(--danger)",
  warning:  "var(--warning)",
  info:     "var(--safe)",
}

const DEUS_RULES = [
  { rule: "Velocity > 10 tx/5s",      action: "Auto-freeze account",          severity: "critical" as const },
  { rule: "Amount > $400k",            action: "Flag for review",              severity: "warning"  as const },
  { rule: "Anomaly score > 0.85",      action: "Immediate freeze + rollback",  severity: "critical" as const },
  { rule: "Replay signature detected", action: "Rollback + alert",             severity: "critical" as const },
  { rule: "Anomaly score > 0.65",      action: "Flag + enhanced logging",      severity: "warning"  as const },
]

function formatTime(date: Date) {
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

type TooltipEntry = { name?: string; value?: number; color?: string }
function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg px-3 py-2 text-xs"
      style={{ background: "oklch(0.11 0.015 250)", border: "1px solid oklch(0.22 0.015 250)" }}
    >
      <p className="font-semibold mb-1 text-muted-foreground">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full" style={{ background: entry.color }} />
          <span className="text-foreground/80 capitalize">{entry.name}:</span>
          <span className="font-semibold tabular-nums">{entry.value}</span>
        </div>
      ))}
    </div>
  )
}

export default function DeusPage() {
  const [events, setEvents] = useState<DeusEvent[]>([])
  const [fraudStats, setFraudStats] = useState<FraudStats | null>(null)
  const [responseStats, setResponseStats] = useState<ResponseStats | null>(null)
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null)
  const socketRef = useRef<TransactionSocket | null>(null)

  useEffect(() => {
    // Initial data load
    fetchFraudStats().then(setFraudStats).catch(() => {})
    fetchResponseStats().then(setResponseStats).catch(() => {})
    fetchAnalytics().then(setAnalyticsData).catch(() => {})

    // Live updates via WS
    socketRef.current = new TransactionSocket({
      onDeusEvent: (evt) => setEvents((prev) => [evt, ...prev].slice(0, MAX_EVENTS)),
      onFraudStats: setFraudStats,
      onResponseStats: setResponseStats,
    })
    return () => socketRef.current?.destroy()
  }, [])

  const criticalCount = events.filter((e) => e.severity === "critical").length
  const warningCount  = events.filter((e) => e.severity === "warning").length

  const hourlyData = analyticsData?.hourly_threats ?? []

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <header
          className="shrink-0 flex items-center justify-between px-6 py-3"
          style={{ background: "oklch(0.09 0.015 250)", borderBottom: "1px solid oklch(0.22 0.015 250)" }}
        >
          <div>
            <h1 className="text-base font-bold tracking-tight">Deus AI Engine</h1>
            <p className="text-xs text-muted-foreground">Real-time self-healing threat response</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
              style={{ background: "oklch(0.75 0.18 145 / 0.08)", border: "1px solid oklch(0.75 0.18 145 / 0.2)" }}
            >
              <span className="relative flex w-1.5 h-1.5">
                <span className="absolute inline-flex w-full h-full rounded-full animate-ping opacity-75" style={{ background: "var(--safe)" }} />
                <span className="relative inline-flex w-1.5 h-1.5 rounded-full" style={{ background: "var(--safe)" }} />
              </span>
              <span className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "var(--safe)" }}>ACTIVE</span>
            </div>
            <AuditReportButton events={events} />
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
              style={{ background: "oklch(0.72 0.18 200 / 0.07)", border: "1px solid oklch(0.72 0.18 200 / 0.15)" }}
            >
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest">System Time</span>
              <LiveClock />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          <div className="grid gap-3" style={{ gridTemplateColumns: "60fr 40fr" }}>
            {/* Event log */}
            <div className="rounded-xl flex flex-col overflow-hidden"
              style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)", minHeight: 480 }}
            >
              <div className="flex items-center justify-between px-4 py-3 shrink-0"
                style={{ borderBottom: "1px solid oklch(0.22 0.015 250)" }}
              >
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4" style={{ color: "var(--quantum)" }} />
                  <span className="text-sm font-semibold">Deus Event Log</span>
                  <span className="relative flex items-center justify-center w-2 h-2">
                    <span className="absolute inline-flex w-full h-full rounded-full animate-ping opacity-75" style={{ background: "var(--safe)" }} />
                    <span className="relative inline-flex w-2 h-2 rounded-full" style={{ background: "var(--safe)" }} />
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                  <span style={{ color: "var(--danger)" }}>{criticalCount} critical</span>
                  <span className="text-muted-foreground">·</span>
                  <span style={{ color: "var(--warning)" }}>{warningCount} warnings</span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-2">
                {events.length === 0 ? (
                  <div className="flex items-center justify-center h-32 text-xs text-muted-foreground">
                    Waiting for Deus events…
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {events.map((evt) => {
                      const cfg = EVENT_CONFIG[evt.type]
                      return (
                        <motion.div key={evt.id} layout
                          initial={{ opacity: 0, y: -12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                          transition={{ duration: 0.25, ease: "easeOut" }}
                          className="flex gap-3 mb-3"
                        >
                          <div className="flex flex-col items-center gap-1">
                            <div className="flex items-center justify-center w-7 h-7 rounded-lg shrink-0"
                              style={{ background: cfg.bg }}>
                              <cfg.Icon className="w-3.5 h-3.5" style={{ color: cfg.color }} />
                            </div>
                            <div className="w-px flex-1" style={{ background: "oklch(0.22 0.015 250)", minHeight: 8 }} />
                          </div>
                          <div className="flex-1 pb-3 min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-0.5">
                              <p className="text-xs font-medium leading-snug">{evt.message}</p>
                              <span className="text-[9px] font-bold uppercase tracking-wider shrink-0 px-1.5 py-0.5 rounded"
                                style={{ color: SEVERITY_COLORS[evt.severity], background: `${SEVERITY_COLORS[evt.severity]}18` }}>
                                {evt.severity}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[10px] font-mono font-medium" style={{ color: "var(--quantum)" }}>
                                {evt.accountId}
                              </span>
                              <span className="text-[10px] text-muted-foreground">{formatTime(evt.timestamp)}</span>
                            </div>
                          </div>
                        </motion.div>
                      )
                    })}
                  </AnimatePresence>
                )}
              </div>

              <div className="px-4 py-2.5 shrink-0 flex items-center justify-between"
                style={{ borderTop: "1px solid oklch(0.22 0.015 250)", background: "oklch(0.10 0.015 250)" }}
              >
                <Bot className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">
                  Deus has prevented{" "}
                  <span className="font-semibold" style={{ color: "var(--safe)" }}>
                    {fraudStats
                      ? `$${(fraudStats.prevented_amount / 1_000_000).toFixed(2)}M`
                      : "—"}
                  </span>
                  {" "}in potential fraud
                </span>
              </div>
            </div>

            {/* Right column */}
            <div className="flex flex-col gap-3">
              {/* Threat Intel */}
              <div className="rounded-xl p-4" style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold">Threat Intel</span>
                  <span className="text-[10px] font-bold tracking-widest px-2 py-0.5 rounded uppercase"
                    style={{ color: "var(--warning)", background: "oklch(0.78 0.16 60 / 0.12)", border: "1px solid oklch(0.78 0.16 60 / 0.25)" }}>
                    LIVE
                  </span>
                </div>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Attack Vectors</p>
                <div className="flex flex-col gap-2">
                  {analyticsData?.threats_by_type.filter(v => v.type !== "Secured").map((v) => (
                    <div key={v.type} className="flex items-center justify-between">
                      <span className="text-xs text-foreground/80">{v.type}</span>
                      <span className="text-xs font-bold tabular-nums" style={{ color: "var(--danger)" }}>{v.count}</span>
                    </div>
                  )) ?? (
                    <p className="text-xs text-muted-foreground">Loading…</p>
                  )}
                </div>
              </div>

              {/* Response Stats */}
              <div className="rounded-xl p-4" style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}>
                <span className="text-sm font-semibold block mb-3">Response Stats</span>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "P50",          value: responseStats ? `${responseStats.p50}ms`  : "—", color: "var(--safe)"             },
                    { label: "P95",          value: responseStats ? `${responseStats.p95}ms`  : "—", color: "var(--warning)"          },
                    { label: "P99",          value: responseStats ? `${responseStats.p99}ms`  : "—", color: "var(--danger)"           },
                    { label: "Avg",          value: responseStats ? `${responseStats.avg}ms`  : "—", color: "var(--quantum)"          },
                    { label: "Samples",      value: responseStats ? String(responseStats.count) : "—", color: "oklch(0.55 0.015 250)" },
                    { label: "False +ve",    value: "2.1%",                                            color: "var(--warning)"        },
                  ].map((s) => (
                    <div key={s.label} className="text-center">
                      <p className="text-lg font-bold tabular-nums" style={{ color: s.color }}>{s.value}</p>
                      <p className="text-[9px] uppercase tracking-widest text-muted-foreground mt-0.5">{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Active Rules */}
              <div className="rounded-xl p-4 flex-1" style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}>
                <div className="flex items-center gap-2 mb-3">
                  <Zap className="w-4 h-4" style={{ color: "var(--quantum)" }} />
                  <span className="text-sm font-semibold">Active Rules</span>
                </div>
                <div className="flex flex-col gap-2">
                  {DEUS_RULES.map((r, i) => (
                    <div key={i} className="rounded-lg px-3 py-2"
                      style={{
                        background: "oklch(0.11 0.015 250)",
                        border: `1px solid ${r.severity === "critical" ? "oklch(0.65 0.22 25 / 0.2)" : "oklch(0.78 0.16 60 / 0.2)"}`,
                      }}
                    >
                      <p className="text-[10px] font-mono" style={{ color: r.severity === "critical" ? "var(--danger)" : "var(--warning)" }}>
                        IF {r.rule}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">→ {r.action}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Attack Timeline — real hourly data */}
          <div className="rounded-xl p-4" style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm font-semibold">Attack Timeline</p>
                <p className="text-xs text-muted-foreground">
                  {hourlyData.length > 0 ? "Threats detected per hour — last 24h (live from DB)" : "No data yet — threats will appear here"}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: "var(--danger)" }} />
                  <span className="text-muted-foreground">Threats Detected</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: "var(--safe)" }} />
                  <span className="text-muted-foreground">Blocked</span>
                </div>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={hourlyData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.015 250)" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} interval={2} />
                <YAxis tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="threats" name="threats" fill="oklch(0.65 0.22 25 / 0.7)" radius={[2, 2, 0, 0]} />
                <Bar dataKey="blocked" name="blocked" fill="oklch(0.75 0.18 145 / 0.6)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </main>
      </div>
    </div>
  )
}
