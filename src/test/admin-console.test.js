import { describe, expect, it } from "vitest";
import { routes } from "../../cloudflare/api/src/modules";

const admin = { id: "admin-1", email: "admin@example.org", role: "admin" };
function setup(method, pattern, { data, user = admin, params = { id: "target-1" }, rows = {}, query = "" } = {}) {
  const writes = [];
  const r2 = [];
  const db = {
    prepare(sql) {
      const st = {
        sql,
        values: [],
        bind(...v) { this.values = v; return this; },
        async first() {
          for (const [key, value] of Object.entries(rows)) if (sql.includes(key)) return value;
          return null;
        },
        async all() {
          if (sql.includes("FROM announcement_images WHERE announcement_id")) return { results: [{ url: "https://api.x/images/photo1" }] };
          return { results: [] };
        },
        async run() { writes.push(this); return {}; },
      };
      return st;
    },
    async batch(items) { writes.push(...items); return []; },
  };
  const req = new Request(`https://example.org/x${query}`, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
  const handler = routes.find((rt) => rt[0] === method && rt[1] === pattern)?.[2];
  if (!handler) throw new Error(`Route absente : ${method} ${pattern}`);
  const ctx = { req, env: { DB: db, IMAGES: { delete: async (k) => r2.push(k) } }, url: new URL(req.url), params, user };
  return { writes, r2, run: () => handler(ctx) };
}

describe("console d’administration", () => {
  it("refuse la suppression d’annonce à un non-administrateur", async () => {
    const t = setup("DELETE", "/admin/announcements/:id", { user: { id: "u", role: "seller" } });
    await expect(t.run()).rejects.toMatchObject({ status: 403 });
    expect(t.writes).toHaveLength(0);
  });

  it("supprime réellement l’annonce en base, journalise et retire sa photo R2 inutilisée", async () => {
    const t = setup("DELETE", "/admin/announcements/:id", { rows: { "FROM announcements WHERE id": { id: "target-1", title: "Voiture" } } });
    const res = await t.run();
    expect(res.status).toBe(200);
    expect(t.writes.some((w) => w.sql.startsWith("DELETE FROM announcements"))).toBe(true);
    expect(t.writes.some((w) => w.sql.includes("INSERT INTO admin_audit_log"))).toBe(true);
    expect(t.r2).toEqual(["photo1"]);
  });

  it("refuse la suppression de son propre compte", async () => {
    const t = setup("DELETE", "/admin/users/:id", { params: { id: "admin-1" }, data: { confirm_email: "admin@example.org" } });
    await expect(t.run()).rejects.toMatchObject({ status: 400 });
  });

  it("exige l’e-mail exact du compte avant suppression", async () => {
    const t = setup("DELETE", "/admin/users/:id", {
      data: { confirm_email: "autre@example.org" },
      rows: { "FROM users u WHERE u.id": { id: "target-1", email: "cible@example.org", is_admin: 0 } },
    });
    await expect(t.run()).rejects.toMatchObject({ status: 400 });
    expect(t.writes).toHaveLength(0);
  });

  it("protège le dernier administrateur contre la suppression", async () => {
    const t = setup("DELETE", "/admin/users/:id", {
      data: { confirm_email: "cible@example.org" },
      rows: { "FROM users u WHERE u.id": { id: "target-1", email: "cible@example.org", is_admin: 1 }, "COUNT(*) AS count": { count: 1 } },
    });
    await expect(t.run()).rejects.toMatchObject({ status: 409 });
  });

  it("limite la suppression multiple à 50 éléments", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `a${i}`);
    const t = setup("POST", "/admin/bulk-delete", { data: { type: "announcements", ids } });
    await expect(t.run()).rejects.toMatchObject({ status: 400 });
  });

  it("refuse une période statistique inconnue", async () => {
    const t = setup("GET", "/admin/stats", { query: "?period=12" });
    await expect(t.run()).rejects.toMatchObject({ status: 400 });
  });

  it("exige une connexion pour signaler", async () => {
    const t = setup("POST", "/reports", { user: null, data: { entity_type: "announcement", entity_id: "a1", reason: "fraud" } });
    await expect(t.run()).rejects.toMatchObject({ status: 401 });
  });
});
