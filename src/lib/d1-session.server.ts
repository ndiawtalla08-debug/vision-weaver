import { getCookie, setCookie, deleteCookie, getRequestUrl, setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { d1BaseUrl } from './d1-schema'
import { profileSchema, sessionUserSchema } from './d1-auth-schema'
import { api, ApiError } from './api-client'

const cookieName = 'toutsuite-d1-session'
export const userSchema = sessionUserSchema
export class D1AccessError extends Error { constructor(public status: number, message: string) { super(message) } }
type D1Path =
  | '/me/announcement-messages'
  | '/me/announcements'
  | '/auth/change-password'
  | '/admin/overview'
  | `/admin/activity?days=${7 | 30 | 90}`
  | '/admin/users'
  | '/admin/stores'
  | '/admin/announcements'
  | `/admin/stats?period=${7 | 30 | 90 | 365}`
  | `/admin/reports?status=${'open' | 'resolved' | 'dismissed' | 'all'}`
  | `/admin/reports/${string}`
  | '/admin/audit'
  | '/admin/bulk-delete'
  | '/reports'
  | `/admin/users/${string}`
  | `/admin/stores/${string}`
  | `/admin/announcements/${string}`
  | '/announcements'
  | `/announcements/${string}`
  | `/announcements/${string}/messages`
  | '/me'
  | '/favorites'
  | '/auth/register'
  | '/auth/login'
  | '/auth/logout'
  | '/auth/google/exchange'
  | '/my/products'
  | '/me/stores'
  | '/products'
  | `/me/products?store=${string}`
  | `/products/${string}`
export async function d1Request(path: D1Path, token?: string, method = 'GET', body?: unknown) {
  setResponseHeader('cache-control', 'private, no-store')
  try { return await api<unknown>(path, {
    method, signal: AbortSignal.timeout(15000),
    token,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, d1BaseUrl) } catch (e) {
    if (!(e instanceof ApiError)) throw e
    const response = e
    const adminPath = path.startsWith('/admin/')
    const missingManagementRoute = response.status === 404 && (adminPath || path === '/my/products' || path.startsWith('/me/stores') || path.startsWith('/me/products') || path === '/me/announcements' || (method !== 'GET' && path.startsWith('/announcements')) || method === 'PATCH' && path.startsWith('/products/'))
    // Do not log auth response bodies: a provider could echo credentials.
    const message = missingManagementRoute
      ? adminPath ? 'L’administration nécessite les migrations 0007 et 0008 et la mise à jour de votre API Cloudflare.' : path.includes('announcements') ? 'La gestion des annonces nécessite la mise à jour de votre API Cloudflare.' : 'La gestion des produits nécessite la mise à jour de votre API Cloudflare.'
      : response.status === 404 ? 'Élément introuvable.'
      : response.status === 409 ? adminPath ? 'Cette modification est refusée pour protéger le dernier accès administrateur.' : 'Cette valeur existe déjà.'
      : response.status === 400 ? 'Les informations envoyées sont invalides.'
      : response.status === 401 ? path === '/auth/change-password' ? 'Ancien mot de passe incorrect ou session expirée.' : 'Connexion requise ou session expirée.'
      : response.status === 403 ? adminPath ? 'Accès réservé aux administrateurs.' : 'Vous n’avez pas accès à cette boutique.'
      : 'Le service D1 est momentanément indisponible.'
    throw new D1AccessError(response.status, message)
  }
}
export async function requireD1Session() {
  const token = getCookie(cookieName)
  if (!token) throw new D1AccessError(401, 'Connectez-vous pour accéder à votre compte.')
  const { user, profile } = z.object({ user: userSchema, profile: profileSchema }).parse(await d1Request('/me', token))
  return { token, user, profile }
}
export function storeD1Token(token: string, expiresAt: string) {
  setCookie(cookieName, token, { httpOnly: true, secure: getRequestUrl().protocol === 'https:', sameSite: 'lax', path: '/', maxAge: Math.max(0, Math.min(30 * 86400, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))) })
}
export function clearD1Token() { deleteCookie(cookieName, { path: '/' }) }