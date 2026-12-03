import { SafeImage, PhotoFallback } from './safe-image'
import { useEffect, useState } from 'react'
import { recordAnnouncementView } from '@/lib/my-announcements.functions'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ChevronLeft, ChevronRight, Heart, MapPin, Maximize2, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AnnouncementPhoto } from './announcements'
import { useD1Catalog } from '@/lib/d1-catalog'
import { useMarket } from '@/lib/market-context'
import { announcementContact, announcementDate, similarAnnouncements } from '@/lib/announcement-details'
import { formatMoney } from '@/lib/catalog'
import { AnnouncementContactForm } from './announcement-contact-form'
import { useSwipe } from '@/lib/use-swipe'
import { PhotoLightbox, stepPhoto } from './photo-lightbox'

export function AnnouncementDetail({ id }: { id: string }) {
  const { announcements, categories } = useD1Catalog()
  const { favoriteState } = useMarket()
  const [index, setIndex] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const a = announcements.find(item => item.id === id)
  // Une vue par affichage de la page (compteur visible dans « Mes annonces »).
  useEffect(() => { if (a) void recordAnnouncementView({ data: { id } }).catch(() => undefined) }, [id, !!a])
  const photos = a ? [...new Set([a.image, ...a.images].filter(Boolean))] : []
  const swipe = useSwipe(() => setIndex(i => photos.length ? (i - 1 + photos.length) % photos.length : 0), () => setIndex(i => photos.length ? (i + 1) % photos.length : 0))
  if (!a) return null
  const contact = announcementContact(a)
  const favorite = favoriteState.items.some(f => f.announcement_id === a.id)
  const similar = similarAnnouncements(a, announcements)
  const details = [
    ['Catégorie', categories.find(c => c.id === a.category_id)?.name || 'Non renseignée'],
    ['Localisation', a.city || 'Non renseignée'],
    ['État', a.condition || 'Non renseigné'],
    ['Date de publication', announcementDate(a.created_at)],
    ['Référence', a.id],
    ...Object.entries(a.attributes ?? {}).map(([key, value]) => [key, typeof value === 'boolean' ? value ? 'Oui' : 'Non' : String(value)]),
  ]
  return <main className="container-site page-main">
    <Button variant="ghost" className="mb-5" asChild><Link to="/annonces"><ArrowLeft/>Toutes les annonces</Link></Button>
    <h1 className="break-words">{a.title}</h1>
    {a.city && <p className="mb-7 flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="size-4"/>{a.city}</p>}
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section aria-label="Galerie photo" className="min-w-0">
        <div {...swipe} className="relative">
          {photos.length ? <button type="button" aria-label="Agrandir la photo" onClick={() => setZoomed(true)} className="block w-full cursor-zoom-in rounded-md focus-visible:outline-2 focus-visible:outline-primary"><AnnouncementPhoto key={photos[index] || a.id} src={photos[index] || ''} title={`${a.title} — photo ${index + 1}`} className="announcement-gallery-photo rounded-md"/></button> : <AnnouncementPhoto src="" title={a.title} className="announcement-gallery-photo rounded-md"/>}
          {photos.length > 0 && <span aria-hidden className="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-foreground/75 px-2.5 py-1 text-xs font-semibold text-background"><Maximize2 className="size-3.5"/>Agrandir</span>}
          {photos.length > 1 && <>
            <button type="button" aria-label="Photo précédente" onClick={() => setIndex(i => stepPhoto(i, photos.length, -1))} className="absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/90 text-foreground shadow-md transition hover:bg-background focus-visible:outline-2 focus-visible:outline-primary left-3"><ChevronLeft className="size-5"/></button>
            <button type="button" aria-label="Photo suivante" onClick={() => setIndex(i => stepPhoto(i, photos.length, 1))} className="absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/90 text-foreground shadow-md transition hover:bg-background focus-visible:outline-2 focus-visible:outline-primary right-3"><ChevronRight className="size-5"/></button>
            <span role="status" className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-foreground/75 px-3 py-1 text-xs font-semibold tabular-nums text-background">{index + 1} / {photos.length}</span>
          </>}
        </div>
        {photos.length > 0 && <PhotoLightbox photos={photos} title={a.title} open={zoomed} index={index} onIndexChange={setIndex} onOpenChange={setZoomed}/>}
        {photos.length > 1 && <>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">{photos.map((photo, i) => <Button key={photo} variant="outline" className={`h-20 w-24 shrink-0 overflow-hidden p-0 ${index === i ? 'ring-2 ring-primary' : ''}`} aria-label={`Afficher la photo ${i + 1}`} aria-pressed={index === i} onClick={() => setIndex(i)}><SafeImage src={photo} alt={`Miniature ${i + 1}`} className="h-full w-full object-cover" fallback={<PhotoFallback label={`Miniature ${i + 1}`} compact/>}/></Button>)}</div>
        </>}
      </section>
      <section className="min-w-0 border-t border-border pt-5 lg:border-t-0 lg:pt-0">
        <p className="mb-6 text-3xl font-bold text-destructive">{a.price == null ? 'Prix sur demande' : formatMoney(a.price)}</p>
        <AnnouncementContactForm id={a.id} title={a.title}/>
        {contact && <Button variant="outline" className="mt-3 w-full" asChild><a href={contact.href}><Phone/>{contact.label}</a></Button>}
        <Button variant="outline" className="mb-7 mt-3 w-full" aria-pressed={favorite} disabled={favoriteState.busy || favoriteState.loading} onClick={() => void favoriteState.toggle(a.id, 'announcement')}><Heart className={favorite ? 'fill-destructive text-destructive' : ''}/>{favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}</Button>
        <h2 className="mb-4 text-2xl">Caractéristiques</h2><dl>{details.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4 border-b border-border py-3 text-sm"><dt className="break-words text-muted-foreground">{label}</dt><dd className="break-words text-right">{value}</dd></div>)}</dl>
      </section>
    </div>
    <section className="mt-9 border-t border-border pt-6"><h2 className="mb-4 text-2xl">Description</h2><p className="max-w-3xl whitespace-pre-wrap break-words leading-relaxed">{a.description || 'Aucune description renseignée.'}</p></section>
    <section className="mt-9 border-t border-border pt-6" aria-label="Annonces similaires"><h2 className="mb-5 text-2xl">Annonces similaires</h2>
      {similar.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{similar.map(item => <article key={item.id} className="product-card flex min-w-0 flex-col">
        <Link to="/annonce/$id" params={{id: item.id}} aria-label={`Voir ${item.title}`}><AnnouncementPhoto src={item.image || item.images[0] || ''} title={item.title}/></Link>
        <div className="flex flex-1 flex-col gap-3 p-4"><h3 className="break-words text-xl">{item.title}</h3>{item.city && <p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-4"/>{item.city}</p>}<p className="price">{item.price == null ? 'Prix sur demande' : formatMoney(item.price)}</p><Button variant="outline" className="mt-auto" asChild><Link to="/annonce/$id" params={{id:item.id}}>Voir l’annonce</Link></Button></div>
      </article>)}</div> : <p className="text-sm text-muted-foreground">Aucune autre annonce disponible pour le moment.</p>}
    </section>
  </main>
}