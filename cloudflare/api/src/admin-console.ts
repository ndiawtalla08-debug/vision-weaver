import { body, HttpError, id, json, requireAdmin, requireUser, str, type Ctx } from "./lib";
import { imageKey } from "./products";

type Handler = (c: Ctx) => Promise<Response>;
type Statement = ReturnType<Ctx["env"]["DB"]["prepare"]>;
export const adminConsoleRoutes: [string, string, Handler][] = [];
const r = (method: string, path: string, handler: Handler) =>
  adminConsoleRoutes.push([method, path, handler]);

const ID = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_BULK = 50;
const PERIODS = { "7": 7, "30": 30, "90": 90, "365": 365 } as const;
const REASONS = ["fraud", "inappropriate", "duplicate", "wrong_category", "other"] as const;

function targetId(c: Ctx): string {
  const value = c.params["id"] ?? "";
  if (!ID.test(value)) throw new HttpError(400, "Identifiant invalide.");
  return value;
}
function audit(c: Ctx, actor: string, action: string, type: string, entity: string, label: string | null, details?: unknown): Statement {
  return c.env.DB.prepare(
    `INSERT INTO admin_audit_log (id, actor_id, action, entity_type, entity_id, label, details) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id(), actor, action, type, entity, label, details === undefined ? null : JSON.stringify(details));
}
async function removeImages(c: Ctx, urls: string[]) {
  for (const url of urls) {
    const key = imageKey(url);
    if (!key) continue;
    // Ne supprime le fichier R2 que s'il n'est plus référencé ailleurs.
    const still = await c.env.DB.prepare(
      `SELECT 1 FROM announcement_images WHERE url = ?1 UNION ALL SELECT 1 FROM product_images WHERE url = ?1 LIMIT 1`,
    ).bind(url).first();
    if (!still) await c.env.IMAGES.delete(key).catch(() => undefined);
  }
}
async function urls(c: Ctx, sql: string, ...values: string[]): Promise<string[]> {
  const { results } = await c.env.DB.prepare(sql).bind(...values).all<{ url: string }>();
  return (results ?? []).map((row) => row.url);
}

/** Supprime une annonce (favoris, messages et photos liés par cascade) puis ses photos R2. */
export async function deleteAnnouncement(c: Ctx, actor: string, announcementId: string) {
  const row = await c.env.DB.prepare("SELECT id, title FROM announcements WHERE id = ?")
    .bind(announcementId).first<{ id: string; title: string }>();
  if (!row) throw new HttpError(404, "Annonce introuvable.");
  const photos = await urls(c, "SELECT url FROM announcement_images WHERE announcement_id = ?", row.id);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM favorites WHERE announcement_id = ?").bind(row.id),
    c.env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(row.id),
    audit(c, actor, "delete", "announcement", row.id, row.title),
  ]);
  await removeImages(c, photos);
  return row;
}

/** Supprime une boutique, ses produits et leurs photos. */
export async function deleteStore(c: Ctx, actor: string, storeId: string) {
  const row = await c.env.DB.prepare("SELECT id, name FROM stores WHERE id = ?")
    .bind(storeId).first<{ id: string; name: string }>();
  if (!row) throw new HttpError(404, "Boutique introuvable.");
  const photos = await urls(
    c,
    "SELECT i.url FROM product_images i JOIN products p ON p.id = i.product_id WHERE p.store_id = ?",
    row.id,
  );
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM favorites WHERE product_id IN (SELECT id FROM products WHERE store_id = ?)").bind(row.id),
    c.env.DB.prepare("DELETE FROM stores WHERE id = ?").bind(row.id),
    audit(c, actor, "delete", "store", row.id, row.name),
  ]);
  await removeImages(c, photos);
  return row;
}

r("GET", "/admin/stats", async (c) => {
  requireAdmin(c);
  const raw = c.url.searchParams.get("period") ?? "30";
  if (!(raw in PERIODS)) throw new HttpError(400, "Période invalide : 7, 30, 90 ou 365 jours.");
  const days = PERIODS[raw as keyof typeof PERIODS];
  const since = `-${days} days`;
  const bucket = days === 365 ? "%Y-%m" : "%Y-%m-%d";
  const db = c.env.DB;
  const counts = await db.prepare(
    `SELECT
      (SELECT COUNT(*) FROM users) AS users_total,
      (SELECT COUNT(*) FROM users WHERE status = 'active') AS users_active,
      (SELECT COUNT(*) FROM users WHERE status = 'suspended') AS users_suspended,
      (SELECT COUNT(*) FROM users WHERE created_at >= datetime('now', ?1)) AS users_new,
      (SELECT COUNT(*) FROM stores) AS stores_total,
      (SELECT COUNT(*) FROM stores WHERE status = 'pending') AS stores_pending,
      (SELECT COUNT(*) FROM stores WHERE status = 'suspended') AS stores_suspended,
      (SELECT COUNT(*) FROM announcements) AS announcements_total,
      (SELECT COUNT(*) FROM announcements WHERE status = 'published' AND draft = 0) AS announcements_published,
      (SELECT COUNT(*) FROM announcements WHERE status = 'pending' AND draft = 0) AS announcements_pending,
      (SELECT COUNT(*) FROM announcements WHERE status = 'rejected') AS announcements_rejected,
      (SELECT COUNT(*) FROM announcements WHERE status = 'archived') AS announcements_archived,
      (SELECT COUNT(*) FROM announcement_messages) AS messages_total,
      (SELECT COUNT(*) FROM favorites) AS favorites_total,
      (SELECT COUNT(*) FROM categories) AS categories_total,
      (SELECT COUNT(*) FROM reports WHERE status = 'open') AS reports_open`,
  ).bind(since).first();
  const series = await Promise.all(
    ["users", "stores", "announcements"].map((table) =>
      db.prepare(
        `SELECT strftime('${bucket}', created_at) AS bucket, COUNT(*) AS count FROM ${table}
         WHERE created_at >= datetime('now', ?) GROUP BY bucket ORDER BY bucket`,
      ).bind(since).all<{ bucket: string; count: number }>(),
    ),
  );
  const map = new Map<string, { bucket: string; users: number; stores: number; announcements: number }>();
  (["users", "stores", "announcements"] as const).forEach((key, index) => {
    for (const row of series[index]?.results ?? []) {
      const entry = map.get(row.bucket) ?? { bucket: row.bucket, users: 0, stores: 0, announcements: 0 };
      entry[key] = Number(row.count);
      map.set(row.bucket, entry);
    }
  });
  return json({ stats: { period_days: days, counts, series: [...map.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)) } });
});

r("DELETE", "/admin/announcements/:id", async (c) => {
  const admin = requireAdmin(c);
  const row = await deleteAnnouncement(c, admin.id, targetId(c));
  return json({ deleted: row.id });
});

r("DELETE", "/admin/stores/:id", async (c) => {
  const admin = requireAdmin(c);
  const row = await deleteStore(c, admin.id, targetId(c));
  return json({ deleted: row.id });
});

r("DELETE", "/admin/users/:id", async (c) => {
  const admin = requireAdmin(c);
  const userId = targetId(c);
  const b = await body(c.req);
  if (userId === admin.id) throw new HttpError(400, "Vous ne pouvez pas supprimer votre propre compte.");
  const target = await c.env.DB.prepare(
    `SELECT u.id, u.email, EXISTS(SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND (ur.expires_at IS NULL OR ur.expires_at > datetime('now')) AND ur.role = 'admin') AS is_admin
     FROM users u WHERE u.id = ?`,
  ).bind(userId).first<{ id: string; email: string; is_admin: number }>();
  if (!target) throw new HttpError(404, "Utilisateur introuvable.");
  const confirm = str(b["confirm_email"], "Confirmation", 254) ?? "";
  if (confirm.toLowerCase() !== target.email.toLowerCase())
    throw new HttpError(400, "Saisissez l’adresse e-mail exacte du compte pour confirmer.");
  if (target.is_admin) {
    const row = await c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM user_roles ur JOIN users u ON u.id = ur.user_id WHERE ur.role = 'admin' AND u.status = 'active' AND (ur.expires_at IS NULL OR ur.expires_at > datetime('now'))`,
    ).first<{ count: number }>();
    if ((row?.count ?? 0) <= 1) throw new HttpError(409, "Le dernier administrateur actif ne peut pas être supprimé.");
  }
  const { results: stores } = await c.env.DB.prepare("SELECT id FROM stores WHERE owner_id = ?").bind(userId).all<{ id: string }>();
  for (const store of stores ?? []) await deleteStore(c, admin.id, store.id);
  const photos = await urls(
    c,
    "SELECT i.url FROM announcement_images i JOIN announcements a ON a.id = i.announcement_id WHERE a.user_id = ?",
    userId,
  );
  // Sessions, profil, rôles, annonces, favoris et messages disparaissent par ON DELETE CASCADE.
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    c.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
    audit(c, admin.id, "delete", "user", userId, target.email, { stores: stores?.length ?? 0 }),
  ]);
  await removeImages(c, photos);
  return json({ deleted: userId });
});

