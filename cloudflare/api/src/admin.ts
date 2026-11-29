import { body, HttpError, json, requireAdmin, str, type Ctx } from "./lib";

type Handler = (c: Ctx) => Promise<Response>;
type GlobalRole = "user" | "seller" | "admin";
type TargetUser = { id: string; status: "active" | "suspended"; role: GlobalRole };

export const adminRoutes: [string, string, Handler][] = [];
const r = (method: string, path: string, handler: Handler) =>
  adminRoutes.push([method, path, handler]);
const roleSelection = `COALESCE((SELECT ur.role FROM user_roles ur WHERE ur.user_id = u.id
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
      WHERE ur.role = 'admin' AND u.status = 'active'`,
    ).first<{ count: number }>();
    if ((row?.count ?? 0) <= 1)
      throw new HttpError(409, "Le dernier administrateur actif ne peut pas être retiré.");
  }

  const statements = [];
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
  }
  if (status === "suspended")
    statements.push(c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id));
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
  requireAdmin(c);
  const id = targetId(c);
  const b = await body(c.req);
  strictBody(b, ["status"]);
  const status = choice(b["status"], "Statut", ["pending", "active", "suspended"] as const);
  const store = await c.env.DB.prepare("SELECT id FROM stores WHERE id = ?").bind(id).first();
  if (!store) throw new HttpError(404, "Boutique introuvable.");
  await c.env.DB.prepare(`UPDATE stores SET status = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(status, id)
    .run();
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
  requireAdmin(c);
  const id = targetId(c);
  const b = await body(c.req);
  strictBody(b, ["status"]);
  const status = choice(b["status"], "Statut", [
    "pending",
    "published",
    "rejected",
    "archived",
  ] as const);
  const announcement = await c.env.DB.prepare("SELECT id, draft FROM announcements WHERE id = ?")
    .bind(id)
    .first<{ id: string; draft: number }>();
  if (!announcement) throw new HttpError(404, "Annonce introuvable.");
  await c.env.DB.prepare(
    `UPDATE announcements SET status = ?,
    draft = CASE WHEN ? = 'published' THEN 0 ELSE draft END, updated_at = datetime('now') WHERE id = ?`,
  )
    .bind(status, status, id)
    .run();
  return json({ id, status, draft: status === "published" ? 0 : announcement.draft });
});
