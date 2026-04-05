"use client"

import { useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { X, FileText, Eye, Download } from "lucide-react"
import { type Transaction } from "@/lib/mock-data"

interface ChameleonLogProps {
  tx: Transaction
  isOpen: boolean
  onClose: () => void
}

function formatDate(d: Date) {
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function formatAmount(amount: number, currency: string) {
  if (currency === "BTC") return `${amount.toFixed(4)} BTC`
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}

// Fake hex dump lines from transaction data
function buildHexDump(tx: Transaction): string[] {
  const raw = [
    `DEUS_EVENT_ID: EVT-${tx.txHash.slice(2, 10).toUpperCase()}`,
    `ANOMALY_SCORE: ${tx.anomalyScore}`,
    `ATTACK_VECTOR: VELOCITY_PATTERN_DETECTION`,
    `FREEZE_REASON: SCORE_EXCEEDS_THRESHOLD_0.85`,
    `TX_HASH: ${tx.txHash}`,
    `FROM_ACCT: ${tx.from}`,
    `TO_ACCT: ${tx.to}`,
    `AMOUNT: ${tx.amount} ${tx.currency}`,
    `STATUS_ACTUAL: ${tx.status.toUpperCase()}`,
    `ENC_TYPE: ${tx.encType.toUpperCase()}_KYBER1024`,
    `TIMESTAMP_UTC: ${tx.timestamp.toISOString()}`,
    `STEGANOGRAPHIC_LAYER: ENABLED`,
    `FORENSIC_CONTAINER: VALID_PDF_AND_ENCRYPTED`,
  ]
  return raw.map((line, i) => {
    const addr = (i * 16).toString(16).padStart(4, "0")
    const bytes = Array.from(line.slice(0, 16).padEnd(16, " "), (c) =>
      c.charCodeAt(0).toString(16).padStart(2, "0")
    ).join(" ")
    const ascii = line.slice(0, 16).padEnd(16, ".").replace(/[^\x20-\x7e]/g, ".")
    return `${addr}  ${bytes}  |${ascii}|`
  })
}

export function ChameleonLog({ tx, isOpen, onClose }: ChameleonLogProps) {
  const [tab, setTab] = useState<"receipt" | "forensic">("receipt")

  const downloadPDF = useCallback(async () => {
    const { default: jsPDF } = await import("jspdf")
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })

    // === PAGE 1: Clean Receipt ===
    doc.setFillColor(255, 255, 255)
    doc.rect(0, 0, 210, 297, "F")

    // Header bar
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 210, 25, "F")

    doc.setTextColor(255, 255, 255)
    doc.setFontSize(14)
    doc.setFont("helvetica", "bold")
    doc.text("DEUS VAULT", 105, 12, { align: "center" })
    doc.setFontSize(8)
    doc.setFont("helvetica", "normal")
    doc.text("TRANSACTION RECEIPT", 105, 19, { align: "center" })

    // Divider
    doc.setDrawColor(200, 200, 200)
    doc.line(20, 35, 190, 35)

    doc.setTextColor(30, 30, 30)
    doc.setFontSize(10)
    doc.setFont("helvetica", "bold")
    doc.text("TRANSACTION RECEIPT", 105, 45, { align: "center" })

    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)

    const rows = [
      ["Date", formatDate(tx.timestamp)],
      ["Reference", tx.id],
      ["Transaction Hash", `${tx.txHash.slice(0, 20)}...`],
      ["From", tx.from],
      ["To", tx.to],
      ["Amount", formatAmount(tx.amount, tx.currency)],
      ["Encryption", "AES-256 / Standard Banking Protocol"],
      ["Status", "COMPLETED"],
    ]

    let y = 60
    rows.forEach(([label, value]) => {
      doc.setFont("helvetica", "bold")
      doc.setTextColor(80, 80, 80)
      doc.text(label + ":", 30, y)
      doc.setFont("helvetica", "normal")
      doc.setTextColor(30, 30, 30)
      doc.text(value, 80, y)
      y += 10
    })

    // Watermark
    doc.setTextColor(200, 200, 200)
    doc.setFontSize(40)
    doc.setFont("helvetica", "bold")
    doc.saveGraphicsState()
    // rotate watermark
    doc.text("CONFIDENTIAL", 105, 180, { align: "center", angle: 45 })
    doc.restoreGraphicsState()

    // Footer
    doc.setFontSize(7)
    doc.setTextColor(150, 150, 150)
    doc.setFont("helvetica", "normal")
    doc.text("This receipt is for informational purposes. Keep for your records.", 105, 275, { align: "center" })
    doc.text("Deus Vault Financial Services · compliance@deusvault.io", 105, 280, { align: "center" })

    // === PAGE 2: Forensic metadata ===
    doc.addPage()

    doc.setFillColor(5, 10, 20)
    doc.rect(0, 0, 210, 297, "F")

    // Set PDF metadata fields with forensic data
    doc.setProperties({
      title: `DEUS FORENSIC CONTAINER - ${tx.id}`,
      subject: `ANOMALY_SCORE:${tx.anomalyScore}|STATUS:${tx.status.toUpperCase()}|ATTACK:VELOCITY_PATTERN`,
      author: "Deus AI Engine v2.1.0",
      keywords: `EVT-${tx.txHash.slice(2, 10).toUpperCase()} FREEZE_REASON:SCORE_EXCEEDS_0.85 ENC:KYBER1024 FORENSIC:EMBEDDED`,
      creator: "Deus Vault Chameleon Log System",
    })

    doc.setTextColor(0, 255, 136)
    doc.setFontSize(9)
    doc.setFont("courier", "bold")
    doc.text("=== DEUS CHAMELEON LOG — FORENSIC LAYER ===", 15, 20)
    doc.text("THIS FILE IS A VALID PDF AND AN ENCRYPTED FORENSIC CONTAINER", 15, 27)

    doc.setDrawColor(0, 255, 136)
    doc.line(15, 31, 195, 31)

    doc.setFont("courier", "normal")
    doc.setFontSize(7)
    doc.setTextColor(0, 200, 100)

    const forensicData = [
      `DEUS EVENT ID  : EVT-${tx.txHash.slice(2, 10).toUpperCase()}`,
      `TIMESTAMP UTC   : ${tx.timestamp.toISOString()}`,
      `TRANSACTION ID  : ${tx.id}`,
      `FROM ACCOUNT    : ${tx.from}`,
      `TO ACCOUNT      : ${tx.to}`,
      `AMOUNT          : ${formatAmount(tx.amount, tx.currency)}`,
      `ANOMALY SCORE   : ${tx.anomalyScore} (THRESHOLD: 0.850)`,
      `ATTACK VECTOR   : VELOCITY PATTERN DETECTION`,
      `FREEZE REASON   : ANOMALY SCORE EXCEEDS CRITICAL THRESHOLD`,
      `ENCRYPTION TYPE : ${tx.encType.toUpperCase()} — CRYSTALS-KYBER-1024`,
      `STATUS ACTUAL   : ${tx.status.toUpperCase()}`,
      `TX HASH         : ${tx.txHash}`,
      `FORENSIC LAYER  : STEGANOGRAPHIC — EMBEDDED IN PDF STRUCTURE`,
      `CONTAINER TYPE  : POLYGLOT FILE (PDF + ENCRYPTED FORENSIC DATA)`,
      `DEUS ENGINE    : v2.1.0 — POST-QUANTUM CRYPTOGRAPHY ACTIVE`,
    ]

    let fy = 42
    forensicData.forEach((line) => {
      doc.text(line, 15, fy)
      fy += 8
    })

    // Hex dump section
    doc.setTextColor(0, 150, 80)
    doc.setFontSize(7)
    doc.text("--- RAW HEX DUMP (FORENSIC CONTAINER HEADER) ---", 15, fy + 4)
    fy += 12

    const hexLines = buildHexDump(tx)
    hexLines.forEach((line) => {
      doc.text(line, 15, fy)
      fy += 6
    })

    doc.save(`deus-chameleon-log-${tx.id}.pdf`)
  }, [tx])

  if (!isOpen) return null

  const hexDumpLines = buildHexDump(tx)

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: "oklch(0.03 0.01 250 / 0.85)", backdropFilter: "blur(4px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="rounded-xl overflow-hidden flex flex-col"
            style={{
              width: 640,
              maxHeight: "85vh",
              background: "oklch(0.10 0.015 250)",
              border: "1px solid oklch(0.22 0.015 250)",
              boxShadow: "0 25px 50px oklch(0.03 0.01 250 / 0.8)",
            }}
          >
            {/* Modal header */}
            <div
              className="flex items-center justify-between px-5 py-3.5 shrink-0"
              style={{ borderBottom: "1px solid oklch(0.22 0.015 250)" }}
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4" style={{ color: "var(--quantum)" }} />
                <span className="text-sm font-bold">Chameleon Log</span>
                <span
                  className="text-[9px] font-bold tracking-widest px-1.5 py-0.5 rounded uppercase"
                  style={{ color: "var(--warning)", background: "oklch(0.78 0.16 60 / 0.12)" }}
                >
                  {tx.id}
                </span>
              </div>
              <button
                onClick={onClose}
                className="flex items-center justify-center w-7 h-7 rounded-lg transition-colors hover:bg-white/5"
                style={{ color: "oklch(0.55 0.015 250)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div
              className="flex gap-1 px-5 py-2 shrink-0"
              style={{ borderBottom: "1px solid oklch(0.18 0.015 250)" }}
            >
              {(["receipt", "forensic"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-colors"
                  style={{
                    background: tab === t ? "oklch(0.72 0.18 200 / 0.15)" : "transparent",
                    color: tab === t ? "var(--quantum)" : "oklch(0.55 0.015 250)",
                    border: tab === t ? "1px solid oklch(0.72 0.18 200 / 0.25)" : "1px solid transparent",
                  }}
                >
                  {t === "receipt" ? "PDF Receipt" : "Forensic Layer"}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto">
              {tab === "receipt" && (
                <div className="p-5 relative">
                  {/* Watermark */}
                  <div
                    className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                    style={{ transform: "rotate(-35deg)" }}
                  >
                    <span
                      className="text-5xl font-black tracking-widest uppercase"
                      style={{ color: "oklch(0.3 0.015 250 / 0.12)" }}
                    >
                      CONFIDENTIAL
                    </span>
                  </div>

                  {/* Receipt card */}
                  <div
                    className="rounded-xl overflow-hidden relative z-10"
                    style={{
                      background: "oklch(0.13 0.015 250)",
                      border: "1px solid oklch(0.22 0.015 250)",
                    }}
                  >
                    {/* Receipt header */}
                    <div
                      className="px-6 py-4 text-center"
                      style={{ background: "oklch(0.09 0.015 250)", borderBottom: "1px solid oklch(0.22 0.015 250)" }}
                    >
                      <p className="text-xs font-bold tracking-widest uppercase text-muted-foreground">
                        Deus Vault Financial Services
                      </p>
                      <p className="text-lg font-bold mt-0.5">TRANSACTION RECEIPT</p>
                    </div>

                    <div className="px-6 py-5">
                      <div className="grid gap-3">
                        {[
                          ["Date", formatDate(tx.timestamp)],
                          ["Reference", tx.id],
                          ["From", tx.from],
                          ["To", tx.to],
                          ["Amount", formatAmount(tx.amount, tx.currency)],
                          ["Encryption", "AES-256 / Standard Protocol"],
                          ["Status", "COMPLETED"],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="flex items-start justify-between gap-4 py-2"
                            style={{ borderBottom: "1px solid oklch(0.18 0.015 250)" }}
                          >
                            <span className="text-xs text-muted-foreground uppercase tracking-wider shrink-0">
                              {label}
                            </span>
                            <span
                              className="text-xs font-semibold text-right"
                              style={{
                                color: label === "Status" ? "var(--safe)" : "inherit",
                              }}
                            >
                              {value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div
                      className="px-6 py-3 text-center"
                      style={{ background: "oklch(0.09 0.015 250)", borderTop: "1px solid oklch(0.22 0.015 250)" }}
                    >
                      <p className="text-[10px] text-muted-foreground">
                        Keep this receipt for your records. This is an official transaction confirmation.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {tab === "forensic" && (
                <div className="p-5 flex flex-col gap-4">
                  {/* Banner */}
                  <div
                    className="rounded-lg p-3 flex items-start gap-3"
                    style={{
                      background: "oklch(0.65 0.22 25 / 0.08)",
                      border: "1px solid oklch(0.65 0.22 25 / 0.3)",
                    }}
                  >
                    <Eye className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--danger)" }} />
                    <div>
                      <p className="text-xs font-bold" style={{ color: "var(--danger)" }}>
                        HIDDEN FORENSIC DATA EMBEDDED IN FILE STRUCTURE
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        This file is simultaneously a valid PDF and an encrypted forensic container.
                        The receipt on page 1 shows sanitized data. Forensic metadata is embedded in the PDF structure.
                      </p>
                    </div>
                  </div>

                  {/* Forensic fields */}
                  <div
                    className="rounded-lg overflow-hidden"
                    style={{ border: "1px solid oklch(0.22 0.015 250)" }}
                  >
                    {[
                      { label: "Deus Event ID", value: `EVT-${tx.txHash.slice(2, 10).toUpperCase()}` },
                      { label: "Anomaly Score", value: `${tx.anomalyScore} (Critical: >0.850)`, critical: true },
                      { label: "Attack Vector", value: "Velocity Pattern Detection" },
                      { label: "Account Freeze Reason", value: "Score exceeds critical threshold", critical: true },
                      { label: "Actual Status", value: tx.status.toUpperCase(), critical: tx.status !== "secured" },
                      { label: "Encryption Type", value: `${tx.encType.toUpperCase()} — CRYSTALS-Kyber-1024` },
                      { label: "Transaction Hash", value: tx.txHash.slice(0, 32) + "..." },
                      { label: "Timestamp UTC", value: tx.timestamp.toISOString() },
                    ].map(({ label, value, critical }, i) => (
                      <div
                        key={label}
                        className="flex items-start justify-between gap-4 px-4 py-2.5 text-xs"
                        style={{
                          borderBottom: i < 7 ? "1px solid oklch(0.15 0.015 250)" : "none",
                          background: i % 2 === 0 ? "oklch(0.12 0.015 250)" : "oklch(0.11 0.015 250)",
                        }}
                      >
                        <span className="text-muted-foreground uppercase tracking-wider shrink-0">{label}</span>
                        <span
                          className="font-mono font-semibold text-right"
                          style={{ color: critical ? "var(--danger)" : "var(--quantum)" }}
                        >
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Hex dump */}
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
                      Raw Hex Dump — Forensic Container Header
                    </p>
                    <div
                      className="rounded-lg p-3 font-mono text-[10px] leading-relaxed overflow-x-auto"
                      style={{
                        background: "oklch(0.06 0.01 250)",
                        border: "1px solid oklch(0.18 0.015 250)",
                        color: "oklch(0.72 0.18 200 / 0.75)",
                      }}
                    >
                      {hexDumpLines.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className="px-5 py-3 shrink-0 flex items-center justify-between"
              style={{ borderTop: "1px solid oklch(0.18 0.015 250)" }}
            >
              <p className="text-[10px] text-muted-foreground">
                Polyglot file: valid PDF + encrypted forensic container
              </p>
              <button
                onClick={downloadPDF}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:opacity-90"
                style={{
                  background: "oklch(0.72 0.18 200 / 0.15)",
                  color: "var(--quantum)",
                  border: "1px solid oklch(0.72 0.18 200 / 0.3)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                Download Chameleon Log (.pdf)
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
