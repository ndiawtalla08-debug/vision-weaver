import { body, HttpError, id, json, requireAdmin, str, type Ctx } from "./lib";

type Handler = (c: Ctx) => Promise<Response>;
type GlobalRole = "user" | "seller" | "admin";
type TargetUser = { id: string; status: "active" | "suspended"; role: GlobalRole };
type EntityType = "user" | "store" | "announcement";
type AdminAction = "validation" | "rejection" | "archival" | "suspension";
type Statement = ReturnType<Ctx["env"]["DB"]["prepare"]>;

export const adminRoutes: [string, string, Handler][] = [];
const r = (method: string, path: string, handler: Handler) =>
  adminRoutes.push([method, path, handler]);
const roleSelection = `COALESCE((SELECT ur.role FROM user_roles ur WHERE ur.user_id = u.id AND (ur.expires_at IS NULL OR ur.expires_at > datetime('now'))
  ORDER BY CASE ur.role WHEN 'admin' THEN 0 WHEN 'seller' THEN 1 ELSE 2 END LIMIT 1), 'user')`;

function targetId(c: Ctx): string {
  const value = str(c.params["id"], "identifiant", 64);
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) throw new HttpError(400, "Identifiant invalide.");
  return value;
}
function query(c: Ctx): { where: string; values: string[] } {
  const q = (c.url.searchParams.get("q") ?? "").trim().slice(0, 120);
  return q ? { where: "%" + q + "%", values: [] } : { where: "", values: [] };
}
function strictBody(value: Record<string, unknown>, allowed: string[]) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !Object.keys(value).length ||
    Object.keys(value).some((key) => !allowed.includes(key))
  ) {
    throw new HttpError(400, "Modification invalide.");
  }
}
function choice<T extends string>(value: unknown, field: string, choices: readonly T[]): T {
  const parsed = str(value, field, 20);
  if (!parsed || !choices.includes(parsed as T)) throw new HttpError(400, `${field} invalide.`);
  return parsed as T;
}
function activityAction(
  entityType: EntityType,
  previousStatus: string,
  newStatus: string,
): AdminAction | null {
  if (previousStatus === newStatus) return null;
  if ((entityType === "user" || entityType === "store") && newStatus === "suspended")
    return "suspension";
  if (entityType === "store" && previousStatus === "pending" && newStatus === "active")
    return "validation";
  if (entityType === "announcement") {
    if (newStatus === "published") return "validation";
    if (newStatus === "rejected") return "rejection";
    if (newStatus === "archived") return "archival";
  }
  return null;
}
function activityStatement(
  c: Ctx,
  actorId: string,
  entityType: EntityType,
  entityId: string,
  previousStatus: string,
  newStatus: string,
): Statement | null {
  const action = activityAction(entityType, previousStatus, newStatus);
  if (!action) return null;
  return c.env.DB.prepare(
    `INSERT INTO admin_activity_events
    (id, actor_id, entity_type, entity_id, action, previous_status, new_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id(), actorId, entityType, entityId, action, previousStatus, newStatus);
}

r("GET", "/admin/overview", async (c) => {
  requireAdmin(c);
  const overview = await c.env.DB.prepare(
    `SELECT
    (SELECT COUNT(*) FROM users) AS users,
    (SELECT COUNT(*) FROM stores) AS stores,
    (SELECT COUNT(*) FROM announcements) AS announcements,
    (SELECT COUNT(*) FROM stores WHERE status = 'pending') AS pending_stores,
    (SELECT COUNT(*) FROM announcements WHERE status = 'pending' AND draft = 0) AS pending_announcements`,
  ).first();
  return json({
    overview: overview ?? {
      users: 0,
      stores: 0,
      announcements: 0,
      pending_stores: 0,
      pending_announcements: 0,
    },
  });
});

r("GET", "/admin/activity", async (c) => {
  requireAdmin(c);
  const rawDays = c.url.searchParams.get("days") ?? "30";
  if (!["7", "30", "90"].includes(rawDays))
    throw new HttpError(400, "Période invalide : choisissez 7, 30 ou 90 jours.");
  const days = Number(rawDays) as 7 | 30 | 90;
  const since = `-${days} days`;
  const [totalsResult, eventsResult] = await Promise.all([
    c.env.DB.prepare(
      `SELECT action, COUNT(*) AS count FROM admin_activity_events
      WHERE created_at >= datetime('now', ?) GROUP BY action`,
    )
      .bind(since)
      .all<{ action: AdminAction; count: number }>(),
    c.env.DB.prepare(
      `SELECT e.id, e.actor_id, e.entity_type, e.entity_id, e.action,
      e.previous_status, e.new_status, e.created_at,
      actor.email AS actor_email, actor_profile.full_name AS actor_name,
      CASE e.entity_type
        WHEN 'user' THEN target_user.email
        WHEN 'store' THEN target_store.name
        WHEN 'announcement' THEN target_announcement.title
      END AS target_label
      FROM admin_activity_events e
      LEFT JOIN users actor ON actor.id = e.actor_id
      LEFT JOIN user_profiles actor_profile ON actor_profile.user_id = e.actor_id
      LEFT JOIN users target_user ON e.entity_type = 'user' AND target_user.id = e.entity_id
      LEFT JOIN stores target_store ON e.entity_type = 'store' AND target_store.id = e.entity_id
      LEFT JOIN announcements target_announcement
        ON e.entity_type = 'announcement' AND target_announcement.id = e.entity_id
      WHERE e.created_at >= datetime('now', ?)
      ORDER BY e.created_at DESC LIMIT 100`,
    )
      .bind(since)
      .all(),
  ]);
  const totals: Record<AdminAction, number> = {
    validation: 0,
    rejection: 0,
    archival: 0,
    suspension: 0,
  };
  for (const row of totalsResult.results) totals[row.action] = Number(row.count);
  const total = Object.values(totals).reduce((sum, value) => sum + value, 0);
  return json({
    activity: {
      period_days: days,
      total,
      totals,
      events: eventsResult.results,
    },
  });
});

r("GET", "/admin/users", async (c) => {
  requireAdmin(c);
  const { where } = query(c);
  const sql = `SELECT u.id, u.email, u.status, u.created_at, ${roleSelection} AS role,
    p.full_name, p.phone, p.city,
    (SELECT COUNT(*) FROM stores s WHERE s.owner_id = u.id) AS store_count,
    (SELECT COUNT(*) FROM announcements a WHERE a.user_id = u.id) AS announcement_count
    FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
    ${where ? "WHERE u.email LIKE ? OR p.full_name LIKE ?" : ""}
    ORDER BY u.created_at DESC LIMIT 200`;
  const statement = c.env.DB.prepare(sql);
  const { results } = await (where ? statement.bind(where, where) : statement).all();
  return json({ users: results });
});

r("PATCH", "/admin/users/:id", async (c) => {
  const admin = requireAdmin(c);
  const id = targetId(c);
  const b = await body(c.req);
  strictBody(b, ["role", "status"]);
  const role =
    "role" in b ? choice(b["role"], "Rôle", ["user", "seller", "admin"] as const) : undefined;
  const status =
    "status" in b ? choice(b["status"], "Statut", ["active", "suspended"] as const) : undefined;
  const target = await c.env.DB.prepare(
    `SELECT u.id, u.status, ${roleSelection} AS role FROM users u WHERE u.id = ?`,
  )
    .bind(id)
    .first<TargetUser>();
  if (!target) throw new HttpError(404, "Utilisateur introuvable.");
  if (id === admin.id && role && role !== "admin")
    throw new HttpError(400, "Vous ne pouvez pas retirer votre propre accès administrateur.");
  if (id === admin.id && status === "suspended")
    throw new HttpError(400, "Vous ne pouvez pas suspendre votre propre compte.");

  const removesAdmin =
    target.role === "admin" && ((role !== undefined && role !== "admin") || status === "suspended");
  if (removesAdmin) {
    const row = await c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM user_roles ur JOIN users u ON u.id = ur.user_id
       WHERE ur.role = 'admin' AND u.status = 'active' AND (ur.expires_at IS NULL OR ur.expires_at > datetime('now'))`,
    ).first<{ count: number }>();
    if ((row?.count ?? 0) <= 1)
      throw new HttpError(409, "Le dernier administrateur actif ne peut pas être retiré.");
  }

  const statements: Statement[] = [];
  if (status)
    statements.push(
      c.env.DB.prepare(
        `UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?`,
      ).bind(status, id),
    );
  if (role) {
    statements.push(c.env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(id));
    statements.push(
      c.env.DB.prepare("INSERT INTO user_roles (id, user_id, role) VALUES (?, ?, ?)").bind(
        `${id}-${role}`,
        id,
        role,
      ),
    );
    if (role !== target.role)
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO admin_audit_log (id, actor_id, action, entity_type, entity_id, label, details)
          VALUES (?, ?, 'role_change', 'user', ?, NULL, ?)`,
        ).bind(`${id}-${Date.now()}`, admin.id, id, JSON.stringify({ from: target.role, to: role })),
      );
  }
  if (status === "suspended")
    statements.push(c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id));
  if (status) {
    const event = activityStatement(c, admin.id, "user", id, target.status, status);
    if (event) statements.push(event);
  }
  await c.env.DB.batch(statements);
  return json({ id, role: role ?? target.role, status: status ?? target.status });
});

r("GET", "/admin/stores", async (c) => {
  requireAdmin(c);
  const { where } = query(c);
  const sql = `SELECT s.id, s.slug, s.name, s.description, s.plan, s.status, s.created_at,
    u.email AS owner_email, p.full_name AS owner_name,
    (SELECT COUNT(*) FROM products pr WHERE pr.store_id = s.id) AS product_count
    FROM stores s JOIN users u ON u.id = s.owner_id LEFT JOIN user_profiles p ON p.user_id = u.id
    ${where ? "WHERE s.name LIKE ? OR s.slug LIKE ? OR u.email LIKE ?" : ""}
    ORDER BY s.created_at DESC LIMIT 200`;
  const statement = c.env.DB.prepare(sql);
  const { results } = await (where ? statement.bind(where, where, where) : statement).all();
  return json({ stores: results });
});

r("PATCH", "/admin/stores/:id", async (c) => {
  const admin = requireAdmin(c);
  const id = targetId(c);
  const b = await body(c.req);
  strictBody(b, ["status"]);
  const status = choice(b["status"], "Statut", ["pending", "active", "suspended"] as const);
  const store = await c.env.DB.prepare("SELECT id, status FROM stores WHERE id = ?")
    .bind(id)
    .first<{ id: string; status: string }>();
  if (!store) throw new HttpError(404, "Boutique introuvable.");
  const statements: Statement[] = [
    c.env.DB.prepare(`UPDATE stores SET status = ?, updated_at = datetime('now') WHERE id = ?`).bind(
      status,
      id,
    ),
  ];
  const event = activityStatement(c, admin.id, "store", id, store.status, status);
  if (event) statements.push(event);
  await c.env.DB.batch(statements);
  return json({ id, status });
});

r("GET", "/admin/announcements", async (c) => {
  requireAdmin(c);
  const { where } = query(c);
  const sql = `SELECT a.id, a.title, a.price, a.city, a.status, a.draft, a.views, a.created_at, a.updated_at,
    u.email AS owner_email, p.full_name AS owner_name,
    (SELECT i.url FROM announcement_images i WHERE i.announcement_id = a.id ORDER BY i.position ASC LIMIT 1) AS image
    FROM announcements a JOIN users u ON u.id = a.user_id LEFT JOIN user_profiles p ON p.user_id = u.id
    ${where ? "WHERE a.title LIKE ? OR a.city LIKE ? OR u.email LIKE ?" : ""}
    ORDER BY a.updated_at DESC LIMIT 200`;
  const statement = c.env.DB.prepare(sql);
  const { results } = await (where ? statement.bind(where, where, where) : statement).all();
  return json({ announcements: results });
});

r("PATCH", "/admin/announcements/:id", async (c) => {
  const admin = requireAdmin(c);
  const id = targetId(c);
  const b = await body(c.req);
  strictBody(b, ["status"]);
  const status = choice(b["status"], "Statut", [
    "pending",
    "published",
    "rejected",
    "archived",
  ] as const);
  const announcement = await c.env.DB.prepare("SELECT id, draft, status FROM announcements WHERE id = ?")
    .bind(id)
    .first<{ id: string; draft: number; status: string }>();
  if (!announcement) throw new HttpError(404, "Annonce introuvable.");
  const statements: Statement[] = [
    c.env.DB.prepare(
      `UPDATE announcements SET status = ?,
      draft = CASE WHEN ? = 'published' THEN 0 ELSE draft END, updated_at = datetime('now') WHERE id = ?`,
    ).bind(status, status, id),
  ];
  const event = activityStatement(
    c,
    admin.id,
    "announcement",
    id,
    announcement.status,
    status,
  );
  if (event) statements.push(event);
  await c.env.DB.batch(statements);
  return json({ id, status, draft: status === "published" ? 0 : announcement.draft });
});
