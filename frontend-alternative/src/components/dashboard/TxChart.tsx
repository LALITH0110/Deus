"use client"

import { useState, useEffect } from "react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"

type DataPoint = { hour: string; secured: number; flagged: number }

function generateInitialData(): DataPoint[] {
  const now = new Date()
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(now.getTime() - (23 - i) * 3_600_000)
    const hour = d.getHours()
    const base = 400 + Math.sin((hour / 24) * Math.PI * 2) * 120 + Math.random() * 80
    return {
      hour: `${String(hour).padStart(2, "0")}:00`,
      secured: Math.round(base + Math.random() * 100),
      flagged: Math.round(Math.max(0, 12 + Math.sin(hour) * 8 + Math.random() * 20)),
    }
  })
}

type TooltipEntry = { name?: string; value?: number; color?: string }

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="rounded-lg px-3 py-2 text-xs"
      style={{
        background: "oklch(0.11 0.015 250)",
        border: "1px solid oklch(0.22 0.015 250)",
        boxShadow: "0 4px 20px oklch(0 0 0 / 0.4)",
      }}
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

export function TxChart() {
  const [data, setData] = useState<DataPoint[]>(generateInitialData)

  useEffect(() => {
    const iv = setInterval(() => {
      const now = new Date()
      const hour = now.getHours()
      const base = 400 + Math.sin((hour / 24) * Math.PI * 2) * 120 + Math.random() * 80
      const newPoint: DataPoint = {
        hour: `${String(hour).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
        secured: Math.round(base + Math.random() * 100),
        flagged: Math.round(Math.max(0, 12 + Math.sin(hour) * 8 + Math.random() * 20)),
      }
      setData((prev) => [...prev.slice(1), newPoint])
    }, 8000)
    return () => clearInterval(iv)
  }, [])

  return (
    <div
      className="rounded-xl flex flex-col h-full overflow-hidden"
      style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
    >
      <div
        className="flex items-center justify-between px-4 py-3 shrink-0"
        style={{ borderBottom: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div>
          <p className="text-sm font-semibold">Transaction Volume</p>
          <p className="text-xs text-muted-foreground">24-hour rolling window</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="relative flex w-1.5 h-1.5">
              <span className="absolute inline-flex w-full h-full rounded-full animate-ping opacity-60" style={{ background: "var(--safe)" }} />
              <span className="relative inline-flex w-1.5 h-1.5 rounded-full" style={{ background: "var(--safe)" }} />
            </span>
            <span className="text-muted-foreground">LIVE</span>
          </div>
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

      <div className="flex-1 px-2 py-3">
        <div style={{ width: "100%", height: "100%", minWidth: 0, minHeight: 0 }}>
          <ResponsiveContainer width="100%" height={180} minWidth={0}>
            <AreaChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="securedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.72 0.18 200)" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="oklch(0.72 0.18 200)" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="flaggedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.65 0.22 25)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="oklch(0.65 0.22 25)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.015 250)" vertical={false} />
              <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} interval={3} />
              <YAxis tick={{ fontSize: 10, fill: "oklch(0.45 0.015 250)" }} tickLine={false} axisLine={false} tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="secured" name="secured" stroke="oklch(0.72 0.18 200)" strokeWidth={2} fill="url(#securedGrad)" dot={false} activeDot={{ r: 3, fill: "oklch(0.72 0.18 200)" }} isAnimationActive={false} />
              <Area type="monotone" dataKey="flagged" name="flagged" stroke="oklch(0.65 0.22 25)" strokeWidth={1.5} fill="url(#flaggedGrad)" dot={false} activeDot={{ r: 3, fill: "oklch(0.65 0.22 25)" }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
