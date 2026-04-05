"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { Shield, AlertTriangle, Lock, TrendingUp, Search } from "lucide-react"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { LiveClock } from "@/components/dashboard/LiveClock"
import { MOCK_ACCOUNTS, generateTransaction, type Transaction } from "@/lib/mock-data"
import { fetchAccounts, TransactionSocket, type Account as ApiAccount } from "@/lib/api"

const STATUS_CONFIG = {
  active: { color: "var(--safe)", label: "ACTIVE", bg: "oklch(0.75 0.18 145 / 0.12)", border: "oklch(0.75 0.18 145 / 0.25)" },
  monitoring: { color: "var(--warning)", label: "MONITORING", bg: "oklch(0.78 0.16 60 / 0.12)", border: "oklch(0.78 0.16 60 / 0.35)" },
  frozen: { color: "var(--danger)", label: "FROZEN", bg: "oklch(0.65 0.22 25 / 0.12)", border: "oklch(0.65 0.22 25 / 0.4)" },
}

function formatBalance(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}

function formatAmount(tx: Transaction) {
  if (tx.currency === "BTC") return `${tx.amount.toFixed(4)} BTC`
  return `${tx.currency} ${tx.amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
}

function healthScore(acc: ApiAccount) {
  return acc.health_score
}

const FALLBACK_ACCOUNTS: ApiAccount[] = MOCK_ACCOUNTS.map((acc) => ({
  ...acc,
  quantum_coverage: 90,
  health_score: acc.status === "frozen" ? 12 : acc.status === "monitoring" ? 58 : 92,
}))

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<ApiAccount[]>(FALLBACK_ACCOUNTS)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "monitoring" | "frozen">("all")
  const socketRef = useRef<TransactionSocket | null>(null)

  useEffect(() => {
    fetchAccounts().then(setAccounts).catch(() => {})

    socketRef.current = new TransactionSocket({
      onAccountUpdate: (update) => {
        setAccounts((prev) =>
          prev.map((a) =>
            a.name === update.name ? { ...a, status: update.status } : a
          )
        )
      },
    })

    return () => {
      socketRef.current?.destroy()
    }
  }, [])

  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      if (statusFilter !== "all" && acc.status !== statusFilter) return false
      if (search) {
        const q = search.toLowerCase()
        return acc.name.toLowerCase().includes(q) || acc.id.toLowerCase().includes(q)
      }
      return true
    })
  }, [accounts, search, statusFilter])

  const [recentTx] = useState<Record<string, Transaction[]>>(() => {
    const map: Record<string, Transaction[]> = {}
    MOCK_ACCOUNTS.forEach((acc) => {
      map[acc.id] = Array.from({ length: 3 }, () => ({
        ...generateTransaction(),
        from: acc.name,
        timestamp: new Date(Date.now() - Math.random() * 3_600_000),
      }))
    })
    return map
  })

  const totalAssets = accounts.reduce((s, a) => s + a.balance, 0)

  function handleUnfreeze(id: string) {
    setAccounts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: "monitoring" as const } : a))
    )
  }

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header
          className="shrink-0 flex items-center justify-between px-6 py-3"
          style={{
            background: "oklch(0.09 0.015 250)",
            borderBottom: "1px solid oklch(0.22 0.015 250)",
          }}
        >
          <div>
            <h1 className="text-base font-bold tracking-tight">Account Management</h1>
            <p className="text-xs text-muted-foreground">Quantum-protected institutional accounts</p>
          </div>
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
              style={{
                background: "oklch(0.72 0.18 200 / 0.07)",
                border: "1px solid oklch(0.72 0.18 200 / 0.15)",
              }}
            >
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest">System Time</span>
              <LiveClock />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {/* Search + filter bar */}
          <div
            className="rounded-xl px-4 py-3 flex items-center gap-3 flex-wrap"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg flex-1 min-w-48"
              style={{ background: "oklch(0.11 0.015 250)", border: "1px solid oklch(0.22 0.015 250)" }}
            >
              <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <input
                className="bg-transparent text-xs outline-none placeholder:text-muted-foreground w-full"
                placeholder="Search by name or account ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(["all", "active", "monitoring", "frozen"] as const).map((s) => {
                const isActive = statusFilter === s
                const colorMap = { all: "var(--quantum)", active: "var(--safe)", monitoring: "var(--warning)", frozen: "var(--danger)" }
                return (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className="px-2.5 py-1 rounded text-[10px] font-semibold uppercase tracking-wider transition-all"
                    style={{
                      background: isActive ? `${colorMap[s]}18` : "oklch(0.11 0.015 250)",
                      color: isActive ? colorMap[s] : "oklch(0.45 0.015 250)",
                      border: isActive ? `1px solid ${colorMap[s]}44` : "1px solid oklch(0.22 0.015 250)",
                    }}
                  >
                    {s === "all" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Total assets summary */}
          <div
            className="rounded-xl px-6 py-4 flex items-center justify-between"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                Total Assets Under Protection
              </p>
              <p className="text-3xl font-bold tabular-nums" style={{ color: "var(--quantum)" }}>
                {formatBalance(totalAssets)}
              </p>
            </div>
            <div className="flex items-center gap-6 text-right">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Accounts</p>
                <p className="text-xl font-bold">{accounts.length}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Active</p>
                <p className="text-xl font-bold" style={{ color: "var(--safe)" }}>
                  {accounts.filter((a) => a.status === "active").length}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Monitoring</p>
                <p className="text-xl font-bold" style={{ color: "var(--warning)" }}>
                  {accounts.filter((a) => a.status === "monitoring").length}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Frozen</p>
                <p className="text-xl font-bold" style={{ color: "var(--danger)" }}>
                  {accounts.filter((a) => a.status === "frozen").length}
                </p>
              </div>
            </div>
          </div>

          {/* Account cards */}
          {filteredAccounts.length === 0 && (
            <div className="flex items-center justify-center h-32 text-sm text-muted-foreground rounded-xl" style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}>
              No accounts match filters
            </div>
          )}
          {filteredAccounts.map((acc) => {
            const cfg = STATUS_CONFIG[acc.status]
            const health = healthScore(acc)
            const coverage = acc.quantum_coverage
            const txs = recentTx[acc.id] ?? []
            const isFrozen = acc.status === "frozen"
            const isMonitoring = acc.status === "monitoring"

            return (
              <div
                key={acc.id}
                className="rounded-xl p-5 relative overflow-hidden"
                style={{
                  background: "var(--card)",
                  border: `1px solid ${cfg.border}`,
                  boxShadow: isFrozen ? `0 0 24px oklch(0.65 0.22 25 / 0.12)` : "none",
                }}
              >
                {/* Frozen watermark */}
                {isFrozen && (
                  <div
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                    style={{ zIndex: 0 }}
                  >
                    <span
                      className="text-7xl font-black tracking-widest select-none rotate-[-20deg]"
                      style={{ color: "oklch(0.65 0.22 25 / 0.07)" }}
                    >
                      FROZEN
                    </span>
                  </div>
                )}

                <div className="relative" style={{ zIndex: 1 }}>
                  {/* Top row */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex items-center justify-center w-10 h-10 rounded-xl"
                        style={{ background: cfg.bg }}
                      >
                        {isFrozen ? (
                          <Lock className="w-5 h-5" style={{ color: cfg.color }} />
                        ) : isMonitoring ? (
                          <AlertTriangle className="w-5 h-5" style={{ color: cfg.color }} />
                        ) : (
                          <Shield className="w-5 h-5" style={{ color: cfg.color }} />
                        )}
                      </div>
                      <div>
                        <h2 className="text-base font-bold">{acc.name}</h2>
                        <p className="text-xs font-mono text-muted-foreground">{acc.id}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className="text-[10px] font-bold tracking-widest px-2 py-1 rounded"
                        style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}
                      >
                        {cfg.label}
                      </span>
                      {isFrozen && (
                        <button
                          onClick={() => handleUnfreeze(acc.id)}
                          className="text-[10px] font-bold tracking-wider px-3 py-1 rounded transition-all hover:opacity-80"
                          style={{
                            color: "var(--danger)",
                            background: "oklch(0.65 0.22 25 / 0.15)",
                            border: "1px solid oklch(0.65 0.22 25 / 0.4)",
                          }}
                        >
                          UNFREEZE
                        </button>
                      )}
                      {isMonitoring && (
                        <button
                          className="text-[10px] font-bold tracking-wider px-3 py-1 rounded transition-all hover:opacity-80"
                          style={{
                            color: "var(--warning)",
                            background: "oklch(0.78 0.16 60 / 0.15)",
                            border: "1px solid oklch(0.78 0.16 60 / 0.4)",
                          }}
                        >
                          REQUEST REVIEW
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stats grid */}
                  <div className="grid grid-cols-4 gap-4 mb-4">
                    {/* Balance */}
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-0.5">Balance</p>
                      <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--foreground)" }}>
                        {formatBalance(acc.balance)}
                      </p>
                    </div>

                    {/* Transactions */}
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-0.5">Transactions</p>
                      <p className="text-2xl font-bold tabular-nums">{acc.transactions.toLocaleString()}</p>
                    </div>

                    {/* Quantum coverage */}
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                        Quantum Coverage
                      </p>
                      <div className="flex items-center gap-2">
                        <div
                          className="flex-1 h-2 rounded-full overflow-hidden"
                          style={{ background: "oklch(0.18 0.015 250)" }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${coverage}%`,
                              background: coverage > 90 ? "var(--quantum)" : coverage > 70 ? "var(--warning)" : "var(--danger)",
                            }}
                          />
                        </div>
                        <span className="text-sm font-bold tabular-nums" style={{ color: "var(--quantum)" }}>
                          {coverage}%
                        </span>
                      </div>
                    </div>

                    {/* Account health */}
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                        Account Health
                      </p>
                      <div className="flex items-center gap-2">
                        <TrendingUp
                          className="w-4 h-4"
                          style={{ color: health > 80 ? "var(--safe)" : health > 50 ? "var(--warning)" : "var(--danger)" }}
                        />
                        <span
                          className="text-lg font-bold"
                          style={{ color: health > 80 ? "var(--safe)" : health > 50 ? "var(--warning)" : "var(--danger)" }}
                        >
                          {health}/100
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Recent activity */}
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Recent Activity</p>
                    <div className="flex flex-col gap-1">
                      {txs.map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between px-3 py-1.5 rounded-lg text-xs"
                          style={{ background: "oklch(0.11 0.015 250)" }}
                        >
                          <span className="font-mono text-[10px]" style={{ color: "var(--quantum)" }}>
                            {tx.txHash.slice(0, 14)}…
                          </span>
                          <span className="text-muted-foreground">→ {tx.to}</span>
                          <span className="font-semibold tabular-nums">{formatAmount(tx)}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {tx.timestamp.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </main>
      </div>
    </div>
  )
}
