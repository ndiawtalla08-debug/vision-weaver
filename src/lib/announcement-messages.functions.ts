import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { messageInput, receivedMessage } from './announcement-messages-schema'
import { D1AccessError, d1Request, requireD1Session } from './d1-session.server'

export const sendMessage = createServerFn({method:'POST'}).inputValidator(messageInput).handler(async ({data}) => {
  try {
    const {announcement_id, ...payload} = data
    const result = z.object({id:z.string().min(1)}).parse(await d1Request(`/announcements/${announcement_id}/messages`,undefined,'POST',payload))
    return {id:result.id,error:null}
  } catch { return {id:null,error:'Le message n’a pas été envoyé. Le service de contact nécessite la mise à jour de l’API Cloudflare, ou est momentanément indisponible.'} }
})

export type InboxStatus = 'ok' | 'unauthenticated' | 'error'
/** Reports the real cause so a signed-in seller is never told to sign in after an API failure. */
export const readMessages = createServerFn({method:'GET'}).handler(async () => {
  let session
  try { session = await requireD1Session() } catch (e) {
    if (e instanceof D1AccessError && e.status === 401) return {status:'unauthenticated' as InboxStatus,messages:[],error:'Votre session a expiré ou vous n’êtes pas connecté. Connectez-vous pour lire vos messages.'}
    return {status:'error' as InboxStatus,messages:[],error:'Impossible de vérifier votre session pour le moment. Réessayez dans un instant.'}
  }
  try {
    const result = z.object({messages:z.array(receivedMessage)}).parse(await d1Request('/me/announcement-messages',session.token))
    return {status:'ok' as InboxStatus,messages:result.messages,error:null}
  } catch (e) {
    if (e instanceof D1AccessError && e.status === 401) return {status:'unauthenticated' as InboxStatus,messages:[],error:'Votre session a expiré. Reconnectez-vous pour lire vos messages.'}
    if (e instanceof D1AccessError && e.status === 404) return {status:'error' as InboxStatus,messages:[],error:'La boîte de réception n’est pas disponible sur l’API Cloudflare (route /me/announcement-messages absente).'}
    console.error('readMessages failed', e instanceof D1AccessError ? e.status : e)
    return {status:'error' as InboxStatus,messages:[],error:'Le service des messages est momentanément indisponible. Réessayez avec « Actualiser ».'}
  }
})
