"use client"

interface SkeletonCardProps {
  lines?: number
  height?: string
  className?: string
}

export function SkeletonCard({ lines = 3, height = "120px", className = "" }: SkeletonCardProps) {
  return (
    <div
      className={`rounded-xl p-4 flex flex-col gap-3 ${className}`}
      style={{
        background: "oklch(0.11 0.015 250)",
        border: "1px solid oklch(0.18 0.015 250)",
        minHeight: height,
      }}
    >
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="skeleton-shimmer rounded"
          style={{
            height: i === 0 ? 16 : 12,
            width: i === 0 ? "60%" : i % 2 === 0 ? "80%" : "45%",
          }}
        />
      ))}
    </div>
  )
}

export function SkeletonLine({ width = "100%", height = 12 }: { width?: string | number; height?: number }) {
  return (
    <div
      className="skeleton-shimmer rounded"
      style={{ width, height }}
    />
  )
}
