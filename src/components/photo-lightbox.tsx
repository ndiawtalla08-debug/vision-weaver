import { useEffect } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { SafeImage, PhotoFallback } from './safe-image'
import { useSwipe } from '@/lib/use-swipe'

/** Index of the neighbouring photo, wrapping around both ends. */
export function stepPhoto(index: number, count: number, delta: 1 | -1) {
  return count > 0 ? (index + delta + count) % count : 0
}

const control = 'flex size-11 shrink-0 items-center justify-center rounded-full bg-background/25 text-background ring-1 ring-background/30 backdrop-blur-sm transition hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-primary'

/** Full-screen photo viewer: every photo is shown whole (never cropped), with arrows, keyboard, swipe and thumbnails. */
export function PhotoLightbox({ photos, title, open, index, onIndexChange, onOpenChange }: {
  photos: string[]; title: string; open: boolean; index: number
  onIndexChange: (index: number) => void; onOpenChange: (open: boolean) => void
}) {
  const count = photos.length
  const current = Math.min(index, Math.max(count - 1, 0))
  const prev = () => onIndexChange(stepPhoto(current, count, -1))
  const next = () => onIndexChange(stepPhoto(current, count, 1))
  const swipe = useSwipe(prev, next)
  useEffect(() => {
    if (!open || count < 2) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') prev(); else if (e.key === 'ArrowRight') next() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-foreground"/>
      <DialogPrimitive.Content aria-describedby={undefined} className="photo-lightbox fixed inset-0 z-[71] flex bg-foreground flex-col text-background outline-none" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex items-center justify-between gap-3 px-3 py-2 sm:px-5">
          <DialogPrimitive.Title className="m-0 min-w-0 truncate font-sans text-sm font-semibold text-background sm:text-base">{title}</DialogPrimitive.Title>
          <div className="flex shrink-0 items-center gap-3">
            {count > 1 && <span role="status" className="text-sm tabular-nums">{current + 1} / {count}</span>}
            <DialogPrimitive.Close className={control} aria-label="Fermer la photo"><X className="size-5"/></DialogPrimitive.Close>
          </div>
        </div>
        <div {...swipe} className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16" onClick={e => { if (e.target === e.currentTarget) onOpenChange(false) }}>
          <SafeImage key={photos[current]} src={photos[current] ?? ''} alt={`${title} — photo ${current + 1}`} className="max-h-full max-w-full object-contain" fallback={<div className="aspect-square w-64 max-w-full overflow-hidden rounded-md"><PhotoFallback label={title}/></div>}/>
          {count > 1 && <>
            <button type="button" className={`${control} absolute left-2 top-1/2 -translate-y-1/2 sm:left-4`} aria-label="Photo précédente" onClick={prev}><ChevronLeft className="size-6"/></button>
            <button type="button" className={`${control} absolute right-2 top-1/2 -translate-y-1/2 sm:right-4`} aria-label="Photo suivante" onClick={next}><ChevronRight className="size-6"/></button>
          </>}
        </div>
        {count > 1 && <div className="flex justify-start gap-2 overflow-x-auto px-3 py-3 sm:justify-center">
          {photos.map((photo, i) => <button key={photo} type="button" aria-label={`Afficher la photo ${i + 1}`} aria-pressed={current === i} onClick={() => onIndexChange(i)} className={`size-14 shrink-0 overflow-hidden rounded-md border-2 transition ${current === i ? 'border-primary opacity-100' : 'border-transparent opacity-60 hover:opacity-100'}`}>
            <SafeImage src={photo} alt="" className="size-full object-cover" fallback={<PhotoFallback label={`Miniature ${i + 1}`} compact/>}/>
          </button>)}
        </div>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
}
