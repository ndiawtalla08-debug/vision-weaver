import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { changeD1Password } from '@/lib/favorites.functions'
import { Button } from './ui/button'

export function PasswordChangeForm({
  required = false,
  onChanged,
}: {
  required?: boolean
  onChanged?: () => void | Promise<void>
}) {
  const changePassword = useServerFn(changeD1Password)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  return (
    <div className={required ? '' : 'rounded-md border border-border p-4'}>
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary">
          {required ? <ShieldCheck className="size-5 text-primary" /> : <KeyRound className="size-5 text-primary" />}
        </span>
        <div>
          <h2 className="font-sans text-xl font-semibold">
            {required ? 'Choisissez votre nouveau mot de passe' : 'Modifier le mot de passe'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {required
              ? 'Cette étape est obligatoire après la première connexion avec le mot de passe temporaire.'
              : 'Utilisez au moins 8 caractères. Les autres sessions seront déconnectées.'}
          </p>
        </div>
      </div>

      <form
        onSubmit={async event => {
          event.preventDefault()
          const formElement = event.currentTarget
          const form = new FormData(formElement)
          const currentPassword = String(form.get('current_password') ?? '')
          const newPassword = String(form.get('new_password') ?? '')
          const confirmation = String(form.get('confirmation') ?? '')
          setError(null)
          setNotice('')

          if (newPassword !== confirmation) {
            setError('La confirmation ne correspond pas au nouveau mot de passe.')
            return
          }
          if (newPassword === currentPassword) {
            setError('Le nouveau mot de passe doit être différent de l’ancien.')
            return
          }

          setBusy(true)
          try {
            const result = await changePassword({
              data: { current_password: currentPassword, new_password: newPassword },
            })
            if (result.error) {
              setError(result.error)
              return
            }
            formElement.reset()
            setNotice('Mot de passe modifié. Votre session actuelle reste connectée.')
            await onChanged?.()
          } catch {
            setError('Modification non confirmée. Reconnectez-vous avant de réessayer.')
          } finally {
            setBusy(false)
          }
        }}
      >
        <label className="mb-4 block text-sm">
          {required ? 'Mot de passe temporaire' : 'Ancien mot de passe'}
          <input
            name="current_password"
            className="form-input mt-2"
            type="password"
            required
            minLength={8}
            maxLength={200}
            autoComplete="current-password"
          />
        </label>
        <label className="mb-4 block text-sm">
          Nouveau mot de passe
          <input
            name="new_password"
            className="form-input mt-2"
            type="password"
            required
            minLength={8}
            maxLength={200}
            autoComplete="new-password"
          />
        </label>
        <label className="mb-5 block text-sm">
          Confirmer le nouveau mot de passe
          <input
            name="confirmation"
            className="form-input mt-2"
            type="password"
            required
            minLength={8}
            maxLength={200}
            autoComplete="new-password"
          />
        </label>

        {error && <p role="alert" className="notice mb-4">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-md border border-success/40 bg-success/10 p-3 text-sm">{notice}</p>}

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Modification…' : 'Enregistrer le nouveau mot de passe'}
        </Button>
      </form>
    </div>
  )
}
