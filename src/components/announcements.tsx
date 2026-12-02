import { useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useD1Catalog } from '@/lib/d1-catalog'
import { AnnouncementCard } from './announcement-card'
import { formatMoney } from '@/lib/catalog'
import { SafeImage, PhotoFallback } from './safe-image'

export function AnnouncementPhoto({ src, title, className = '' }: { src: string; title: string; className?: string }) {
  return <div className={`aspect-[4/3] overflow-hidden bg-secondary ${className}`}>
    <SafeImage src={src} alt={title} loading="lazy" className="h-full w-full object-contain" fallback={<PhotoFallback label={title}/>}/>
  </div>
}

export function AnnouncementsPage() {
  const { announcements, categories, error, refreshing, retry } = useD1Catalog()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [photoIndex, setPhotoIndex] = useState(0)
  const selected = announcements.find(a => a.id === selectedId)
  const filtered = announcements.filter(a => (!category || a.category_id === category) && `${a.title} ${a.description ?? ''} ${a.city ?? ''}`.toLocaleLowerCase('fr').includes(q.trim().toLocaleLowerCase('fr')))
  const photos = selected ? [...new Set([selected.image, ...selected.images].filter(Boolean))] : []
  return <main className="container-site page-main">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1>Annonces</h1><Button variant="outline" size="sm" disabled={refreshing} onClick={() => void retry()}><RefreshCw className={refreshing ? 'animate-spin' : ''}/>Actualiser</Button></div>
    <div className="my-7 grid gap-3 md:grid-cols-[minmax(0,1fr)_280px]">
      <label className="relative"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"/><input className="form-input pl-10!" aria-label="Rechercher une annonce" placeholder="Rechercher une annonce…" value={q} onChange={e => setQ(e.target.value)}/></label>
      <select className="form-input" aria-label="Catégorie des annonces" value={category} onChange={e => setCategory(e.target.value)}><option value="">Toutes les catégories</option>{categories.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select>
    </div>
    {error ? <div role="alert" className="notice mb-6">{error}</div> : <p role="status" className="mb-5 text-sm text-muted-foreground">{filtered.length} annonce{filtered.length !== 1 ? 's' : ''}</p>}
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