"use client"

import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { FileText } from "lucide-react"
import { type Transaction } from "@/lib/mock-data"
import { TransactionSocket } from "@/lib/api"
import { ChameleonLog } from "./ChameleonLog"
import { TransactionDetailModal } from "./TransactionDetailModal"

const MAX_ROWS = 12

function formatHash(hash: string) {
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`
}

function formatAmount(amount: number, currency: string) {
  if (currency === "BTC") return `${amount.toFixed(4)} BTC`
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

const STATUS_STYLES: Record<Transaction["status"], { color: string; label: string; bg: string }> = {
  secured: { color: "var(--safe)", label: "SECURED", bg: "oklch(0.75 0.18 145 / 0.12)" },
  flagged: { color: "var(--warning)", label: "FLAGGED", bg: "oklch(0.78 0.16 60 / 0.12)" },
  frozen: { color: "var(--danger)", label: "FROZEN", bg: "oklch(0.65 0.22 25 / 0.12)" },
  rolled_back: { color: "oklch(0.72 0.18 290)", label: "ROLLED BACK", bg: "oklch(0.72 0.18 290 / 0.12)" },
}

const ENC_STYLES: Record<Transaction["encType"], { color: string; label: string; bg: string }> = {
  quantum: { color: "var(--quantum)", label: "KYBER", bg: "oklch(0.72 0.18 200 / 0.12)" },
  classical: { color: "oklch(0.55 0.015 250)", label: "RSA", bg: "oklch(0.18 0.015 250)" },
}

function SkeletonRow() {
  return (
    <div
      className="grid items-center px-3 py-2.5 text-xs border-b border-border/30"
      style={{ gridTemplateColumns: "120px 1fr 1fr 80px 70px 70px 28px" }}
    >
      {[120, 90, 90, 70, 55, 40].map((w, i) => (
        <div
          key={i}
          className="skeleton-shimmer h-3 rounded"
          style={{ width: w, maxWidth: "90%" }}
        />
      ))}
      <div />
    </div>
  )
}

export function TransactionFeed({ onNewTransaction }: { onNewTransaction?: (tx: Transaction) => void }) {
  const [txList, setTxList] = useState<Transaction[]>([])
  const [initialized, setInitialized] = useState(false)
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set())
  const [connectionStatus, setConnectionStatus] = useState<"connected" | "reconnecting">("reconnecting")
  const [chameleonTx, setChameleonTx] = useState<Transaction | null>(null)
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const socketRef = useRef<TransactionSocket | null>(null)

  useEffect(() => {
    // Show skeleton briefly, then mark ready for incoming data
    const initTimer = setTimeout(() => setInitialized(true), 500)

    socketRef.current = new TransactionSocket({
      onStatusChange: (status) => setConnectionStatus(status),
      onTransaction: (tx) => {
        setTxList((prev) => [tx, ...prev].slice(0, MAX_ROWS))

        if (tx.status === "flagged" || tx.status === "frozen") {
          setFlashIds((prev) => new Set([...prev, tx.id]))
          setTimeout(() => {
            setFlashIds((prev) => {
              const next = new Set(prev)
              next.delete(tx.id)
              return next
            })
          }, 1200)
        }

        onNewTransaction?.(tx)
      },
    })

    return () => {
      clearTimeout(initTimer)
      socketRef.current?.destroy()
    }
  }, [onNewTransaction])

  return (
    <>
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
            <span className="text-sm font-semibold">Live Transaction Feed</span>
            <span className="relative flex items-center justify-center w-2 h-2">
              <span
                className="absolute inline-flex w-full h-full rounded-full animate-ping opacity-75"
                style={{ background: "var(--danger)" }}
              />
              <span
                className="relative inline-flex w-2 h-2 rounded-full"
                style={{ background: "var(--danger)" }}
              />
            </span>
            <span
              className="text-[10px] font-bold tracking-widest uppercase"
              style={{ color: "var(--danger)" }}
            >
              LIVE
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  background: connectionStatus === "connected" ? "var(--safe)" : "var(--warning)",
                  boxShadow: connectionStatus === "connected"
                    ? "0 0 6px var(--safe)"
                    : "0 0 6px var(--warning)",
                  transition: "all 0.3s",
                }}
              />
              <span
                className="text-[10px] font-medium"
                style={{
                  color: connectionStatus === "connected" ? "var(--safe)" : "var(--warning)",
                  transition: "color 0.3s",
                }}
              >
                {connectionStatus === "connected" ? "Connected" : "Reconnecting..."}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              {txList.length} transactions
            </span>
          </div>
        </div>

        {/* Column headers */}
        <div
          className="grid px-3 py-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground shrink-0"
          style={{
            gridTemplateColumns: "120px 1fr 1fr 80px 70px 70px 28px",
            borderBottom: "1px solid oklch(0.18 0.015 250)",
          }}
        >
          <span>Tx Hash</span>
          <span>From</span>
          <span>To</span>
          <span className="text-right">Amount</span>
          <span className="text-center">Status</span>
          <span className="text-center">Enc</span>
          <span />
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-hidden">
          {!initialized ? (
            <div>
              {Array.from({ length: 6 }, (_, i) => <SkeletonRow key={i} />)}
            </div>
          ) : txList.length === 0 ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              Waiting for transactions…
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {txList.map((tx) => {
                const statusStyle = STATUS_STYLES[tx.status]
                const encStyle = ENC_STYLES[tx.encType]
                const isFlashing = flashIds.has(tx.id)
                const isFlagged = tx.status === "flagged" || tx.status === "frozen"
                return (
                  <motion.div
                    key={tx.id}
                    layout
                    initial={{ opacity: 0, x: 24 }}
                    animate={{
                      opacity: 1,
                      x: 0,
                      background: isFlashing
                        ? "oklch(0.65 0.22 25 / 0.15)"
                        : "oklch(0.65 0.22 25 / 0)",
                    }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="grid items-center px-3 py-2.5 text-xs border-b border-border/30 last:border-b-0 cursor-pointer hover:bg-white/[0.02] transition-colors"
                    style={{
                      gridTemplateColumns: "120px 1fr 1fr 80px 70px 70px 28px",
                    }}
                    onClick={() => setDetailTx(tx)}
                  >
                    <span
                      className="font-mono text-[11px] truncate"
                      style={{ color: "var(--quantum)" }}
                    >
                      {formatHash(tx.txHash)}
                    </span>
                    <span className="truncate text-foreground/80 pr-2">{tx.from}</span>
                    <span className="truncate text-foreground/80 pr-2">{tx.to}</span>
                    <span className="text-right font-semibold tabular-nums">
                      {formatAmount(tx.amount, tx.currency)}
                    </span>
                    <div className="flex justify-center">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider"
                        style={{ color: statusStyle.color, background: statusStyle.bg }}
                      >
                        {statusStyle.label}
                      </span>
                    </div>
                    <div className="flex justify-center">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider"
                        style={{ color: encStyle.color, background: encStyle.bg }}
                      >
                        {encStyle.label}
                      </span>
                    </div>
                    <div className="flex justify-center">
                      {isFlagged && (
                        <button
                          onClick={() => setChameleonTx(tx)}
                          className="flex items-center justify-center w-5 h-5 rounded transition-opacity hover:opacity-100 opacity-60"
                          title="Open Chameleon Log"
                          style={{ color: "var(--warning)" }}
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-2.5 shrink-0 flex items-center justify-between"
          style={{ borderTop: "1px solid oklch(0.18 0.015 250)" }}
        >
          <span className="text-[10px] text-muted-foreground">
            Live stream — backend push every 2.5s
          </span>
          <span className="text-[10px] text-muted-foreground">
            Max {MAX_ROWS} rows shown
          </span>
        </div>
      </div>

      {chameleonTx && (
        <ChameleonLog
          tx={chameleonTx}
          isOpen={true}
          onClose={() => setChameleonTx(null)}
        />
      )}
      <TransactionDetailModal
        tx={detailTx}
        onClose={() => setDetailTx(null)}
      />
    </>
  )
}
