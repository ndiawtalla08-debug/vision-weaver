import { useCallback, useState, type ImgHTMLAttributes, type ReactNode } from 'react'
import { Megaphone } from 'lucide-react'

export function PhotoFallback({ label, compact = false }: { label: string; compact?: boolean }) {
  return <div role="img" aria-label={`${label} — photo indisponible`} className="flex size-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
    <span className={`flex items-center justify-center rounded-full bg-primary text-primary-foreground ${compact ? 'size-8' : 'size-14'}`}><Megaphone className={compact ? 'size-4' : 'size-7'}/></span>
    {!compact && <><span className="text-xs font-semibold tracking-widest">TOUT∞SUITE</span><span className="text-xs">Photo indisponible</span></>}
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
