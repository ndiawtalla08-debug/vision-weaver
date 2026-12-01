import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const state = { result: null }
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => { const c = { inputValidator: () => c, handler: () => c }; return c },
  useServerFn: (fn) => fn,
}))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, to }) => <a href={to}>{children}</a> }))
vi.mock('@/lib/announcement-messages.functions', () => ({ readMessages: async () => state.result }))
import { SellerMessages } from '@/components/seller-messages'

const msg = (id) => ({ id, announcement_id: 'ann-1', title: 'Vente de voiture', name: 'Awa Diop', email: 'awa@example.org', message: 'Bonjour, est-elle disponible ?', created_at: '2026-11-29 20:15:00' })

describe('page « Messages reçus »', () => {
  beforeEach(() => localStorage.clear())
  it('shows sender, announcement and an unread count of 2, then 1 after opening a message', async () => {
    state.result = { status: 'ok', messages: [msg('m1'), msg('m2')], error: null }
    render(<SellerMessages />)
    await waitFor(() => expect(screen.getByLabelText('2 non lus')).toBeTruthy())
    expect(screen.getAllByText('Awa Diop').length).toBe(2)
    fireEvent.click(screen.getAllByRole('button', { expanded: false })[0])
    expect(screen.getByLabelText('1 non lus')).toBeTruthy()
    expect(screen.getByText('Répondre par email').getAttribute('href')).toContain('mailto:awa%40example.org')
  })
  it('does not ask a signed-in seller to sign in when the API fails', async () => {
    state.result = { status: 'error', messages: [], error: 'Le service des messages est momentanément indisponible.' }
    render(<SellerMessages />)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('indisponible'))
    expect(screen.queryByText('Se connecter')).toBeNull()
  })
  it('offers sign-in only when the session is missing', async () => {
    state.result = { status: 'unauthenticated', messages: [], error: 'Connectez-vous pour lire vos messages.' }
    render(<SellerMessages />)
    await waitFor(() => expect(screen.getByText('Se connecter')).toBeTruthy())
  })
  it('shows the empty state when there is no message', async () => {
    state.result = { status: 'ok', messages: [], error: null }
    render(<SellerMessages />)
    await waitFor(() => expect(screen.getByText('Aucun message reçu pour le moment.')).toBeTruthy())
  })
})
