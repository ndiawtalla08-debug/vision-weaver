import { describe, expect, it } from "vitest";
import { routes } from "../../cloudflare/api/src/modules";

function setup(
  method,
  path,
  data,
  user = { id: "admin-1", email: "admin@example.org", role: "admin" },
  options = {},
) {
  const statements = [],
    writes = [];
  const db = {
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) {
          this.values = values;
          return this;
        },
        async first() {
          if (sql.includes("COUNT(*) AS count FROM user_roles"))
            return { count: options.admins ?? 2 };
          if (sql.includes("FROM users u WHERE u.id"))
            return options.missing
              ? null
              : {
                  id: "target-1",
                  status: options.targetStatus ?? "active",
                  role: options.targetRole ?? "user",
                };
          if (sql.includes("FROM stores WHERE id"))
            return options.missing
              ? null
              : { id: "target-1", status: options.targetStatus ?? "pending" };
          if (sql.includes("FROM announcements WHERE id"))
            return options.missing
              ? null
              : { id: "target-1", draft: 1, status: options.targetStatus ?? "pending" };
          if (sql.includes("SELECT COUNT(*) FROM users"))
            return {
              users: 3,
              stores: 2,
              announcements: 4,
              pending_stores: 1,
              pending_announcements: 2,
            };
          return null;
        },
        async all() {
          if (sql.includes("GROUP BY action")) return { results: options.activityTotals ?? [] };
          if (sql.includes("FROM admin_activity_events"))
            return { results: options.activityEvents ?? [] };
          return { results: options.rows ?? [] };
        },
        async run() {
          writes.push(this);
          return {};
        },
      };
      statements.push(statement);
      return statement;
    },
    async batch(items) {
      writes.push(...items);
      return [];
    },
  };
  const req = new Request(`https://example.org${path}`, {
    method,
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const id = path.includes("/admin-1") ? "admin-1" : "target-1";
  const pattern = path.replace(id, ":id").split("?")[0];
  const handler = routes.find((route) => route[0] === method && route[1] === pattern)?.[2];
  if (!handler) throw new Error(`Route absente : ${method} ${pattern}`);
  const context = { req, env: { DB: db }, url: new URL(req.url), params: { id }, user };
  return { statements, writes, run: () => handler(context) };
}

describe("Administration D1", () => {
  it("refuse toutes les lectures et écritures sans session ou sans rôle administrateur", async () => {
    for (const user of [null, { id: "user-1", email: "u@example.org", role: "user" }]) {
      for (const [method, path, data] of [
        ["GET", "/admin/overview"],
        ["GET", "/admin/users"],
        ["GET", "/admin/stores"],
        ["GET", "/admin/announcements"],
        ["GET", "/admin/activity?days=30"],
        ["PATCH", "/admin/users/target-1", { role: "admin" }],
        ["PATCH", "/admin/stores/target-1", { status: "active" }],
        ["PATCH", "/admin/announcements/target-1", { status: "published" }],
      ]) {
        const test = setup(method, path, method === "GET" ? undefined : data, user);
        await expect(test.run()).rejects.toMatchObject({ status: user ? 403 : 401 });
        expect(test.writes).toHaveLength(0);
      }
    }
  });

  it("bloque l’administration tant que le mot de passe temporaire n’est pas remplacé", async () => {
    const test = setup("GET", "/admin/overview", undefined, {
      id: "admin-1",
      email: "admin@example.org",
      role: "admin",
      must_change_password: 1,
    });
    await expect(test.run()).rejects.toMatchObject({ status: 403 });
    expect(test.statements).toHaveLength(0);
  });

  it("retourne les compteurs réels et borne chaque liste à 200 éléments", async () => {
    const overview = await (await setup("GET", "/admin/overview").run()).json();
    expect(overview.overview).toEqual({
      users: 3,
      stores: 2,
      announcements: 4,
      pending_stores: 1,
      pending_announcements: 2,
    });
    for (const path of ["/admin/users", "/admin/stores", "/admin/announcements"]) {
      const test = setup("GET", path);
      await test.run();
      expect(test.statements[0].sql).toContain("LIMIT 200");
    }
  });

  it("recherche les utilisateurs sans exposer leurs mots de passe", async () => {
    const test = setup("GET", "/admin/users?q=ali");
    await test.run();
    expect(test.statements[0].values).toEqual(["%ali%", "%ali%"]);
    expect(test.statements[0].sql).not.toContain("password_hash");
    expect(test.statements[0].sql).not.toContain("password_salt");
  });

  it("enregistre les rôles dans user_roles et jamais dans la table des comptes", async () => {
    const test = setup("PATCH", "/admin/users/target-1", { role: "seller" });
    expect((await (await test.run()).json()).role).toBe("seller");
    expect(test.writes.map((item) => item.sql).slice(0, 2)).toEqual([
      "DELETE FROM user_roles WHERE user_id = ?",
      "INSERT INTO user_roles (id, user_id, role) VALUES (?, ?, ?)",
    ]);
    expect(test.writes.some((item) => item.sql.includes("UPDATE users"))).toBe(false);
    expect(test.writes[2].sql).toContain("admin_audit_log");
    expect(test.writes[1].values).toEqual(["target-1-seller", "target-1", "seller"]);
  });

  it("refuse les rôles et statuts inconnus", async () => {
    await expect(
      setup("PATCH", "/admin/users/target-1", { role: "superadmin" }).run(),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      setup("PATCH", "/admin/users/target-1", { status: "deleted" }).run(),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      setup("PATCH", "/admin/stores/target-1", { status: "published" }).run(),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      setup("PATCH", "/admin/announcements/target-1", { status: "draft" }).run(),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("empêche un administrateur de se rétrograder ou de se suspendre", async () => {
    await expect(
      setup("PATCH", "/admin/users/admin-1", { role: "user" }).run(),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      setup("PATCH", "/admin/users/admin-1", { status: "suspended" }).run(),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("protège le dernier administrateur actif", async () => {
    const test = setup("PATCH", "/admin/users/target-1", { role: "user" }, undefined, {
      targetRole: "admin",
      admins: 1,
    });
    await expect(test.run()).rejects.toMatchObject({ status: 409 });
    expect(test.writes).toHaveLength(0);
  });

  it("révoque les sessions lors de la suspension d’un compte", async () => {
    const test = setup("PATCH", "/admin/users/target-1", { status: "suspended" });
    await test.run();
    expect(test.writes.map((item) => item.sql)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("UPDATE users SET status = ?"),
        "DELETE FROM sessions WHERE user_id = ?",
      ]),
    );
  });

  it("valide ou suspend uniquement une boutique existante", async () => {
    const test = setup("PATCH", "/admin/stores/target-1", { status: "active" });
    await test.run();
    expect(test.writes[0].values).toEqual(["active", "target-1"]);
    await expect(
      setup("PATCH", "/admin/stores/target-1", { status: "active" }, undefined, {
        missing: true,
      }).run(),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("publie une annonce en retirant son indicateur de brouillon", async () => {
    const test = setup("PATCH", "/admin/announcements/target-1", { status: "published" });
    expect((await (await test.run()).json()).draft).toBe(0);
    expect(test.writes[0].sql).toContain("draft = CASE WHEN ? = 'published' THEN 0 ELSE draft END");
    expect(test.writes[0].values).toEqual(["published", "published", "target-1"]);
  });

  it("mesure les quatre actions sur la période demandée et borne l’historique à 100", async () => {
    const test = setup("GET", "/admin/activity?days=7", undefined, undefined, {
      activityTotals: [
        { action: "validation", count: 4 },
        { action: "rejection", count: 2 },
        { action: "archival", count: 1 },
        { action: "suspension", count: 3 },
      ],
      activityEvents: [{ id: "event-1", action: "validation" }],
    });
    const { activity } = await (await test.run()).json();
    expect(activity.period_days).toBe(7);
    expect(activity.total).toBe(10);
    expect(activity.totals).toEqual({ validation: 4, rejection: 2, archival: 1, suspension: 3 });
    expect(activity.events).toHaveLength(1);
    expect(test.statements).toHaveLength(2);
    expect(test.statements.every((statement) => statement.values[0] === "-7 days")).toBe(true);
    expect(test.statements[1].sql).toContain("LIMIT 100");
    expect(test.statements[1].sql).not.toContain("password");
  });

  it("refuse une période analytique inconnue", async () => {
    const test = setup("GET", "/admin/activity?days=365");
    await expect(test.run()).rejects.toMatchObject({ status: 400 });
    expect(test.statements).toHaveLength(0);
  });

  it("compte la validation d’une boutique qui passe de pending à active", async () => {
    const test = setup("PATCH", "/admin/stores/target-1", { status: "active" });
    await test.run();
    const event = test.writes.find((item) =>
      item.sql.includes("INSERT INTO admin_activity_events"),
    );
    expect(event.values.slice(1)).toEqual([
      "admin-1",
      "store",
      "target-1",
      "validation",
      "pending",
      "active",
    ]);
  });

  it("ne transforme pas la réactivation d’une boutique en validation", async () => {
    const test = setup("PATCH", "/admin/stores/target-1", { status: "active" }, undefined, {
      targetStatus: "suspended",
    });
    await test.run();
    expect(
      test.writes.some((item) => item.sql.includes("INSERT INTO admin_activity_events")),
    ).toBe(false);
  });

  it("compte la suspension d’un utilisateur", async () => {
    const test = setup("PATCH", "/admin/users/target-1", { status: "suspended" });
    await test.run();
    const event = test.writes.find((item) =>
      item.sql.includes("INSERT INTO admin_activity_events"),
    );
    expect(event.values.slice(1)).toEqual([
      "admin-1",
      "user",
      "target-1",
      "suspension",
      "active",
      "suspended",
    ]);
  });

  it("compte la suspension d’une boutique", async () => {
    const test = setup("PATCH", "/admin/stores/target-1", { status: "suspended" });
    await test.run();
    const event = test.writes.find((item) =>
      item.sql.includes("INSERT INTO admin_activity_events"),
    );
    expect(event.values.slice(1)).toEqual([
      "admin-1",
      "store",
      "target-1",
      "suspension",
      "pending",
      "suspended",
    ]);
  });

  it("compte la publication d’une annonce comme une validation", async () => {
    const test = setup("PATCH", "/admin/announcements/target-1", { status: "published" });
    await test.run();
    const event = test.writes.find((item) =>
      item.sql.includes("INSERT INTO admin_activity_events"),
    );
    expect(event.values.slice(1)).toEqual([
      "admin-1",
      "announcement",
      "target-1",
      "validation",
      "pending",
      "published",
    ]);
  });

  it("compte le refus d’une annonce", async () => {
    const test = setup("PATCH", "/admin/announcements/target-1", { status: "rejected" });
    await test.run();
    const event = test.writes.find((item) =>
      item.sql.includes("INSERT INTO admin_activity_events"),
    );
    expect(event.values.slice(1)).toEqual([
      "admin-1",
      "announcement",
      "target-1",
      "rejection",
      "pending",
      "rejected",
    ]);
  });

  it("compte l’archivage d’une annonce", async () => {
    const test = setup("PATCH", "/admin/announcements/target-1", { status: "archived" });
    await test.run();
    const event = test.writes.find((item) =>
      item.sql.includes("INSERT INTO admin_activity_events"),
    );
    expect(event.values.slice(1)).toEqual([
      "admin-1",
      "announcement",
      "target-1",
      "archival",
      "pending",
      "archived",
    ]);
  });

  it("ne compte jamais deux fois la répétition du même statut", async () => {
    for (const [path, data] of [
      ["/admin/users/target-1", { status: "suspended" }],
      ["/admin/stores/target-1", { status: "active" }],
      ["/admin/announcements/target-1", { status: "published" }],
    ]) {
      const targetStatus = data.status;
      const test = setup("PATCH", path, data, undefined, { targetStatus });
      await test.run();
      expect(
        test.writes.some((item) => item.sql.includes("INSERT INTO admin_activity_events")),
      ).toBe(false);
    }
  });

  it("conserve une seule version de chaque route d’administration", () => {
    const keys = routes
      .filter((route) => route[1].startsWith("/admin/"))
      .map((route) => `${route[0]} ${route[1]}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
