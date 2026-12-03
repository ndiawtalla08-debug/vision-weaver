import type { CSSProperties } from 'react'
import { Bell, CakeSlice, Gift, PartyPopper, Shirt, Snowflake, Sparkles, Star, ToyBrick, TreePine } from 'lucide-react'

const items = [
  { icon: TreePine, label: 'Sapins de Noël' },
  { icon: Gift, label: 'Idées cadeaux' },
  { icon: Sparkles, label: 'Décorations' },
  { icon: Shirt, label: 'Tenues de fête' },
  { icon: ToyBrick, label: 'Jouets' },
  { icon: CakeSlice, label: 'Repas de fête' },
  { icon: Bell, label: 'Guirlandes' },
  { icon: PartyPopper, label: 'Réveillon' },
]

// Fixed values so the server and the browser draw the same snow.
const flakes = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37 + 11) % 100, size: 8 + (i * 5) % 9, duration: 7 + (i * 3) % 7, delay: -((i * 13) % 12),
}))
const lights = [[50, 30], [38, 52], [62, 56], [30, 78], [50, 82], [70, 80], [22, 104], [44, 108], [62, 104], [80, 106]] as const
const lightColors = ['var(--primary)', 'var(--destructive)', 'var(--inverse)']

function Tree({ side }: { side: 'left' | 'right' }) {
  return <svg className={`festive-tree festive-tree-${side}`} viewBox="0 0 100 140" aria-hidden>
    <rect x="44" y="116" width="12" height="20" rx="2" fill="var(--ink-secondary)"/>
    <path d="M50 14 74 50H26Z M50 36 82 82H18Z M50 62 92 118H8Z" fill="var(--success)"/>
    <path d="m50 2 3.2 7 7.6.8-5.7 5 1.7 7.5L50 18.4l-6.8 3.9 1.7-7.5-5.7-5 7.6-.8Z" fill="var(--primary)" className="festive-star"/>
    {lights.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="3" fill={lightColors[i % 3]} className="festive-light" style={{ animationDelay: `${(i % 5) * 0.35}s` }}/>)}
  </svg>
}

/** Decorative December layer for the home banner: snow, lit trees and a scrolling row of festive articles. */
export function FestiveHero() {
  return <div className="festive-layer" aria-hidden>
    <div className="festive-snow">{flakes.map((f, i) => <Snowflake key={i} style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s` } as CSSProperties}/>)}</div>
    <Tree side="left"/><Tree side="right"/>
    <div className="festive-marquee"><div className="festive-track">
      {[0, 1].map(copy => <div className="festive-group" key={copy}>{items.map(({ icon: Icon, label }) => <span className="festive-chip" key={label}><Icon/>{label}<Star className="festive-sep"/></span>)}</div>)}
    </div></div>
  </div>
}
