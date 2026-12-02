import { useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useD1Catalog } from '@/lib/d1-catalog'
import { AnnouncementCard } from './announcement-card'
import { formatMoney } from '@/lib/catalog'
import { SafeImage, PhotoFallback } from './safe-image'

export type AnnouncementSort = 'recent' | 'price-asc' | 'price-desc'

/** Newest first by default; price sorts keep "prix sur demande" announcements at the end. */
export function sortAnnouncements<T extends { created_at?: string | null | undefined; price?: number | null | undefined }>(items: T[], sort: AnnouncementSort) {
  return [...items].sort((a, b) => {
    if (sort === 'recent') return String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
    if (a.price == null || b.price == null) return a.price == null ? (b.price == null ? 0 : 1) : -1
    return sort === 'price-asc' ? a.price - b.price : b.price - a.price
  })
}

export function AnnouncementPhoto({ src, title, className = '' }: { src: string; title: string; className?: string }) {
  return <div className={`aspect-[4/3] overflow-hidden bg-secondary ${className}`}>
    <SafeImage src={src} alt={title} loading="lazy" className="h-full w-full object-contain" fallback={<PhotoFallback label={title}/>}/>
  </div>
}

export function AnnouncementsPage() {
  const { announcements, categories, error, refreshing, retry } = useD1Catalog()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState<AnnouncementSort>('recent')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [photoIndex, setPhotoIndex] = useState(0)
  const selected = announcements.find(a => a.id === selectedId)
  const needle = q.trim().toLocaleLowerCase('fr')
  const matching = announcements.filter(a => `${a.title} ${a.description ?? ''} ${a.city ?? ''}`.toLocaleLowerCase('fr').includes(needle))
  const filtered = sortAnnouncements(matching.filter(a => !category || a.category_id === category), sort)
  const usedCategories = categories.map(c => ({ ...c, count: matching.filter(a => a.category_id === c.id).length })).filter(c => c.count > 0 || c.id === category)
  const photos = selected ? [...new Set([selected.image, ...selected.images].filter(Boolean))] : []
  return <main className="container-site page-main">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-5">
      <div className="min-w-0"><div className="eyebrow">PETITES ANNONCES AU SÉNÉGAL</div><h1 className="m-0!">Annonces</h1><p className="mt-2 text-sm text-muted-foreground">Immobilier, véhicules, services et bonnes affaires publiés par nos vendeurs.</p></div>
      <Button variant="outline" size="sm" disabled={refreshing} onClick={() => void retry()}><RefreshCw className={refreshing ? 'animate-spin' : ''}/>Actualiser</Button>
    </div>
    <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
      <label className="relative"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"/><input className="form-input pl-10!" aria-label="Rechercher une annonce" placeholder="Rechercher une annonce, une ville…" value={q} onChange={e => setQ(e.target.value)}/></label>
      <select className="form-input" aria-label="Trier les annonces" value={sort} onChange={e => setSort(e.target.value as AnnouncementSort)}><option value="recent">Plus récentes</option><option value="price-asc">Prix croissant</option><option value="price-desc">Prix décroissant</option></select>
    </div>
    <div role="group" aria-label="Catégorie des annonces" className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-2">
      <Button size="sm" variant={category ? 'outline' : 'default'} aria-pressed={!category} className="shrink-0 rounded-full" onClick={() => setCategory('')}>Toutes<span className="opacity-70">{matching.length}</span></Button>
      {usedCategories.map(c => <Button key={c.id} size="sm" variant={category === c.id ? 'default' : 'outline'} aria-pressed={category === c.id} className="shrink-0 rounded-full" onClick={() => setCategory(c.id)}>{c.name}<span className="opacity-70">{c.count}</span></Button>)}
    </div>
    {error ? <div role="alert" className="notice my-5">{error}</div> : <p role="status" className="my-4 text-sm text-muted-foreground"><strong className="text-foreground">{filtered.length}</strong> annonce{filtered.length !== 1 ? 's' : ''}</p>}
    <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-5 lg:grid-cols-4">{filtered.map(a => <AnnouncementCard key={a.id} heading="h2" announcement={a} categoryName={categories.find(c => c.id === a.category_id)?.name} onPreview={() => { setSelectedId(a.id); setPhotoIndex(0) }}/>)}</div>
    {!error && !filtered.length && <div className="empty-state"><Search className="mx-auto mb-4 size-8"/><p>{announcements.length ? 'Aucune annonce ne correspond à votre recherche.' : 'Aucune annonce publiée pour le moment.'}</p>{(q || category) && <Button variant="outline" className="mt-4" onClick={() => {setQ(''); setCategory('')}}>Réinitialiser les filtres</Button>}</div>}
    <Dialog open={Boolean(selected)} onOpenChange={open => {if (!open) setSelectedId(null)}}>
      {selected && <DialogContent className="max-w-2xl"><DialogTitle className="pr-7 text-3xl break-words">{selected.title}</DialogTitle><DialogDescription>{selected.city || 'Annonce TOUT∞SUITE'}</DialogDescription>
        <AnnouncementPhoto key={photos[photoIndex] || selected.id} src={photos[photoIndex] || ''} title={selected.title}/>
        {photos.length > 1 && <div className="flex flex-wrap gap-2">{photos.map((photo, i) => <Button key={photo} variant={photoIndex === i ? 'default' : 'outline'} size="sm" aria-label={`Photo ${i + 1}`} aria-pressed={photoIndex === i} onClick={() => setPhotoIndex(i)}>{i + 1}</Button>)}</div>}
        <p className="price">{selected.price == null ? 'Prix sur demande' : formatMoney(selected.price)}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{selected.description}</p>
      </DialogContent>}
    </Dialog>
  </main>
}