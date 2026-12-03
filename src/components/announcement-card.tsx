import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Camera, Clock, Eye, Heart, MapPin, Maximize2 } from 'lucide-react'
import { PhotoLightbox } from './photo-lightbox'
import { Button } from './ui/button'
import { SafeImage, PhotoFallback } from './safe-image'
import { useMarket } from '@/lib/market-context'
import { formatMoney } from '@/lib/catalog'
import type { D1Catalog } from '@/lib/d1-schema'

type Announcement = D1Catalog['announcements'][number]
const DAY = 86_400_000

/** D1 stores UTC timestamps as "YYYY-MM-DD HH:MM:SS"; returns null when the value cannot be read. */
export function parseAnnouncementDate(value: string | null | undefined) {
  if (!value) return null
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Classifieds-style age label: today, yesterday, a few days, then a short date. */
export function announcementAge(date: Date, now: Date) {
  const days = Math.floor((now.getTime() - date.getTime()) / DAY)
  if (days <= 0) return 'Aujourd’hui'
  if (days === 1) return 'Hier'
  if (days < 7) return `Il y a ${days} jours`
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** Shared announcement card: whole card opens the announcement, favourite and preview stay separate buttons. */
export function AnnouncementCard({ announcement: a, categoryName, position, heading: Heading = 'h3', onOpen, onPreview }: {
  announcement: Announcement; categoryName?: string | undefined; position?: number; heading?: 'h2' | 'h3'
  onOpen?: () => void; onPreview?: () => void
}) {
  const { favoriteState } = useMarket()
  const favorite = favoriteState.items.some(f => f.announcement_id === a.id)
  // The clock is only read after hydration so server and browser render the same markup.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => setNow(new Date()), [])
  const created = parseAnnouncementDate(a.created_at)
  const isNew = Boolean(created && now && now.getTime() - created.getTime() < 2 * DAY)
  const photos = [...new Set([a.image, ...(a.images ?? [])].filter(Boolean))] as string[]
  const cover = photos[0] ?? ''
  const [zoom, setZoom] = useState<number | null>(null)
  return <article data-announcement-id={a.id} data-position={position} className="product-card group flex min-w-0 flex-col rounded-xl! transition duration-200 hover:-translate-y-0.5 hover:shadow-xl focus-within:shadow-xl">
    <div className="relative aspect-square overflow-hidden bg-muted sm:aspect-[4/3]">
      {cover && <div aria-hidden className="absolute inset-0 animate-pulse bg-secondary"/>}
      <SafeImage key={cover} src={cover} alt={a.title} loading="lazy" decoding="async" className="relative size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" fallback={<PhotoFallback label={a.title}/>}/>
      {cover && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-foreground/45 to-transparent"/>}
      <div className="pointer-events-none absolute left-2 top-2 flex max-w-[70%] flex-wrap gap-1.5">
        {isNew && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground shadow-sm">Nouveau</span>}
        {categoryName && <span className="hidden truncate rounded-full sm:inline bg-background/90 px-2 py-0.5 text-[11px] font-semibold text-foreground shadow-sm">{categoryName}</span>}
      </div>
      {cover && <button type="button" aria-label={`Agrandir ${photos.length > 1 ? `les ${photos.length} photos` : 'la photo'} : ${a.title}`} onClick={() => setZoom(0)} className="absolute bottom-2 right-2 z-10 flex h-8 items-center gap-1.5 rounded-full bg-foreground/75 px-2.5 text-[11px] font-semibold text-background transition hover:bg-foreground focus-visible:outline-2 focus-visible:outline-primary"><Maximize2 className="size-3.5"/>{photos.length > 1 && <><Camera className="size-3"/>{photos.length}</>}</button>}
      {onPreview && <Button variant="ghost" size="icon" aria-label={`Aperçu rapide : ${a.title}`} onClick={onPreview} className="absolute bottom-2 left-2 z-10 size-8 rounded-full bg-background/90 shadow-sm hover:bg-background"><Eye className="size-4"/></Button>}
    </div>
    <Button variant="ghost" size="icon" className="product-favorite z-10 shadow-sm" aria-label={`Favori : ${a.title}`} aria-pressed={favorite} disabled={favoriteState.busy || favoriteState.loading} onClick={() => void favoriteState.toggle(a.id, 'announcement')}><Heart className={favorite ? 'fill-destructive text-destructive' : ''}/></Button>
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3 sm:p-4">
      {categoryName && <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:hidden">{categoryName}</p>}
      <p className="price text-base! leading-tight sm:text-lg!">{a.price == null ? 'Prix sur demande' : formatMoney(a.price)}</p>
      <Heading className="m-0 line-clamp-2 break-words font-sans text-sm font-medium leading-snug sm:text-[15px]">
        <Link to="/annonce/$id" params={{ id: a.id }} onClick={onOpen} className="text-foreground after:absolute after:inset-0 after:content-[''] group-hover:underline">{a.title}</Link>
      </Heading>
      {(a.negotiable || a.condition) && <div className="flex flex-wrap gap-1.5">
        {a.negotiable && <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-foreground">Négociable</span>}
        {a.condition && <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{a.condition}</span>}
      </div>}
      <div className="mt-auto flex min-w-0 items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1"><MapPin className="size-3.5 shrink-0"/><span className="truncate">{a.city || 'Sénégal'}</span></span>
        {created && <span className="flex shrink-0 items-center gap-1"><Clock className="size-3.5"/>{now ? announcementAge(created, now) : created.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>}
      </div>
    </div>
    {zoom !== null && <PhotoLightbox photos={photos} title={a.title} open index={zoom} onIndexChange={setZoom} onOpenChange={open => { if (!open) setZoom(null) }}/>}
  </article>
}
