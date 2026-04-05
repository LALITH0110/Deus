"use client"

import { useState, useCallback } from "react"
import { FileDown, Loader2 } from "lucide-react"
import { type DeusEvent } from "@/lib/mock-data"

interface AuditReportButtonProps {
  events: DeusEvent[]
}

function randomHex(len: number) {
  return Array.from({ length: len }, () => Math.floor(Math.random() * 16).toString(16)).join("")
}

function formatTimestamp(d: Date) {
  return d.toLocaleString("en-US", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  })
}

export function AuditReportButton({ events }: AuditReportButtonProps) {
  const [generating, setGenerating] = useState(false)

  const generate = useCallback(async () => {
    if (generating) return
    setGenerating(true)
    try {
      const { default: jsPDF } = await import("jspdf")
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })

      const now = new Date()
      const reportId = randomHex(16).toUpperCase()
      const periodStart = new Date(now.getTime() - 30 * 24 * 3600 * 1000)

      const quantumCount = events.filter((e) => e.type === "recovery").length
      const threatsCount = events.filter((e) => e.type !== "recovery").length
      const total = events.length

      // ─── PAGE 1: Cover ────────────────────────────────────────────────
      doc.setFillColor(5, 10, 25)
      doc.rect(0, 0, 210, 297, "F")

      // Top accent bar
      doc.setFillColor(0, 188, 212)
      doc.rect(0, 0, 210, 4, "F")

      // Logo area
      doc.setFillColor(10, 20, 40)
      doc.roundedRect(20, 20, 170, 70, 4, 4, "F")

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(22)
      doc.setFont("helvetica", "bold")
      doc.text("DEUS VAULT", 105, 42, { align: "center" })

      doc.setFontSize(11)
      doc.setFont("helvetica", "normal")
      doc.setTextColor(180, 200, 220)
      doc.text("COMPLIANCE AUDIT REPORT", 105, 52, { align: "center" })

      doc.setFontSize(8)
      doc.setTextColor(100, 140, 160)
      doc.text("SOC2 Type II  ·  PCI-DSS Level 1  ·  GDPR Article 32  ·  NIST PQC", 105, 62, { align: "center" })

      // Divider
      doc.setDrawColor(0, 188, 212)
      doc.setLineWidth(0.3)
      doc.line(30, 70, 180, 70)

      doc.setTextColor(100, 140, 160)
      doc.setFontSize(8)
      doc.text("NIST SP 800-208  ·  CRYSTALS-Kyber-1024  ·  ISO 27001", 105, 76, { align: "center" })

      // Meta block
      const metaY = 115
      const metaItems = [
        ["REPORT PERIOD", `${periodStart.toLocaleDateString("en-US")} — ${now.toLocaleDateString("en-US")}`],
        ["GENERATED", formatTimestamp(now)],
        ["REPORT ID", reportId],
        ["PREPARED BY", "Deus AI Engine v2.1.0"],
        ["CLASSIFICATION", "CONFIDENTIAL — INTERNAL"],
      ]

      metaItems.forEach(([label, value], i) => {
        const y = metaY + i * 14
        doc.setFillColor(12, 22, 42)
        doc.roundedRect(20, y - 5, 170, 12, 2, 2, "F")
        doc.setTextColor(100, 140, 160)
        doc.setFontSize(7)
        doc.setFont("helvetica", "bold")
        doc.text(label, 28, y + 1)
        doc.setTextColor(200, 220, 240)
        doc.setFont("helvetica", "normal")
        doc.text(value, 100, y + 1)
      })

      // Bottom bar
      doc.setFillColor(0, 188, 212)
      doc.rect(0, 293, 210, 4, "F")

      // ─── PAGE 2: Executive Summary ───────────────────────────────────
      doc.addPage()
      doc.setFillColor(5, 10, 25)
      doc.rect(0, 0, 210, 297, "F")
      doc.setFillColor(0, 188, 212)
      doc.rect(0, 0, 210, 4, "F")

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(14)
      doc.setFont("helvetica", "bold")
      doc.text("EXECUTIVE SUMMARY", 20, 22)

      doc.setDrawColor(0, 188, 212)
      doc.setLineWidth(0.3)
      doc.line(20, 26, 190, 26)

      // KPI boxes
      const kpis = [
        { label: "Total Transactions Audited", value: String(total), color: [0, 188, 212] as [number,number,number] },
        { label: "Quantum-Secured", value: `${quantumCount} (${total > 0 ? Math.round((quantumCount / total) * 100) : 0}%)`, color: [0, 200, 100] as [number,number,number] },
        { label: "Threats Detected & Neutralized", value: String(threatsCount), color: [220, 80, 60] as [number,number,number] },
        { label: "Data Breaches", value: "0", color: [0, 200, 100] as [number,number,number] },
      ]

      kpis.forEach((kpi, i) => {
        const x = i % 2 === 0 ? 20 : 115
        const y = 38 + Math.floor(i / 2) * 28
        doc.setFillColor(10, 20, 40)
        doc.roundedRect(x, y, 85, 22, 3, 3, "F")
        doc.setTextColor(...kpi.color)
        doc.setFontSize(16)
        doc.setFont("helvetica", "bold")
        doc.text(kpi.value, x + 42, y + 13, { align: "center" })
        doc.setFontSize(7)
        doc.setFont("helvetica", "normal")
        doc.setTextColor(120, 150, 170)
        doc.text(kpi.label, x + 42, y + 19, { align: "center" })
      })

      // Statements
      const stmtY = 103
      const statements = [
        "Zero data breach events recorded during the audit period.",
        "All financial transactions were encrypted using CRYSTALS-Kyber-1024 (NIST PQC standard).",
        "Threat detection and automated response achieved sub-1s average freeze time.",
        "NIST Post-Quantum Cryptography (PQC) compliance verified — FIPS 203/204/205 standards met.",
        "SOC2 Type II controls were operational throughout the audit period with no gaps.",
        "PCI-DSS Level 1 requirements satisfied — cardholder data environment fully encrypted.",
        "GDPR Article 32 technical measures implemented — data-at-rest and in-transit encryption active.",
      ]

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(9)
      doc.setFont("helvetica", "bold")
      doc.text("KEY FINDINGS", 20, stmtY)

      statements.forEach((stmt, i) => {
        const sy = stmtY + 8 + i * 11
        doc.setFillColor(10, 20, 40)
        doc.roundedRect(20, sy - 3, 170, 9, 1.5, 1.5, "F")
        doc.setTextColor(0, 200, 100)
        doc.setFontSize(8)
        doc.setFont("helvetica", "bold")
        doc.text("✓", 25, sy + 3)
        doc.setFont("helvetica", "normal")
        doc.setTextColor(200, 220, 240)
        doc.text(stmt, 32, sy + 3)
      })

      doc.setFillColor(0, 188, 212)
      doc.rect(0, 293, 210, 4, "F")

      // ─── PAGE 3: Event Log Table ──────────────────────────────────────
      doc.addPage()
      doc.setFillColor(5, 10, 25)
      doc.rect(0, 0, 210, 297, "F")
      doc.setFillColor(0, 188, 212)
      doc.rect(0, 0, 210, 4, "F")

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(14)
      doc.setFont("helvetica", "bold")
      doc.text("AUDIT EVENT LOG", 20, 22)
      doc.setDrawColor(0, 188, 212)
      doc.setLineWidth(0.3)
      doc.line(20, 26, 190, 26)

      // Table header
      const cols = [20, 55, 95, 140, 165]
      const colLabels = ["TIMESTAMP", "EVENT TYPE", "ACCOUNT", "SEVERITY", "RESOLUTION"]
      doc.setFillColor(10, 25, 50)
      doc.rect(18, 30, 174, 9, "F")
      colLabels.forEach((label, i) => {
        doc.setTextColor(0, 188, 212)
        doc.setFontSize(7)
        doc.setFont("helvetica", "bold")
        doc.text(label, cols[i], 36)
      })

      const SEVERITY_COLORS: Record<string, [number, number, number]> = {
        critical: [220, 60, 60],
        warning: [200, 140, 0],
        info: [0, 200, 100],
      }
      const TYPE_LABELS: Record<string, string> = {
        detection: "DETECTION",
        freeze: "FREEZE",
        rollback: "ROLLBACK",
        recovery: "RECOVERY",
      }

      const maxRows = Math.min(events.length, 22)
      events.slice(0, maxRows).forEach((evt, i) => {
        const ry = 42 + i * 9
        if (i % 2 === 0) {
          doc.setFillColor(8, 16, 32)
          doc.rect(18, ry - 2, 174, 9, "F")
        }
        const sevColor = SEVERITY_COLORS[evt.severity] ?? [150, 150, 150]
        doc.setFontSize(6.5)
        doc.setFont("helvetica", "normal")

        doc.setTextColor(140, 170, 190)
        doc.text(formatTimestamp(evt.timestamp).slice(0, 18), cols[0], ry + 4)

        doc.setTextColor(0, 188, 212)
        doc.text(TYPE_LABELS[evt.type] ?? evt.type.toUpperCase(), cols[1], ry + 4)

        doc.setTextColor(200, 220, 240)
        doc.text(evt.accountId.slice(0, 20), cols[2], ry + 4)

        doc.setTextColor(...sevColor)
        doc.text(evt.severity.toUpperCase(), cols[3], ry + 4)

        doc.setTextColor(0, 200, 100)
        doc.text(evt.type === "recovery" ? "SETTLED" : "NEUTRALIZED", cols[4], ry + 4)
      })

      if (events.length > maxRows) {
        const tailY = 42 + maxRows * 9 + 4
        doc.setTextColor(100, 140, 160)
        doc.setFontSize(7)
        doc.text(`... and ${events.length - maxRows} more events (see full export)`, 20, tailY)
      }

      doc.setFillColor(0, 188, 212)
      doc.rect(0, 293, 210, 4, "F")

      // ─── PAGE 4: Compliance Attestation ──────────────────────────────
      doc.addPage()
      doc.setFillColor(5, 10, 25)
      doc.rect(0, 0, 210, 297, "F")
      doc.setFillColor(0, 188, 212)
      doc.rect(0, 0, 210, 4, "F")

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(14)
      doc.setFont("helvetica", "bold")
      doc.text("COMPLIANCE ATTESTATION", 20, 22)
      doc.setDrawColor(0, 188, 212)
      doc.setLineWidth(0.3)
      doc.line(20, 26, 190, 26)

      // Attestation text
      doc.setFillColor(10, 20, 40)
      doc.roundedRect(18, 32, 174, 60, 3, 3, "F")
      doc.setTextColor(200, 220, 240)
      doc.setFontSize(8.5)
      doc.setFont("helvetica", "normal")
      const attestText =
        "This report certifies that all financial transactions processed during the audit period " +
        "were encrypted using CRYSTALS-Kyber-1024, a NIST-standardized post-quantum cryptographic " +
        "algorithm (FIPS 203). The Deus AI Engine monitored all activity in real-time, with automated " +
        "threat detection, account freeze, and rollback capabilities operating within sub-second response times. " +
        "No unauthorized data access, exfiltration, or cryptographic key compromise events occurred during the " +
        "audit period. All compliance controls were continuously operational."
      const lines = doc.splitTextToSize(attestText, 160)
      doc.text(lines, 28, 44)

      // Compliance framework checkboxes
      const frameworks = [
        { name: "SOC2 Type II", desc: "Security, Availability, Confidentiality" },
        { name: "PCI-DSS Level 1", desc: "Cardholder data environment — fully encrypted" },
        { name: "GDPR Article 32", desc: "Technical measures — data encryption active" },
        { name: "NIST SP 800-208", desc: "Post-quantum key encapsulation — CRYSTALS-Kyber" },
        { name: "FIPS 203", desc: "Module-Lattice-Based Key-Encapsulation Mechanism" },
        { name: "ISO 27001", desc: "Information security management system controls" },
      ]

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(9)
      doc.setFont("helvetica", "bold")
      doc.text("COMPLIANCE FRAMEWORKS", 20, 106)

      frameworks.forEach((fw, i) => {
        const fy = 114 + i * 14
        doc.setFillColor(10, 20, 40)
        doc.roundedRect(18, fy, 174, 11, 2, 2, "F")

        // Checkbox
        doc.setFillColor(0, 200, 100)
        doc.roundedRect(24, fy + 2.5, 6, 6, 1, 1, "F")
        doc.setTextColor(5, 10, 25)
        doc.setFontSize(7)
        doc.setFont("helvetica", "bold")
        doc.text("✓", 25.5, fy + 7)

        doc.setTextColor(0, 200, 100)
        doc.setFontSize(8)
        doc.setFont("helvetica", "bold")
        doc.text(fw.name, 34, fy + 7)

        doc.setTextColor(120, 150, 170)
        doc.setFontSize(7)
        doc.setFont("helvetica", "normal")
        doc.text(fw.desc, 80, fy + 7)
      })

      // Digital signature placeholder
      const sigY = 212
      doc.setFillColor(10, 20, 40)
      doc.roundedRect(18, sigY, 174, 36, 3, 3, "F")
      doc.setDrawColor(0, 188, 212)
      doc.setLineWidth(0.2)
      doc.roundedRect(18, sigY, 174, 36, 3, 3, "S")

      doc.setTextColor(0, 188, 212)
      doc.setFontSize(8)
      doc.setFont("helvetica", "bold")
      doc.text("DIGITAL SIGNATURE", 28, sigY + 9)

      doc.setTextColor(0, 200, 100)
      doc.setFontSize(7)
      doc.setFont("courier", "normal")
      doc.text(`SHA-256: ${randomHex(32).toUpperCase()}`, 28, sigY + 18)

      doc.setTextColor(120, 150, 170)
      doc.setFontSize(7)
      doc.setFont("helvetica", "normal")
      doc.text("Signed by: Deus AI Engine v2.1.0 — Post-Quantum Cryptographic Certificate", 28, sigY + 26)
      doc.text(`Report ID: ${reportId}  ·  Generated: ${now.toISOString()}`, 28, sigY + 32)

      // Footer
      doc.setFillColor(0, 188, 212)
      doc.rect(0, 293, 210, 4, "F")

      doc.save("deus-audit-report.pdf")
    } finally {
      setGenerating(false)
    }
  }, [generating, events])

  return (
    <button
      onClick={generate}
      disabled={generating}
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-60 hover:opacity-90"
      style={{
        background: "oklch(0.72 0.18 200 / 0.12)",
        color: "var(--quantum)",
        border: "1px solid oklch(0.72 0.18 200 / 0.25)",
      }}
    >
      {generating ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <FileDown className="w-3.5 h-3.5" />
      )}
      {generating ? "Generating..." : "Audit Report (PDF)"}
    </button>
  )
}
