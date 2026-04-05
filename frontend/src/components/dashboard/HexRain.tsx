"use client"

import { useRef, useEffect } from "react"

interface HexRainProps {
  active: boolean
  color: string
  speed?: number
  className?: string
  style?: React.CSSProperties
}

export function HexRain({ active, color, speed = 1.2, className, style }: HexRainProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)

  // Keep activeRef in sync without restarting the animation loop
  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const CHARS = "0123456789ABCDEF"
    const FONT_SIZE = 13
    const COL_WIDTH = 14

    let animId: number
    let cols: number
    let y: Float32Array

    function init() {
      if (!canvas) return
      cols = Math.floor(canvas.width / COL_WIDTH)
      y = new Float32Array(cols)
      for (let i = 0; i < cols; i++) {
        y[i] = Math.random() * -canvas.height
      }
    }

    function resize() {
      if (!canvas) return
      canvas.width = canvas.offsetWidth
      canvas.height = canvas.offsetHeight
      init()
    }

    resize()

    const ro = new ResizeObserver(() => resize())
    ro.observe(canvas)

    function draw() {
      if (!canvas || !ctx) return

      // Low-opacity bg fill creates trail
      ctx.fillStyle = "rgba(5, 8, 20, 0.15)"
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      ctx.font = `bold ${FONT_SIZE}px monospace`

      for (let i = 0; i < cols; i++) {
        const x = i * COL_WIDTH

        // Only advance if active
        if (activeRef.current) {
          // Bright head character
          ctx.globalAlpha = 1
          ctx.fillStyle = color
          const headChar = CHARS[Math.floor(Math.random() * CHARS.length)]
          ctx.fillText(headChar, x, y[i])

          // Tail — 4 chars above, decreasing opacity
          for (let t = 1; t <= 4; t++) {
            const tailY = y[i] - t * FONT_SIZE
            if (tailY < 0) continue
            ctx.globalAlpha = Math.max(0, 0.7 - t * 0.15)
            const tailChar = CHARS[Math.floor(Math.random() * CHARS.length)]
            ctx.fillText(tailChar, x, tailY)
          }

          y[i] += FONT_SIZE * speed

          if (y[i] > canvas.height) {
            y[i] = 0
          }
        }
        // When inactive: no new draws — existing chars fade via the bg fill overlay
      }

      ctx.globalAlpha = 1
      animId = requestAnimationFrame(draw)
    }

    animId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(animId)
      ro.disconnect()
    }
    // Only re-run if speed/color change (active is handled via ref)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color, speed])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: "block", ...style }}
    />
  )
}
