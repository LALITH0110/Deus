"use client"

import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Search } from "lucide-react"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { LiveClock } from "@/components/dashboard/LiveClock"
import { TransactionDetailModal } from "@/components/dashboard/TransactionDetailModal"
import { type Transaction } from "@/lib/mock-data"
import { fetchTransactions, TransactionSocket } from "@/lib/api"

const STATUS_STYLES: Record<Transaction["status"], { color: string; label: string; bg: string }> = {
  secured:     { color: "var(--safe)",              label: "SECURED",      bg: "oklch(0.75 0.18 145 / 0.12)" },
  flagged:     { color: "var(--warning)",            label: "FLAGGED",      bg: "oklch(0.78 0.16 60 / 0.12)"  },
  frozen:      { color: "var(--danger)",             label: "FROZEN",       bg: "oklch(0.65 0.22 25 / 0.12)"  },
  rolled_back: { color: "oklch(0.72 0.18 290)",      label: "ROLLED BACK",  bg: "oklch(0.72 0.18 290 / 0.12)" },
}

const ENC_STYLES: Record<Transaction["encType"], { color: string; label: string; bg: string }> = {
  quantum:   { color: "var(--quantum)",          label: "KYBER", bg: "oklch(0.72 0.18 200 / 0.12)" },
  classical: { color: "oklch(0.55 0.015 250)",   label: "RSA",   bg: "oklch(0.18 0.015 250)"       },
}

const CURRENCIES = ["All", "USD", "EUR", "BTC", "GBP"] as const

