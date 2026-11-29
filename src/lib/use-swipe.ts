import { useRef } from 'react'

/** Gestes de glissement horizontal (Android / iPhone) pour changer de photo. */
export function useSwipe(onPrev: () => void, onNext: () => void, threshold = 40) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => { const t = e.touches[0]; if (t) start.current = { x: t.clientX, y: t.clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current; const t = e.changedTouches[0]; start.current = null
      if (!s || !t) return
      const dx = t.clientX - s.x; const dy = t.clientY - s.y
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy)) return
      if (dx < 0) onNext(); else onPrev()
    },
    style: { touchAction: 'pan-y' } as React.CSSProperties,
  }
}