r("POST", "/admin/bulk-delete", async (c) => {
  const admin = requireAdmin(c);
  const b = await body(c.req);
  const type = b["type"];
  const ids = b["ids"];
  if (type !== "announcements" && type !== "stores") throw new HttpError(400, "Type invalide.");
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_BULK || ids.some((v) => typeof v !== "string" || !ID.test(v)))
    throw new HttpError(400, `Sélectionnez entre 1 et ${MAX_BULK} éléments.`);
  const deleted: string[] = [];
  const failed: string[] = [];
  for (const target of new Set(ids as string[])) {
    try {
      if (type === "announcements") await deleteAnnouncement(c, admin.id, target);
      else await deleteStore(c, admin.id, target);
      deleted.push(target);
    } catch {
      failed.push(target);
    }
  }
  return json({ deleted, failed });
});

r("POST", "/reports", async (c) => {
  const user = requireUser(c);
  const b = await body(c.req);
  const type = b["entity_type"];
  if (type !== "announcement" && type !== "store" && type !== "user") throw new HttpError(400, "Élément invalide.");
  const entity = typeof b["entity_id"] === "string" && ID.test(b["entity_id"]) ? b["entity_id"] : null;
  if (!entity) throw new HttpError(400, "Identifiant invalide.");
  const reason = b["reason"];
  if (!REASONS.includes(reason as (typeof REASONS)[number])) throw new HttpError(400, "Motif invalide.");
  const details = str(b["details"], "Détails", 1000, false);
  const table = type === "announcement" ? "announcements" : type === "store" ? "stores" : "users";
  const exists = await c.env.DB.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(entity).first();
  if (!exists) throw new HttpError(404, "Élément introuvable.");
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO reports (id, reporter_id, entity_type, entity_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)`,
  ).bind(id(), user.id, type, entity, reason, details).run();
  return json({ reported: true }, 201);
});

r("GET", "/admin/reports", async (c) => {
  requireAdmin(c);
  const status = c.url.searchParams.get("status") ?? "open";
  if (!["open", "resolved", "dismissed", "all"].includes(status)) throw new HttpError(400, "Statut invalide.");
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.entity_type, r.entity_id, r.reason, r.details, r.status, r.created_at, r.resolved_at,
      reporter.email AS reporter_email,
      CASE r.entity_type WHEN 'announcement' THEN a.title WHEN 'store' THEN s.name WHEN 'user' THEN tu.email END AS target_label,
      CASE r.entity_type WHEN 'announcement' THEN a.status WHEN 'store' THEN s.status WHEN 'user' THEN tu.status END AS target_status
     FROM reports r
     LEFT JOIN users reporter ON reporter.id = r.reporter_id
     LEFT JOIN announcements a ON r.entity_type = 'announcement' AND a.id = r.entity_id
     LEFT JOIN stores s ON r.entity_type = 'store' AND s.id = r.entity_id
     LEFT JOIN users tu ON r.entity_type = 'user' AND tu.id = r.entity_id
     ${status === "all" ? "" : "WHERE r.status = ?"}
     ORDER BY r.created_at DESC LIMIT 200`,
  ).bind(...(status === "all" ? [] : [status])).all();
  return json({ reports: results });
});

