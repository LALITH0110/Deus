"use client"

import { useState, useEffect, useRef } from "react"
import { motion, useMotionValue, useTransform, animate } from "framer-motion"
import { Activity, ShieldCheck, AlertTriangle, Zap } from "lucide-react"
import { AreaChart, Area, ResponsiveContainer } from "recharts"
import { TransactionSocket, fetchFraudStats, type FraudStats } from "@/lib/api"

type SparkPoint = { v: number }

const INITIAL_SPARK: SparkPoint[] = [
  { v: 8200 }, { v: 9100 }, { v: 8750 }, { v: 10200 },
  { v: 11800 }, { v: 11400 }, { v: 12847 },
]

function AnimatedNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
}: {
  value: number
  decimals?: number
  prefix?: string
  suffix?: string
}) {
  const motionVal = useMotionValue(0)
  const rounded = useTransform(motionVal, (v) => {
    const fixed = parseFloat(v.toFixed(decimals))
    return `${prefix}${decimals > 0 ? fixed.toFixed(decimals) : fixed.toLocaleString()}${suffix}`
  })
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const controls = animate(motionVal, value, { duration: 0.8, ease: "easeOut" })
    return controls.stop
  }, [value, motionVal])

  return <motion.span ref={ref}>{rounded}</motion.span>
}

export function StatsBar() {
  const [txCount, setTxCount] = useState(12847)
  const [sparkData, setSparkData] = useState<SparkPoint[]>(INITIAL_SPARK)
  const [quantumPct] = useState(94.7)
  const [fraudStats, setFraudStats] = useState<FraudStats | null>(null)
  const socketRef = useRef<TransactionSocket | null>(null)

  // Spark chart animation
  useEffect(() => {
    const iv = setInterval(() => {
      const delta = Math.floor(Math.random() * 5 + 1)
      setTxCount((v) => v + delta)
      setSparkData((prev) => {
        const last = prev[prev.length - 1].v
        const next = Math.max(8000, last + (Math.random() - 0.4) * 400)
        return [...prev.slice(1), { v: Math.round(next) }]
      })
    }, 3000)
    return () => clearInterval(iv)
  }, [])

  // Load initial fraud stats + subscribe to live updates
  useEffect(() => {
    fetchFraudStats().then(setFraudStats).catch(() => {})

    socketRef.current = new TransactionSocket({
      onFraudStats: setFraudStats,
    })
    return () => socketRef.current?.destroy()
  }, [])

  return (
    <div className="grid grid-cols-4 gap-3">
      {/* Card 1 — Transactions */}
      <div
        className="rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wide uppercase text-muted-foreground">
              Transactions / 24h
            </p>
            <p className="text-2xl font-bold mt-0.5 tabular-nums" style={{ color: "var(--quantum)" }}>
              <AnimatedNumber value={txCount} />
            </p>
          </div>
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ background: "oklch(0.72 0.18 200 / 0.1)" }}
          >
            <Activity className="w-4 h-4" style={{ color: "var(--quantum)" }} />
          </div>
        </div>
        <div className="h-10 -mx-1" style={{ width: "100%", minWidth: 0 }}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={sparkData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="oklch(0.72 0.18 200)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="oklch(0.72 0.18 200)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="v" stroke="oklch(0.72 0.18 200)" strokeWidth={1.5} fill="url(#sparkGrad)" dot={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-xs font-semibold" style={{ color: "var(--safe)" }}>+8.2%</span>
          <span className="text-xs text-muted-foreground">vs yesterday</span>
        </div>
      </div>

      {/* Card 2 — Quantum Secured */}
      <div
        className="rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wide uppercase text-muted-foreground">
              Quantum Secured
            </p>
            <p className="text-2xl font-bold mt-0.5 tabular-nums" style={{ color: "var(--safe)" }}>
              <AnimatedNumber value={quantumPct} decimals={1} suffix="%" />
            </p>
          </div>
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ background: "oklch(0.75 0.18 145 / 0.1)" }}
          >
            <ShieldCheck className="w-4 h-4" style={{ color: "var(--safe)" }} />
          </div>
        </div>
        <div className="mt-auto">
          <div className="flex justify-between text-[10px] text-muted-foreground mb-1.5">
            <span>Encryption coverage</span>
            <span style={{ color: "var(--safe)" }}>{quantumPct}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "oklch(0.18 0.015 250)" }}>
            <motion.div
              className="h-full rounded-full"
              style={{ background: "var(--safe)" }}
              initial={{ width: 0 }}
              animate={{ width: `${quantumPct}%` }}
              transition={{ duration: 1.4, ease: "easeOut", delay: 0.2 }}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">5.3% legacy classical channels</p>
      </div>

      {/* Card 3 — Threats Neutralized */}
      <div
        className="rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wide uppercase text-muted-foreground">
              Threats Neutralized
            </p>
            <p className="text-2xl font-bold mt-0.5 tabular-nums" style={{ color: "var(--danger)" }}>
              <AnimatedNumber value={fraudStats?.total_threat_count ?? 0} />
            </p>
          </div>
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ background: "oklch(0.65 0.22 25 / 0.1)" }}
          >
            <AlertTriangle className="w-4 h-4" style={{ color: "var(--danger)" }} />
          </div>
        </div>
        <div className="flex flex-col gap-1 mt-auto">
          {[
            { label: "Accounts frozen", val: fraudStats?.frozen_count ?? 0 },
            { label: "Txs rolled back", val: fraudStats?.rolled_back_count ?? 0 },
            { label: "Prevented (USD)", val: fraudStats ? `$${fraudStats.prevented_amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "—" },
          ].map((row) => (
            <div key={row.label} className="flex justify-between text-xs">
              <span className="text-muted-foreground">{row.label}</span>
              <span className="font-semibold" style={{ color: "var(--danger)" }}>{row.val}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Card 4 — Avg Response Time */}
      <div
        className="rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wide uppercase text-muted-foreground">
              Avg Response Time
            </p>
            <p className="text-2xl font-bold mt-0.5 tabular-nums" style={{ color: "var(--quantum)" }}>
              <AnimatedNumber value={0.3} decimals={1} suffix="ms" />
            </p>
          </div>
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ background: "oklch(0.72 0.18 200 / 0.1)" }}
          >
            <Zap className="w-4 h-4" style={{ color: "var(--quantum)" }} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 mt-auto">
          {[
            { label: "P50", val: "0.2ms" },
            { label: "P95", val: "0.6ms" },
            { label: "P99", val: "1.1ms" },
          ].map((row) => (
            <div key={row.label} className="flex justify-between text-xs">
              <span className="text-muted-foreground">{row.label}</span>
              <span className="font-semibold tabular-nums" style={{ color: "var(--quantum)" }}>{row.val}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