function formatHash(hash: string) { return `${hash.slice(0, 10)}…${hash.slice(-8)}` }
function formatAmount(amount: number, currency: string) {
  if (currency === "BTC") return `${amount.toFixed(4)} BTC`
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}
function formatTime(date: Date) {
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export default function TransactionsPage() {
  const [txList, setTxList] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | Transaction["status"]>("all")
  const [currencyFilter, setCurrencyFilter] = useState<typeof CURRENCIES[number]>("All")
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const socketRef = useRef<TransactionSocket | null>(null)

  // Initial load from DB
  useEffect(() => {
    fetchTransactions(100)
      .then((rows) => { setTxList(rows); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  // Live prepend from WS
  useEffect(() => {
    socketRef.current = new TransactionSocket({
      onTransaction: (tx) => {
        setTxList((prev) => [tx, ...prev].slice(0, 200))
      },
    })
    return () => socketRef.current?.destroy()
  }, [])

  const filtered = txList.filter((tx) => {
    if (statusFilter !== "all" && tx.status !== statusFilter) return false
    if (currencyFilter !== "All" && tx.currency !== currencyFilter) return false
    if (search) {
      const q = search.toLowerCase()
      if (!tx.txHash.toLowerCase().includes(q) &&
          !tx.from.toLowerCase().includes(q) &&
          !tx.to.toLowerCase().includes(q)) return false
    }
    return true
  })

  const totalVolume = txList.reduce((sum, tx) => {
    if (tx.currency === "USD") return sum + tx.amount
    if (tx.currency === "EUR") return sum + tx.amount * 1.08
    if (tx.currency === "GBP") return sum + tx.amount * 1.27
    return sum + tx.amount * 95000
  }, 0)

  const quantumCount = txList.filter((t) => t.encType === "quantum").length
  const flaggedCount = txList.filter((t) => t.status === "flagged" || t.status === "frozen").length

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <header
          className="shrink-0 flex items-center justify-between px-6 py-3"
          style={{ background: "oklch(0.09 0.015 250)", borderBottom: "1px solid oklch(0.22 0.015 250)" }}
        >
          <div>
            <h1 className="text-base font-bold tracking-tight">Transaction Ledger</h1>
            <p className="text-xs text-muted-foreground">Live from SQLite — {txList.length} records</p>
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
          {/* Summary stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Total Volume (USD eq.)", value: `$${(totalVolume / 1_000_000).toFixed(2)}M` },
              { label: "Quantum Secured", value: `${quantumCount} / ${txList.length}`, accent: "var(--quantum)" },
              { label: "Flagged / Frozen", value: String(flaggedCount), accent: "var(--danger)" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl px-5 py-4"
                style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
              >
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">{stat.label}</p>
                <p className="text-2xl font-bold tabular-nums" style={{ color: stat.accent ?? "var(--foreground)" }}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          {/* Filter bar */}
          <div className="rounded-xl px-4 py-3 flex items-center gap-3 flex-wrap"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg flex-1 min-w-48"
              style={{ background: "oklch(0.11 0.015 250)", border: "1px solid oklch(0.22 0.015 250)" }}
            >
              <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <input
                className="bg-transparent text-xs outline-none placeholder:text-muted-foreground w-full"
                placeholder="Search hash, account..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(["all", "secured", "flagged", "frozen", "rolled_back"] as const).map((s) => {
                const isActive = statusFilter === s
                const labelMap: Record<string, string> = { all: "All", secured: "Secured", flagged: "Flagged", frozen: "Frozen", rolled_back: "Rolled Back" }
                return (
                  <button key={s} onClick={() => setStatusFilter(s)}
                    className="px-2.5 py-1 rounded text-[10px] font-semibold uppercase tracking-wider transition-all"
                    style={{
                      background: isActive ? "oklch(0.72 0.18 200 / 0.15)" : "oklch(0.11 0.015 250)",
                      color: isActive ? "var(--quantum)" : "oklch(0.45 0.015 250)",
                      border: isActive ? "1px solid oklch(0.72 0.18 200 / 0.3)" : "1px solid oklch(0.22 0.015 250)",
                    }}
                  >{labelMap[s]}</button>
                )
              })}
            </div>
            <div className="flex items-center gap-1.5">
              {CURRENCIES.map((c) => {
                const isActive = currencyFilter === c
                return (
                  <button key={c} onClick={() => setCurrencyFilter(c)}
                    className="px-2.5 py-1 rounded text-[10px] font-semibold transition-all"
                    style={{
                      background: isActive ? "oklch(0.72 0.18 200 / 0.15)" : "oklch(0.11 0.015 250)",
                      color: isActive ? "var(--quantum)" : "oklch(0.45 0.015 250)",
                      border: isActive ? "1px solid oklch(0.72 0.18 200 / 0.3)" : "1px solid oklch(0.22 0.015 250)",
                    }}
                  >{c}</button>
                )
              })}
            </div>
          </div>

          {/* Table */}
          <div className="rounded-xl flex flex-col overflow-hidden flex-1"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <div
              className="grid px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground shrink-0"
              style={{ gridTemplateColumns: "170px 1fr 1fr 120px 90px 70px 110px 60px", borderBottom: "1px solid oklch(0.18 0.015 250)" }}
            >
              <span>Tx Hash</span><span>From</span><span>To</span>
              <span className="text-right">Amount</span>
              <span className="text-center">Status</span>
              <span className="text-center">Enc</span>
              <span className="text-center">Anomaly Score</span>
              <span className="text-right">Time</span>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  Loading from database…
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {filtered.map((tx) => {
                    const statusStyle = STATUS_STYLES[tx.status]
                    const encStyle = ENC_STYLES[tx.encType]
                    const anomalyColor = tx.anomalyScore > 0.85 ? "var(--danger)" : tx.anomalyScore > 0.65 ? "var(--warning)" : "var(--safe)"
                    return (
                      <motion.div
                        key={tx.id}
                        layout
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="grid items-center px-4 py-2.5 text-xs border-b border-border/20 last:border-b-0 hover:bg-white/[0.02] transition-colors cursor-pointer"
                        style={{ gridTemplateColumns: "170px 1fr 1fr 120px 90px 70px 110px 60px" }}
                        onClick={() => setDetailTx(tx)}
                      >
                        <span className="font-mono text-[11px] truncate" style={{ color: "var(--quantum)" }}>
                          {formatHash(tx.txHash)}
                        </span>
                        <span className="truncate text-foreground/80 pr-2">{tx.from}</span>
                        <span className="truncate text-foreground/80 pr-2">{tx.to}</span>
                        <span className="text-right font-semibold tabular-nums text-[11px]">
                          {formatAmount(tx.amount, tx.currency)}
                        </span>
                        <div className="flex justify-center">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider"
                            style={{ color: statusStyle.color, background: statusStyle.bg }}>
                            {statusStyle.label}
                          </span>
                        </div>
                        <div className="flex justify-center">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider"
                            style={{ color: encStyle.color, background: encStyle.bg }}>
                            {encStyle.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 px-1">
                          <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "oklch(0.18 0.015 250)" }}>
                            <div className="h-full rounded-full" style={{ width: `${tx.anomalyScore * 100}%`, background: anomalyColor }} />
                          </div>
                          <span className="text-[10px] tabular-nums font-mono" style={{ color: anomalyColor }}>
                            {tx.anomalyScore.toFixed(2)}
                          </span>
                        </div>
                        <span className="text-right text-[10px] text-muted-foreground tabular-nums">
                          {formatTime(tx.timestamp)}
                        </span>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              )}
              {!loading && filtered.length === 0 && (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  No transactions match filters
                </div>
              )}
            </div>

            <div className="px-4 py-2 shrink-0 flex items-center justify-between"
              style={{ borderTop: "1px solid oklch(0.18 0.015 250)" }}
            >
              <span className="text-[10px] text-muted-foreground">
                Showing {filtered.length} of {txList.length} — live via WebSocket
              </span>
              <span className="text-[10px] text-muted-foreground">Click any row for details</span>
            </div>
          </div>
        </main>
      </div>

      <TransactionDetailModal tx={detailTx} onClose={() => setDetailTx(null)} />
    </div>
  )
}
