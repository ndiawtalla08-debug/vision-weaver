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

// ---------- Console d’administration (statistiques, suppressions, signalements) ----------
const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export const adminStatsPeriodSchema = z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]);
export const adminStatsSchema = z.object({
  period_days: adminStatsPeriodSchema,
  counts: z.object({
    users_total: count,
    users_active: count,
    users_suspended: count,
    users_new: count,
    stores_total: count,
    stores_pending: count,
    stores_suspended: count,
    announcements_total: count,
    announcements_published: count,
    announcements_pending: count,
    announcements_rejected: count,
    announcements_archived: count,
    messages_total: count,
    favorites_total: count,
    categories_total: count,
    reports_open: count,
  }),
  series: z.array(z.object({ bucket: z.string(), users: count, stores: count, announcements: count })),
});
export const adminReportStatusSchema = z.enum(["open", "resolved", "dismissed"]);
export const reportReasonSchema = z.enum(["fraud", "inappropriate", "duplicate", "wrong_category", "other"]);
export const adminReportSchema = z.object({
  id: z.string(),
  entity_type: z.enum(["announcement", "store", "user"]),
  entity_id: z.string(),
  reason: reportReasonSchema,
  details: nullable,
  status: adminReportStatusSchema,
  created_at: z.string(),
  resolved_at: nullable,
  reporter_email: nullable,
  target_label: nullable,
  target_status: nullable,
});
export const adminAuditEntrySchema = z.object({
  id: z.string(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: z.string(),
  label: nullable,
  created_at: z.string(),
  actor_email: nullable,
  actor_name: nullable,
});
export const adminDeleteSchema = z
  .object({
    type: z.enum(["announcement", "store", "user"]),
    id: idSchema,
    confirm_email: z.string().max(254).optional(),
  })
  .strict();
export const adminBulkDeleteSchema = z
  .object({ type: z.enum(["announcements", "stores"]), ids: z.array(idSchema).min(1).max(50) })
  .strict();
export const adminReportUpdateSchema = z.object({ id: idSchema, status: adminReportStatusSchema }).strict();
export const reportCreateSchema = z
  .object({
    entity_type: z.enum(["announcement", "store", "user"]),
    entity_id: idSchema,
    reason: reportReasonSchema,
    details: z.string().trim().max(1000).optional(),
  })
  .strict();

export type AdminStats = z.infer<typeof adminStatsSchema>;
export type AdminStatsPeriod = z.infer<typeof adminStatsPeriodSchema>;
export type AdminReport = z.infer<typeof adminReportSchema>;
export type AdminAuditEntry = z.infer<typeof adminAuditEntrySchema>;
export type ReportReason = z.infer<typeof reportReasonSchema>;