r("PATCH", "/admin/reports/:id", async (c) => {
  const admin = requireAdmin(c);
  const reportId = targetId(c);
  const b = await body(c.req);
  const status = b["status"];
  if (status !== "resolved" && status !== "dismissed" && status !== "open") throw new HttpError(400, "Statut invalide.");
  const row = await c.env.DB.prepare("SELECT id, entity_type, entity_id FROM reports WHERE id = ?")
    .bind(reportId).first<{ id: string; entity_type: string; entity_id: string }>();
  if (!row) throw new HttpError(404, "Signalement introuvable.");
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE reports SET status = ?1, resolved_by = CASE WHEN ?1 = 'open' THEN NULL ELSE ?2 END,
       resolved_at = CASE WHEN ?1 = 'open' THEN NULL ELSE datetime('now') END WHERE id = ?3`,
    ).bind(status, admin.id, reportId),
    audit(c, admin.id, `report_${status}`, row.entity_type, row.entity_id, null, { report: reportId }),
  ]);
  return json({ id: reportId, status });
});

r("GET", "/admin/audit", async (c) => {
  requireAdmin(c);
  const { results } = await c.env.DB.prepare(
    `SELECT l.id, l.action, l.entity_type, l.entity_id, l.label, l.created_at,
      u.email AS actor_email, p.full_name AS actor_name
     FROM admin_audit_log l LEFT JOIN users u ON u.id = l.actor_id LEFT JOIN user_profiles p ON p.user_id = l.actor_id
     ORDER BY l.created_at DESC LIMIT 100`,
  ).all();
  return json({ audit: results });
});
