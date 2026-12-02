import { useCallback, useState, type ImgHTMLAttributes, type ReactNode } from 'react'
import { ImageOff } from 'lucide-react'

export function PhotoFallback({ label, compact = false }: { label: string; compact?: boolean }) {
  return <div role="img" aria-label={`${label} — photo indisponible`} className="flex size-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-secondary via-muted to-accent text-muted-foreground">
    <span className={`flex items-center justify-center rounded-full border border-primary/40 bg-background text-foreground shadow-sm ${compact ? 'size-8' : 'size-12'}`}><ImageOff className={compact ? 'size-4' : 'size-5'}/></span>
    {!compact && <><span className="text-[11px] font-semibold tracking-[0.25em] text-foreground">TOUT∞SUITE</span><span className="text-[11px]">Photo à venir</span></>}
  </div>
}

/** Image that switches to a fallback when missing or broken — including errors that happen before hydration. */
export function SafeImage({ src, alt, fallback, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src?: string; alt: string; fallback?: ReactNode }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth === 0 && img.getAttribute('src')) setFailedSrc(img.getAttribute('src'))
  }, [])
  if (!src || failedSrc === src) return <>{fallback ?? <PhotoFallback label={alt}/>}</>
  return <img ref={ref} src={src} alt={alt} {...rest} onError={() => setFailedSrc(src)}/>
}
