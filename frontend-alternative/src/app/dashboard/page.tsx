"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import {
  ShieldCheck,
  Activity,
  AlertTriangle,
  Zap,
  ArrowUpRight,
  ArrowDownLeft,
  LayoutDashboard,
  Terminal,
  TrendingUp,
  Clock,
  RefreshCw,
  Eye,
  EyeOff,
  Copy,
  Check,
} from "lucide-react"
import Link from "next/link"
import { motion, useMotionValue, useTransform, animate } from "framer-motion"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

// ── Types ──────────────────────────────────────────────────────────────────────
type Txn = {
  id: string
  description: string
  amount: number
  dir: "in" | "out"
  status: "secured" | "flagged"
  time: string
}

// ── Helpers ────────────────────────────────────────────────────────────────────
function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
}: {
  value: number
  prefix?: string
  suffix?: string
  decimals?: number
}) {
  const mv = useMotionValue(0)
  const display = useTransform(mv, (v) => {
    const n = parseFloat(v.toFixed(decimals))
    const formatted = decimals > 0 ? n.toFixed(decimals) : n.toLocaleString()
    return `${prefix}${formatted}${suffix}`
  })
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.2, ease: "easeOut" })
    return c.stop
  }, [value, mv])
  return <motion.span>{display}</motion.span>
}

// ── Mini sparkbar chart ────────────────────────────────────────────────────────
const SPARK_BARS = [38, 52, 61, 48, 70, 65, 80, 74, 58, 69, 77, 85, 72, 91, 88]
function SparkBars() {
  const max = Math.max(...SPARK_BARS)
  return (
    <div className="flex items-end gap-[3px]" style={{ height: 36 }}>
      {SPARK_BARS.map((v, i) => (
        <motion.div
          key={i}
          initial={{ height: 0 }}
          animate={{ height: `${(v / max) * 36}px` }}
          transition={{ duration: 0.6, delay: i * 0.03, ease: "easeOut" }}
          style={{ width: 10, borderRadius: 2, background: i === SPARK_BARS.length - 1 ? "#0BC5EA" : "#CBD5E0", minWidth: 10 }}
        />
      ))}
    </div>
  )
}

// ── Tx volume chart data ───────────────────────────────────────────────────────
type TxPoint = { hour: string; secured: number; flagged: number }
function genTxData(): TxPoint[] {
  const now = new Date()
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(now.getTime() - (23 - i) * 3_600_000)
    const h = d.getHours()
    const base = 400 + Math.sin((h / 24) * Math.PI * 2) * 120 + Math.random() * 80
    return { hour: `${String(h).padStart(2, "0")}:00`, secured: Math.round(base + Math.random() * 100), flagged: Math.round(Math.max(0, 12 + Math.sin(h) * 8 + Math.random() * 20)) }
  })
}

function fmtKey(k: string) { return k.match(/.{1,8}/g) ?? [] }

// ── Mock recent transactions ───────────────────────────────────────────────────
const INITIAL_TXNS: Txn[] = [
  { id: "TX-010042", description: "Meridian Capital — Wire Transfer", amount: 284500, dir: "out", status: "secured", time: "14:32:01" },
  { id: "TX-010041", description: "Apex Trading LLC — Settlement", amount: 91200, dir: "in", status: "secured", time: "14:28:47" },
  { id: "TX-010040", description: "Vantage Clearing — FX Conversion", amount: 17340, dir: "out", status: "flagged", time: "14:21:09" },
  { id: "TX-010039", description: "Nexus Institutional — Bond Purchase", amount: 1200000, dir: "out", status: "secured", time: "14:15:33" },
  { id: "TX-010038", description: "Ironclad Asset Mgmt — Dividend", amount: 58900, dir: "in", status: "secured", time: "14:09:12" },
  { id: "TX-010037", description: "Crestview Holdings — Repo", amount: 450000, dir: "in", status: "secured", time: "13:58:54" },
]

