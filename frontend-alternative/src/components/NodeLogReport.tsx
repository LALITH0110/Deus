"use client"

import { FileDown } from "lucide-react"

export function NodeLogReport() {
  const download = () => {
    const a = document.createElement("a")
    a.href = "/deus-full-report.jpeg"
    a.download = "deus-full-report.jpeg"
    a.click()
  }

  return (
    <button
      onClick={download}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold tracking-wider uppercase transition-opacity hover:opacity-80"
      style={{ background: "#0D2A1F", color: "#00FF88", border: "1px solid #00FF88", fontFamily: "var(--font-geist-mono, monospace)" }}
    >
      <FileDown className="w-3.5 h-3.5" />
      Node Report
    </button>
  )
}
