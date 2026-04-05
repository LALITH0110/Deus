import Link from "next/link"
import { ShieldOff } from "lucide-react"

export default function NotFound() {
  return (
    <div
      className="hex-bg min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center"
      style={{ background: "oklch(0.08 0.015 250)" }}
    >
      {/* Icon */}
      <div
        className="flex items-center justify-center w-20 h-20 rounded-2xl"
        style={{
          background: "oklch(0.65 0.22 25 / 0.12)",
          border: "1px solid oklch(0.65 0.22 25 / 0.35)",
          boxShadow: "0 0 40px oklch(0.65 0.22 25 / 0.2)",
        }}
      >
        <ShieldOff className="w-10 h-10" style={{ color: "var(--danger)" }} />
      </div>

      {/* Code */}
      <div>
        <p
          className="text-xs font-bold tracking-widest uppercase mb-2"
          style={{ color: "oklch(0.65 0.22 25 / 0.7)" }}
        >
          Error Code
        </p>
        <h1
          className="text-6xl font-black tracking-tight"
          style={{
            color: "var(--danger)",
            textShadow: "0 0 30px oklch(0.65 0.22 25 / 0.4)",
          }}
        >
          404
        </h1>
        <h2
          className="text-xl font-bold tracking-widest uppercase mt-2"
          style={{ color: "oklch(0.85 0.01 240)" }}
        >
          ACCESS DENIED
        </h2>
      </div>

      {/* Message */}
      <p
        className="text-sm max-w-sm leading-relaxed"
        style={{ color: "oklch(0.55 0.02 240)" }}
      >
        The vault sector you&apos;re looking for doesn&apos;t exist or requires higher clearance.
        This incident has been logged by the Deus AI Engine.
      </p>

      {/* Return link */}
      <Link
        href="/"
        className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold tracking-wider uppercase transition-all hover:opacity-90"
        style={{
          background: "oklch(0.72 0.18 200 / 0.12)",
          color: "var(--quantum)",
          border: "1px solid oklch(0.72 0.18 200 / 0.3)",
          boxShadow: "0 0 20px oklch(0.72 0.18 200 / 0.1)",
        }}
      >
        Return to Security Operations Center
      </Link>

      {/* Footer note */}
      <p
        className="text-[10px] tracking-widest uppercase"
        style={{ color: "oklch(0.35 0.015 250)" }}
      >
        Deus Vault · Post-Quantum Security Platform
      </p>
    </div>
  )
}