// ── Main Component ─────────────────────────────────────────────────────────────
export default function UserDashboard() {
  // Quantum key state
  const DUMMY_KEY = "a3f8c2e1b7d94f6201ac38e7f2b1d09c4a8e3f7c2b1d094f6201ac38e7f2b1d0"
  const [keyVisible, setKeyVisible] = useState(true)
  const [keyCopied, setKeyCopied] = useState(false)
  const [rotatedAgo, setRotatedAgo] = useState(0)
  const copyKey = useCallback(() => {
    navigator.clipboard.writeText(DUMMY_KEY).then(() => { setKeyCopied(true); setTimeout(() => setKeyCopied(false), 2000) })
  }, [])
  useEffect(() => {
    const t = setInterval(() => setRotatedAgo(v => v + 1), 60_000)
    return () => clearInterval(t)
  }, [])

  // Tx volume chart
  const [txData] = useState<TxPoint[]>(genTxData)

  const [txCount, setTxCount] = useState(12918)
  const [quantumPct, setQuantumPct] = useState(94.7)
  const [threatsFrozen] = useState(0)
  const [threatsRolled] = useState(0)
  const [p50] = useState(0.2)
  const [p95] = useState(0.6)
  const [p99] = useState(1.1)
  const [txns, setTxns] = useState<Txn[]>(INITIAL_TXNS)
  const txCounter = useRef(10043)

  useEffect(() => {
    const iv = setInterval(() => {
      setTxCount((v) => v + Math.floor(Math.random() * 4 + 1))
      setQuantumPct((v) => parseFloat(Math.min(99.9, v + (Math.random() - 0.4) * 0.05).toFixed(1)))
      const newTxn: Txn = {
        id: `TX-0${txCounter.current++}`,
        description: ["Orion Fund Partners — Transfer", "Harrington Private — Settlement", "Pinnacle Securities — Trade"][Math.floor(Math.random() * 3)],
        amount: Math.floor(Math.random() * 300000 + 10000),
        dir: Math.random() > 0.5 ? "in" : "out",
        status: Math.random() > 0.9 ? "flagged" : "secured",
        time: new Date().toTimeString().slice(0, 8),
      }
      setTxns((prev) => [newTxn, ...prev.slice(0, 8)])
    }, 4000)
    return () => clearInterval(iv)
  }, [])

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#EEF2F7", fontFamily: "var(--font-sans)" }}>
      {/* ── Top Nav ── */}
      <header
        className="flex items-center justify-between px-8 py-4 shadow-sm"
        style={{ backgroundColor: "#FFFFFF", borderBottom: "1px solid #D5DFE9" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex items-center justify-center w-9 h-9 rounded-xl"
            style={{ background: "linear-gradient(135deg, #1E3A5F 0%, #2563A8 100%)" }}
          >
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-base tracking-tight" style={{ color: "#1E3A5F" }}>Deus Vault</p>
            <p className="text-[10px] tracking-widest uppercase font-medium" style={{ color: "#6B8BA4" }}>Peace of Mind Dashboard</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
            style={{ background: "#E8F5EE", border: "1px solid #B3DCC4" }}
          >
            <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: "#2D9B5A" }} />
            <span className="text-xs font-semibold" style={{ color: "#1A6B3C" }}>All Systems Secured</span>
          </div>
          <Link
            href="/command-center"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
            style={{ background: "#1E3A5F", color: "#FFFFFF" }}
          >
            <Terminal className="w-3.5 h-3.5" />
            Command Center
          </Link>
          <Link
            href="/"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
            style={{ background: "#EEF2F7", color: "#6B8BA4", border: "1px solid #D5DFE9" }}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Home
          </Link>
        </div>
      </header>

      {/* ── Content ── */}
      <main className="px-8 py-6 max-w-7xl mx-auto flex flex-col gap-5">

        {/* Page title */}
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "#1E3A5F" }}>Executive Overview</h1>
          <p className="text-sm mt-0.5" style={{ color: "#6B8BA4" }}>Real-time quantum-safe status for your financial assets</p>
        </div>

        {/* ── Row 1: 4 KPI cards ── */}
        <div className="grid grid-cols-4 gap-4">

          {/* Transactions / 24H */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
            className="rounded-2xl p-5 shadow-sm flex flex-col gap-3"
            style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
          >
            <div className="flex items-start justify-between">
              <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "#6B8BA4" }}>Transactions / 24H</p>
              <div className="flex items-center justify-center w-8 h-8 rounded-lg" style={{ background: "#E6FAFA" }}>
                <Activity className="w-4 h-4" style={{ color: "#0BC5EA" }} />
              </div>
            </div>
            <p className="text-3xl font-bold tabular-nums leading-none" style={{ color: "#1E3A5F" }}>
              <AnimatedNumber value={txCount} />
            </p>
            <SparkBars />
            <div className="flex items-center gap-1 pt-2" style={{ borderTop: "1px solid #EEF2F7" }}>
              <TrendingUp className="w-3 h-3" style={{ color: "#2D9B5A" }} />
              <span className="text-xs font-semibold" style={{ color: "#2D9B5A" }}>+8.2%</span>
              <span className="text-xs" style={{ color: "#A0B4C4" }}>vs yesterday</span>
            </div>
          </motion.div>

          {/* Quantum Secured */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="rounded-2xl p-5 shadow-sm flex flex-col gap-3"
            style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
          >
            <div className="flex items-start justify-between">
              <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "#6B8BA4" }}>Quantum Secured</p>
              <div className="flex items-center justify-center w-8 h-8 rounded-lg" style={{ background: "#E8F5EE" }}>
                <ShieldCheck className="w-4 h-4" style={{ color: "#2D9B5A" }} />
              </div>
            </div>
            <p className="text-3xl font-bold tabular-nums leading-none" style={{ color: "#0BC5EA" }}>
              <AnimatedNumber value={quantumPct} suffix="%" decimals={1} />
            </p>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span style={{ color: "#6B8BA4" }}>Encryption coverage</span>
                <span className="font-semibold" style={{ color: "#2D9B5A" }}>{quantumPct.toFixed(1)}%</span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "#EEF2F7" }}>
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: "#2D9B5A" }}
                  initial={{ width: 0 }}
                  animate={{ width: `${quantumPct}%` }}
                  transition={{ duration: 1.2, ease: "easeOut" }}
                />
              </div>
            </div>
            <p className="text-xs" style={{ color: "#A0B4C4" }}>{(100 - quantumPct).toFixed(1)}% legacy classical channels</p>
          </motion.div>

          {/* Threats Neutralized */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="rounded-2xl p-5 shadow-sm flex flex-col gap-3"
            style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
          >
            <div className="flex items-start justify-between">
              <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "#6B8BA4" }}>Threats Neutralized</p>
              <div className="flex items-center justify-center w-8 h-8 rounded-lg" style={{ background: "#FFF0F0" }}>
                <AlertTriangle className="w-4 h-4" style={{ color: "#E53E3E" }} />
              </div>
            </div>
            <p className="text-3xl font-bold tabular-nums leading-none" style={{ color: "#E53E3E" }}>
              <AnimatedNumber value={threatsFrozen + threatsRolled} />
            </p>
            <div className="flex flex-col gap-1.5 pt-2" style={{ borderTop: "1px solid #EEF2F7" }}>
              {[
                ["Accounts frozen",  threatsFrozen,  "#E53E3E"],
                ["Txs rolled back",  threatsRolled,  "#E53E3E"],
                ["Prevented (USD)",  null,           "#A0B4C4"],
              ].map(([label, val, col]) => (
                <div key={String(label)} className="flex justify-between text-xs">
                  <span style={{ color: "#6B8BA4" }}>{String(label)}</span>
                  <span className="font-semibold" style={{ color: String(col) }}>
                    {val === null ? "—" : String(val)}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Avg Response Time */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="rounded-2xl p-5 shadow-sm flex flex-col gap-3"
            style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
          >
            <div className="flex items-start justify-between">
              <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "#6B8BA4" }}>Avg Response Time</p>
              <div className="flex items-center justify-center w-8 h-8 rounded-lg" style={{ background: "#E6FAFA" }}>
                <Zap className="w-4 h-4" style={{ color: "#0BC5EA" }} />
              </div>
            </div>
            <p className="text-3xl font-bold tabular-nums leading-none" style={{ color: "#0BC5EA" }}>
              {p50.toFixed(1)}ms
            </p>
            <div className="flex flex-col gap-1.5 pt-2" style={{ borderTop: "1px solid #EEF2F7" }}>
              {[
                ["P50", p50],
                ["P95", p95],
                ["P99", p99],
              ].map(([label, val]) => (
                <div key={String(label)} className="flex justify-between text-xs">
                  <span style={{ color: "#6B8BA4" }}>{String(label)}</span>
                  <span className="font-semibold" style={{ color: "#0BC5EA" }}>{Number(val).toFixed(1)}ms</span>
                </div>
              ))}
            </div>
          </motion.div>

        </div>

        {/* ── Row 2: Quantum Session Key + Transaction Volume ── */}
        <div className="grid grid-cols-2 gap-4">

          {/* Quantum Session Key */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
            className="rounded-2xl p-5 shadow-sm flex flex-col gap-4"
            style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" style={{ color: "#2563A8" }} />
                <span className="text-sm font-semibold" style={{ color: "#1E3A5F" }}>Quantum Session Key</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs" style={{ color: "#6B8BA4" }}>
                <Clock className="w-3 h-3" />
                <span>Last rotated: {rotatedAgo === 0 ? "just now" : `${rotatedAgo}m ago`}</span>
              </div>
            </div>

            {/* Key display */}
            <div className="rounded-xl p-3 font-mono" style={{ background: "#F0F4F8" }}>
              <div className="flex flex-wrap gap-2">
                {fmtKey(DUMMY_KEY).map((group, i) => (
                  <span key={i} className="text-xs tracking-widest font-semibold" style={{ color: keyVisible ? "#2563A8" : "#A0B4C4" }}>
                    {keyVisible ? group : "••••••••"}
                  </span>
                ))}
              </div>
            </div>

            {/* Info grid */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Algorithm",       value: "CRYSTALS-Kyber-1024" },
                { label: "Key Size",        value: "1568 bytes" },
                { label: "Security Level",  value: "NIST Level 5" },
                { label: "Entropy Source",  value: "kyber-py KEM" },
              ].map(item => (
                <div key={item.label} className="rounded-lg px-3 py-2" style={{ background: "#F7FAFC" }}>
                  <p className="text-[10px] uppercase tracking-widest" style={{ color: "#A0B4C4" }}>{item.label}</p>
                  <p className="text-xs font-semibold mt-0.5" style={{ color: "#2563A8" }}>{item.value}</p>
                </div>
              ))}
            </div>

            {/* Strength bar */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[11px] uppercase tracking-wider" style={{ color: "#6B8BA4" }}>Key Strength</span>
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "#2D9B5A" }}>Military Grade</span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "#EEF2F7" }}>
                <motion.div className="h-full rounded-full" style={{ background: "linear-gradient(90deg, #2563A8, #2D9B5A)" }}
                  initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: 1.2, ease: "easeOut" }} />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              {[
                { label: keyVisible ? "Hide" : "View", icon: keyVisible ? EyeOff : Eye, onClick: () => setKeyVisible(v => !v) },
                { label: "Regenerate", icon: RefreshCw, onClick: () => { setRotatedAgo(0) } },
                { label: keyCopied ? "Copied!" : "Copy", icon: keyCopied ? Check : Copy, onClick: copyKey },
              ].map(({ label, icon: Icon, onClick }) => (
                <button key={label} onClick={onClick}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
                  style={{ background: "#EEF2F7", color: label === "Copied!" ? "#2D9B5A" : "#2563A8", border: "1px solid #D5DFE9" }}
                >
                  <Icon className="w-3 h-3" />
                  {label}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Transaction Volume */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="rounded-2xl p-5 shadow-sm flex flex-col gap-3"
            style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold" style={{ color: "#1E3A5F" }}>Transaction Volume</p>
                <p className="text-xs" style={{ color: "#A0B4C4" }}>24-hour rolling window</p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                {[
                  { dot: "#0BC5EA", label: "Quantum Secured" },
                  { dot: "#E53E3E", label: "Flagged" },
                ].map(({ dot, label }) => (
                  <div key={label} className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: dot }} />
                    <span style={{ color: "#6B8BA4" }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={txData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gSecured" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#0BC5EA" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#0BC5EA" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gFlagged" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#E53E3E" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#E53E3E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "#A0B4C4" }} tickLine={false} axisLine={false} interval={3} />
                <YAxis tick={{ fontSize: 10, fill: "#A0B4C4" }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#FFFFFF", border: "1px solid #D5DFE9", borderRadius: 8, fontSize: 11 }}
                  labelStyle={{ color: "#6B8BA4", fontWeight: 600 }}
                />
                <Area type="monotone" dataKey="secured" name="Quantum Secured" stroke="#0BC5EA" strokeWidth={2} fill="url(#gSecured)" dot={false} />
                <Area type="monotone" dataKey="flagged"  name="Flagged"         stroke="#E53E3E" strokeWidth={1.5} fill="url(#gFlagged)"  dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>
        </div>

        {/* ── Row 3: Recent Activity ── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="rounded-2xl shadow-sm"
          style={{ background: "#FFFFFF", border: "1px solid #D5DFE9" }}
        >
          <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: "1px solid #EEF2F7" }}>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4" style={{ color: "#2563A8" }} />
              <h2 className="text-sm font-semibold" style={{ color: "#1E3A5F" }}>Recent Activity</h2>
            </div>
            <span className="text-xs font-medium" style={{ color: "#6B8BA4" }}>Live — updates every 4s</span>
          </div>

          <div className="divide-y" style={{ borderColor: "#EEF2F7" }}>
            {txns.slice(0, 7).map((tx, i) => (
              <motion.div
                key={tx.id}
                initial={i === 0 ? { opacity: 0, x: -8 } : false}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
                className="flex items-center gap-4 px-6 py-3.5"
              >
                {/* Direction icon */}
                <div
                  className="flex items-center justify-center w-8 h-8 rounded-full shrink-0"
                  style={{
                    background: tx.dir === "in" ? "#E8F5EE" : "#EEF2F7",
                  }}
                >
                  {tx.dir === "in"
                    ? <ArrowDownLeft className="w-4 h-4" style={{ color: "#2D9B5A" }} />
                    : <ArrowUpRight className="w-4 h-4" style={{ color: "#2563A8" }} />
                  }
                </div>

                {/* Description */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: "#1E3A5F" }}>{tx.description}</p>
                  <p className="text-xs" style={{ color: "#A0B4C4" }}>{tx.id} · {tx.time}</p>
                </div>

                {/* Amount */}
                <p
                  className="text-sm font-bold tabular-nums shrink-0"
                  style={{ color: tx.dir === "in" ? "#1A6B3C" : "#1E3A5F" }}
                >
                  {tx.dir === "in" ? "+" : "−"}${tx.amount.toLocaleString()}
                </p>

                {/* Status badge */}
                <span
                  className="shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase"
                  style={
                    tx.status === "secured"
                      ? { background: "#E8F5EE", color: "#1A6B3C" }
                      : { background: "#FFF4EC", color: "#C05621" }
                  }
                >
                  {tx.status === "secured" ? "Secured" : "Flagged"}
                </span>
              </motion.div>
            ))}
          </div>
        </motion.div>

      </main>
    </div>
  )
}
