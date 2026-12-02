import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Button } from './ui/button'
import { AnnouncementCard } from './announcement-card'
import { useD1Catalog } from '@/lib/d1-catalog'

/** Latest published D1 announcements shown on the home page. */
export function HomeAnnouncements({ limit = 8 }: { limit?: number }) {
  const { announcements, categories } = useD1Catalog()
  const latest = [...announcements].sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))).slice(0, limit)
  const seen = useRef(new Set<string>())
  const grid = useRef<HTMLDivElement>(null)
  // One view event per card per page load, when at least half of the card is visible.
  useEffect(() => {
    const el = grid.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      const id = (e.target as HTMLElement).dataset['announcementId']
      if (!e.isIntersecting || !id || seen.current.has(id)) return
      seen.current.add(id)
      window.__lovableEvents?.track?.('project.home_announcement_viewed', { announcement_id: id, position: Number((e.target as HTMLElement).dataset['position']) })
    }), { threshold: 0.5 })
    el.querySelectorAll('[data-announcement-id]').forEach(c => io.observe(c))
    return () => io.disconnect()
  }, [latest.map(a => a.id).join()])
  return <section className="container-site shops-section" aria-labelledby="home-annonces">
    <div className="section-heading"><div><div className="eyebrow">PUBLIÉES PAR NOS VENDEURS</div><h2 id="home-annonces">Dernières annonces</h2></div><Button variant="link" size="sm" asChild><Link to="/annonces">Toutes les annonces <ArrowRight/></Link></Button></div>
    {!latest.length && <p className="text-muted-foreground">Aucune annonce publiée pour le moment.</p>}
    <div ref={grid} className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-5 lg:grid-cols-4">{latest.map((a, i) => <AnnouncementCard key={a.id} announcement={a} position={i + 1} categoryName={categories.find(c => c.id === a.category_id)?.name} onOpen={() => window.__lovableEvents?.track?.('project.home_announcement_clicked', { announcement_id: a.id, position: i + 1 })}/>)}</div>
  </section>
}
