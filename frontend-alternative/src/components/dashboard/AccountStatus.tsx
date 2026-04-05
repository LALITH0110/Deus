"use client"

import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ShieldCheck, AlertTriangle, Lock, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fetchAccounts, TransactionSocket, type Account } from "@/lib/api"

type AccountStatusType = Account["status"]

const STATUS_CONFIG: Record<
  AccountStatusType,
  { color: string; bg: string; border: string; label: string; Icon: React.ElementType }
> = {
  active: {
    color: "var(--safe)",
    bg: "oklch(0.75 0.18 145 / 0.06)",
    border: "oklch(0.75 0.18 145 / 0.3)",
    label: "ACTIVE",
    Icon: ShieldCheck,
  },
  frozen: {
    color: "var(--danger)",
    bg: "oklch(0.65 0.22 25 / 0.06)",
    border: "oklch(0.65 0.22 25 / 0.4)",
    label: "FROZEN",
    Icon: Lock,
  },
  monitoring: {
    color: "var(--warning)",
    bg: "oklch(0.78 0.16 60 / 0.06)",
    border: "oklch(0.78 0.16 60 / 0.3)",
    label: "MONITORING",
    Icon: AlertTriangle,
  },
}

function maskAccount(id: string) {
  return `••••  ••••  ${id.slice(-4)}`
}

export function AccountStatus() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const socketRef = useRef<TransactionSocket | null>(null)

  // Initial fetch
  useEffect(() => {
    fetchAccounts()
      .then(setAccounts)
      .catch(() => {/* backend not up yet — show empty */})
  }, [])

  // Listen for live account_update events from the shared WS
  useEffect(() => {
    socketRef.current = new TransactionSocket({
      onAccountUpdate: ({ name, status }) => {
        setAccounts((prev) =>
          prev.map((a) => (a.name === name ? { ...a, status } : a))
        )
      },
    })
    return () => socketRef.current?.destroy()
  }, [])

  const unfreeze = (name: string) => {
    setAccounts((prev) =>
      prev.map((a) => (a.name === name ? { ...a, status: "monitoring" } : a))
    )
    // Optimistic UI — backend will reflect this on next poll/reload
  }

  return (
    <div
      className="rounded-xl flex flex-col h-full overflow-hidden"
      style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 shrink-0"
        style={{ borderBottom: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4" style={{ color: "var(--quantum)" }} />
          <span className="text-sm font-semibold">Account Status</span>
        </div>
        <span className="text-xs text-muted-foreground">{accounts.length} accounts</span>
      </div>

      {/* Account list */}
      <div className="flex-1 p-3 flex flex-col gap-2.5">
        {accounts.length === 0 ? (
          <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
            Loading accounts…
          </div>
        ) : (
          <AnimatePresence>
            {accounts.map((account) => {
              const cfg = STATUS_CONFIG[account.status]
              return (
                <motion.div
                  key={account.id}
                  layout
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="relative rounded-lg p-3 overflow-hidden"
                  style={{
                    background: cfg.bg,
                    border: `1px solid ${cfg.border}`,
                    boxShadow:
                      account.status === "frozen"
                        ? "0 0 16px oklch(0.65 0.22 25 / 0.12)"
                        : "none",
                  }}
                >
                  {/* Frozen overlay */}
                  {account.status === "frozen" && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="absolute inset-0 flex items-center justify-end pr-3 pointer-events-none"
                      style={{ background: "oklch(0.65 0.22 25 / 0.03)" }}
                    >
                      <span
                        className="text-[28px] font-black tracking-widest opacity-10 select-none"
                        style={{ color: "var(--danger)" }}
                      >
                        FROZEN
                      </span>
                    </motion.div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <cfg.Icon
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: cfg.color }}
                        />
                        <span className="text-sm font-semibold truncate">{account.name}</span>
                      </div>
                      <p className="text-[11px] font-mono text-muted-foreground mb-1.5">
                        {maskAccount(account.id)}
                      </p>
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-[10px] text-muted-foreground">Balance</p>
                          <p className="text-sm font-bold tabular-nums">
                            ${account.balance.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground">Transactions</p>
                          <p className="text-sm font-bold tabular-nums">
                            {account.transactions.toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span
                        className="text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded"
                        style={{
                          color: cfg.color,
                          background: `${cfg.color}18`,
                          border: `1px solid ${cfg.color}33`,
                        }}
                      >
                        {cfg.label}
                      </span>
                      {account.status === "frozen" && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => unfreeze(account.name)}
                          className="text-[10px]"
                          style={{ color: "var(--warning)" }}
                        >
                          Unfreeze
                        </Button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}
