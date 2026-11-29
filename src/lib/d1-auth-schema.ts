import { z } from 'zod'

export const credentialsSchema = z.object({ email: z.string().trim().email().max(200).transform(v => v.toLowerCase()), password: z.string().min(8).max(200) }).strict()
export const signupSchema = credentialsSchema.extend({ full_name: z.string().trim().min(1).max(120), phone: z.string().trim().max(30).optional(), city: z.string().trim().max(80).optional() })
export const profileSchema = z.object({ full_name: z.string().nullable().optional(), phone: z.string().nullable().optional(), city: z.string().nullable().optional(), avatar_url: z.string().nullable().optional() }).nullable()
const mustChangePasswordSchema = z.preprocess(value => value === true || value === 1, z.boolean()).default(false)
export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.enum(['user', 'seller', 'admin']),
  must_change_password: mustChangePasswordSchema,
})
export const sessionSchema = z.object({ token: z.string().min(20), expires_at: z.string().datetime(), user: sessionUserSchema })
export const passwordChangeSchema = z.object({
  current_password: z.string().min(8).max(200),
  new_password: z.string().min(8).max(200),
}).strict().refine(value => value.current_password !== value.new_password, {
  message: 'Le nouveau mot de passe doit être différent de l’ancien.',
  path: ['new_password'],
})
export const profileUpdateSchema = z.object({ full_name: z.string().trim().min(1, 'Nom requis').max(120), phone: z.string().trim().max(30).regex(/^[+0-9 ().-]*$/, 'Téléphone invalide'), city: z.string().trim().max(80) }).strict()
// Resized JPEG/PNG/WebP data URL, at most ~1.5 MB once decoded.
export const avatarUploadSchema = z.object({ image: z.string().max(2_100_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/) }).strict()
