import { z } from "zod";

export const adminRoleSchema = z.enum(["user", "seller", "admin"]);
export const adminUserStatusSchema = z.enum(["active", "suspended"]);
export const adminStoreStatusSchema = z.enum(["pending", "active", "suspended"]);
export const adminAnnouncementStatusSchema = z.enum([
  "pending",
  "published",
  "rejected",
  "archived",
]);
const count = z.coerce.number().int().nonnegative();
const nullable = z.string().nullable().catch(null);

export const adminUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  role: adminRoleSchema,
  status: adminUserStatusSchema,
  created_at: z.string(),
  full_name: nullable,
  phone: nullable,
  city: nullable,
  store_count: count,
  announcement_count: count,
});
export const adminStoreSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  description: nullable,
  plan: z.enum(["starter", "pro", "premium"]),
  status: adminStoreStatusSchema,
  created_at: z.string(),
  owner_email: z.string().email(),
  owner_name: nullable,
  product_count: count,
});
export const adminAnnouncementSchema = z.object({
  id: z.string(),
  title: z.string(),
  price: z.number().nullable().catch(null),
  city: nullable,
  status: adminAnnouncementStatusSchema,
  draft: z.coerce.number().int().min(0).max(1),
  views: count,
  created_at: z.string(),
  updated_at: z.string(),
  owner_email: z.string().email(),
  owner_name: nullable,
  image: nullable,
});
export const adminOverviewSchema = z.object({
  users: count,
  stores: count,
  announcements: count,
  pending_stores: count,
  pending_announcements: count,
});
export const adminDashboardSchema = z.object({
  current_user_id: z.string(),
  overview: adminOverviewSchema,
  users: z.array(adminUserSchema),
  stores: z.array(adminStoreSchema),
  announcements: z.array(adminAnnouncementSchema),
});
export const adminActivityDaysSchema = z.union([z.literal(7), z.literal(30), z.literal(90)]);
export const adminActivityActionSchema = z.enum([
  "validation",
  "rejection",
  "archival",
  "suspension",
]);
export const adminActivityEventSchema = z.object({
  id: z.string(),
  actor_id: z.string(),
  entity_type: z.enum(["user", "store", "announcement"]),
  entity_id: z.string(),
  action: adminActivityActionSchema,
  previous_status: z.string(),
  new_status: z.string(),
  created_at: z.string(),
  actor_email: z.string().email().nullable().catch(null),
  actor_name: nullable,
  target_label: nullable,
});
export const adminActivitySchema = z.object({
  period_days: adminActivityDaysSchema,
  total: count,
  totals: z.object({
    validation: count,
    rejection: count,
    archival: count,
    suspension: count,
  }),
  events: z.array(adminActivityEventSchema),
});
export const adminUserUpdateSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    role: adminRoleSchema.optional(),
    status: adminUserStatusSchema.optional(),
  })
  .strict()
  .refine(
    (value) => value.role !== undefined || value.status !== undefined,
    "Aucune modification fournie.",
  );
export const adminStoreUpdateSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    status: adminStoreStatusSchema,
  })
  .strict();
export const adminAnnouncementUpdateSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    status: adminAnnouncementStatusSchema,
  })
  .strict();

export type AdminDashboard = z.infer<typeof adminDashboardSchema>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export type AdminStore = z.infer<typeof adminStoreSchema>;
export type AdminAnnouncement = z.infer<typeof adminAnnouncementSchema>;
export type AdminRole = z.infer<typeof adminRoleSchema>;
export type AdminActivity = z.infer<typeof adminActivitySchema>;
export type AdminActivityDays = z.infer<typeof adminActivityDaysSchema>;
