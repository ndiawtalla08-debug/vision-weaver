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
              : { id: "target-1", status: "active", role: options.targetRole ?? "user" };
          if (sql.includes("FROM stores WHERE id"))
            return options.missing ? null : { id: "target-1" };
          if (sql.includes("FROM announcements WHERE id"))
            return options.missing ? null : { id: "target-1", draft: 1 };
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
    expect(test.writes.map((item) => item.sql)).toEqual([
      "DELETE FROM user_roles WHERE user_id = ?",
      "INSERT INTO user_roles (id, user_id, role) VALUES (?, ?, ?)",
    ]);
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

  it("conserve une seule version de chaque route d’administration", () => {
    const keys = routes
      .filter((route) => route[1].startsWith("/admin/"))
      .map((route) => `${route[0]} ${route[1]}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
