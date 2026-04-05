"use client"

import { motion, AnimatePresence } from "framer-motion"
import { X, ShieldCheck, ShieldAlert, CheckCircle2, AlertTriangle, Lock } from "lucide-react"
import { type Transaction } from "@/lib/mock-data"

interface Props {
  tx: Transaction | null
  onClose: () => void
}

function formatAmount(amount: number, currency: string) {
  if (currency === "BTC") return `${amount.toFixed(4)} BTC`
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}

function formatTs(d: Date) {
  return d.toLocaleString("en-US", {
    year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  })
}

const STATUS_COLOR: Record<Transaction["status"], string> = {
  secured: "var(--safe)",
  flagged: "var(--warning)",
  frozen: "var(--danger)",
  rolled_back: "oklch(0.72 0.18 290)",
}

function AnomalyBar({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color = score > 0.85 ? "var(--danger)" : score > 0.65 ? "var(--warning)" : "var(--safe)"
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-muted-foreground">Anomaly Score</span>
        <span className="font-bold tabular-nums" style={{ color }}>{score.toFixed(3)}</span>
      </div>
      <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "oklch(0.18 0.015 250)" }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground mt-0.5">
        <span>Safe</span>
        <span style={{ color: "var(--warning)" }}>&gt;0.65 flag</span>
        <span style={{ color: "var(--danger)" }}>&gt;0.85 freeze</span>
      </div>
    </div>
  )
}

function CiphertextBlock({ hex }: { hex: string }) {
  // Format as 32-char rows
  const rows = hex.match(/.{1,64}/g) ?? []
  return (
    <div
      className="rounded-lg p-3 font-mono text-[10px] leading-relaxed overflow-y-auto"
      style={{ background: "oklch(0.07 0.015 250)", maxHeight: 120, color: "var(--quantum)" }}
    >
      {rows.map((row, i) => (
        <div key={i} className="flex gap-3">
          <span className="text-muted-foreground select-none w-8 shrink-0">
            {(i * 32).toString(16).padStart(4, "0")}
          </span>
          <span>{row}</span>
        </div>
      ))}
    </div>
  )
}

export function TransactionDetailModal({ tx, onClose }: Props) {
  if (!tx) return null

  const isQuantum = tx.encType === "quantum"
  const hasCiphertext = isQuantum && tx.encCiphertext && tx.encCiphertext.length > 0
  const statusColor = STATUS_COLOR[tx.status]

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: "oklch(0.05 0.015 250 / 0.85)" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="w-full max-w-lg rounded-2xl overflow-hidden flex flex-col"
          style={{
            background: "var(--card)",
            border: "1px solid oklch(0.25 0.015 250)",
            maxHeight: "90vh",
          }}
          initial={{ scale: 0.95, y: 16 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 16 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-5 py-4 shrink-0"
            style={{ borderBottom: "1px solid oklch(0.22 0.015 250)" }}
          >
            <div className="flex items-center gap-2">
              {isQuantum
                ? <ShieldCheck className="w-4 h-4" style={{ color: "var(--quantum)" }} />
                : <ShieldAlert className="w-4 h-4" style={{ color: "oklch(0.55 0.015 250)" }} />
              }
              <span className="text-sm font-semibold">Transaction Detail</span>
              <span
                className="text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded"
                style={{ color: statusColor, background: `${statusColor}18`, border: `1px solid ${statusColor}33` }}
              >
                {tx.status.replace("_", " ")}
              </span>
            </div>
            <button
              onClick={onClose}
              className="flex items-center justify-center w-7 h-7 rounded-lg transition-colors hover:bg-white/5"
              style={{ color: "var(--muted-foreground)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="overflow-y-auto flex-1 p-5 flex flex-col gap-4">

            {/* Core fields */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "TX ID", value: tx.id },
                { label: "Timestamp", value: formatTs(tx.timestamp) },
                { label: "From", value: tx.from },
                { label: "To", value: tx.to },
                { label: "Amount", value: formatAmount(tx.amount, tx.currency) },
                { label: "TX Hash", value: `${tx.txHash.slice(0, 18)}…` },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg px-3 py-2" style={{ background: "oklch(0.12 0.015 250)" }}>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{label}</p>
                  <p className="text-xs font-mono font-semibold mt-0.5 truncate">{value}</p>
                </div>
              ))}
            </div>

            {/* Anomaly score */}
            <AnomalyBar score={tx.anomalyScore} />

            {/* Encryption section */}
            <div
              className="rounded-xl p-4 flex flex-col gap-3"
              style={{
                background: isQuantum ? "oklch(0.72 0.18 200 / 0.04)" : "oklch(0.12 0.015 250)",
                border: `1px solid ${isQuantum ? "oklch(0.72 0.18 200 / 0.2)" : "oklch(0.22 0.015 250)"}`,
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isQuantum
                    ? <ShieldCheck className="w-4 h-4" style={{ color: "var(--quantum)" }} />
                    : <Lock className="w-4 h-4" style={{ color: "oklch(0.55 0.015 250)" }} />
                  }
                  <span className="text-xs font-semibold">
                    {isQuantum ? "CRYSTALS-Kyber-1024 KEM" : "Classical RSA (Legacy)"}
                  </span>
                </div>
                {isQuantum && (
                  <div className="flex items-center gap-1.5">
                    {tx.encVerified
                      ? <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--safe)" }} />
                      : <AlertTriangle className="w-3.5 h-3.5" style={{ color: "var(--warning)" }} />
                    }
                    <span
                      className="text-[10px] font-bold"
                      style={{ color: tx.encVerified ? "var(--safe)" : "var(--warning)" }}
                    >
                      {tx.encVerified ? "KEM VERIFIED" : "UNVERIFIED"}
                    </span>
                  </div>
                )}
              </div>

              {isQuantum && tx.encSharedSecretPreview && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg px-3 py-2" style={{ background: "oklch(0.10 0.015 250)" }}>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-widest">Shared Secret Preview</p>
                    <p className="text-xs font-mono font-semibold mt-0.5" style={{ color: "var(--quantum)" }}>
                      {tx.encSharedSecretPreview}…
                    </p>
                  </div>
                  <div className="rounded-lg px-3 py-2" style={{ background: "oklch(0.10 0.015 250)" }}>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-widest">Ciphertext Size</p>
                    <p className="text-xs font-mono font-semibold mt-0.5" style={{ color: "var(--quantum)" }}>
                      {tx.encCiphertext ? tx.encCiphertext.length / 2 : 0} bytes
                    </p>
                  </div>
                </div>
              )}

              {hasCiphertext && (
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest mb-1.5">
                    Kyber Ciphertext (hex)
                  </p>
                  <CiphertextBlock hex={tx.encCiphertext!} />
                </div>
              )}

              {!isQuantum && (
                <p className="text-[11px] text-muted-foreground">
                  This transaction used legacy RSA encryption — vulnerable to quantum attacks.
                  5.3% of traffic still routes through classical channels.
                </p>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
