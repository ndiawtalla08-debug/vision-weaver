import { useEffect, useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { Link } from '@tanstack/react-router'
import { Mail, RefreshCw } from 'lucide-react'
import { Button } from './ui/button'
import type { z } from 'zod'
import { readMessages, type InboxStatus } from '@/lib/announcement-messages.functions'
import type { receivedMessage } from '@/lib/announcement-messages-schema'

type Msg = z.infer<typeof receivedMessage>
type Result = {status:InboxStatus;messages:Msg[];error:string|null}
const READ_KEY = 'toutsuite-read-messages'

function formatDate(v: string) {
  const d = new Date(v.includes('T') ? v : v.replace(' ', 'T') + 'Z')
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString('fr-FR', {dateStyle:'medium', timeStyle:'short'})
}

export function SellerMessages() {
  const read = useServerFn(readMessages)
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(true)
  const [open, setOpen] = useState<string | null>(null)
  const [seen, setSeen] = useState<string[]>([])
  useEffect(() => { try { setSeen(JSON.parse(localStorage.getItem(READ_KEY) || '[]')) } catch { /* ignore */ } }, [])
  const load = async () => {
    setBusy(true)
    try { setResult(await read()) } catch { setResult({status:'error', messages:[], error:'Connexion au serveur impossible. Vérifiez votre réseau puis actualisez.'}) } finally { setBusy(false) }
  }
  useEffect(() => { void load() }, [])
  const toggle = (m: Msg) => {
    setOpen(open === m.id ? null : m.id)
    if (!seen.includes(m.id)) { const next = [...seen, m.id].slice(-500); setSeen(next); try { localStorage.setItem(READ_KEY, JSON.stringify(next)) } catch { /* ignore */ } }
  }
  const messages = result?.messages ?? []
  const unread = messages.filter(m => !seen.includes(m.id)).length
  return <main className="container-site page-main overflow-x-hidden pb-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl sm:text-4xl">Messages reçus {result?.status === 'ok' && unread > 0 && <span className="ml-2 inline-flex rounded-full bg-primary px-2.5 py-0.5 align-middle text-sm text-primary-foreground" aria-label={`${unread} non lus`}>{unread}</span>}</h1>
      <Button variant="outline" disabled={busy} onClick={() => void load()}><RefreshCw className={busy ? 'animate-spin' : ''} aria-hidden /> Actualiser</Button>
    </div>
    {busy && !result && <div role="status" className="mt-6 space-y-3">{[0,1,2].map(i => <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />)}<span className="sr-only">Chargement…</span></div>}
    {result?.status === 'unauthenticated' && <div role="alert" className="notice my-5"><p>{result.error}</p><Button asChild className="mt-3"><Link to="/mon-compte">Se connecter</Link></Button></div>}
    {result?.status === 'error' && <p role="alert" className="notice my-5">{result.error}</p>}
    {result?.status === 'ok' && !messages.length && <div className="my-10 text-center text-muted-foreground"><Mail className="mx-auto mb-3 size-10" aria-hidden /><p>Aucun message reçu pour le moment.</p></div>}
    <ul className="mt-6 space-y-3">{messages.map(m => {
      const isOpen = open === m.id, isUnread = !seen.includes(m.id)
      return <li key={m.id} className={`min-w-0 rounded-lg border bg-card ${isUnread ? 'border-primary' : 'border-border'}`}>
        <button type="button" onClick={() => toggle(m)} aria-expanded={isOpen} className="flex w-full min-w-0 items-start gap-3 p-4 text-left">
          <span className={`mt-2 size-2.5 shrink-0 rounded-full ${isUnread ? 'bg-primary' : 'bg-transparent'}`} aria-label={isUnread ? 'Non lu' : undefined} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap justify-between gap-x-3"><strong className={`truncate ${isUnread ? '' : 'font-medium'}`}>{m.name}</strong><span className="text-xs text-muted-foreground">{formatDate(m.created_at)}</span></span>
            <span className="block truncate text-sm text-muted-foreground">{m.title}</span>
            {!isOpen && <span className="mt-1 block truncate text-sm">{m.message}</span>}
          </span>
        </button>
        {isOpen && <div className="border-t border-border px-4 pb-4 pt-3">
          <p className="break-words text-sm">De : {m.name} · <a className="underline" href={`mailto:${m.email}`}>{m.email}</a></p>
          <p className="mt-1 text-sm">Annonce : <Link className="underline" to="/annonce/$id" params={{id:m.announcement_id}}>{m.title}</Link></p>
          <p className="mt-3 whitespace-pre-wrap break-words">{m.message}</p>
          <Button asChild className="mt-4 w-full sm:w-auto"><a href={replyLink(m)}>Répondre par email</a></Button>
        </div>}
      </li>})}</ul>
  </main>
}
/** Opens the seller's own mail app with the buyer's address and a quoted message. */
export function replyLink(m:{email:string;title:string;message:string}) {
  const body=`Bonjour,\n\n\n\n— Votre message au sujet de « ${m.title} » :\n${m.message.split('\n').map(l => '> '+l).join('\n')}`
  return `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re : '+m.title)}&body=${encodeURIComponent(body)}`
}
