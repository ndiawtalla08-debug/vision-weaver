import {
  adminAuditEntrySchema,
  adminBulkDeleteSchema,
  adminDeleteSchema,
  adminReportSchema,
  adminReportUpdateSchema,
  adminStatsPeriodSchema,
  adminStatsSchema,
  reportCreateSchema,
  type AdminAuditEntry,
  type AdminReport,
  type AdminStats,
} from "./admin-schema";
import { createServerFn } from "@tanstack/react-start";
import { financialForecast, type FinancialForecast } from "./admin-forecast.server";
import { z } from "zod";
import { D1AccessError, d1Request, requireD1Session } from "./d1-session.server";
import {
  adminActivityDaysSchema,
  adminActivitySchema,
  adminAnnouncementUpdateSchema,
  adminDashboardSchema,
  adminStoreUpdateSchema,
  adminUserUpdateSchema,
  type AdminActivity,
  type AdminDashboard,
} from "./admin-schema";

type Failure = { error: string; status: number };
type ReadResult = { dashboard: AdminDashboard | null; error: string | null; status: number };
type ActivityReadResult = { activity: AdminActivity | null; error: string | null; status: number };
type WriteResult = { error: string | null; status: number };

async function requireD1Admin() {
  const session = await requireD1Session();
  if (session.user.role !== "admin")
    throw new D1AccessError(403, "Accès réservé aux administrateurs.");
  return session;
}
function failure(error: unknown): Failure {
  return error instanceof D1AccessError
    ? { error: error.message, status: error.status }
    : { error: "Le service d’administration est momentanément indisponible.", status: 500 };
}

export const readAdminDashboard = createServerFn({ method: "GET" }).handler(
  async (): Promise<ReadResult> => {
    try {
      const { token, user } = await requireD1Admin();
      const [overview, users, stores, announcements] = await Promise.all([
        d1Request("/admin/overview", token),
        d1Request("/admin/users", token),
        d1Request("/admin/stores", token),
        d1Request("/admin/announcements", token),
      ]);
      const dashboard = adminDashboardSchema.parse({
        current_user_id: user.id,
        overview: z.object({ overview: z.unknown() }).parse(overview).overview,
        users: z.object({ users: z.unknown() }).parse(users).users,
        stores: z.object({ stores: z.unknown() }).parse(stores).stores,
        announcements: z.object({ announcements: z.unknown() }).parse(announcements).announcements,
      });
      return { dashboard, error: null, status: 200 };
    } catch (error) {
      return { dashboard: null, ...failure(error) };
    }
  },
);

export const readAdminActivity = createServerFn({ method: "GET" })
  .inputValidator((input) => adminActivityDaysSchema.parse(input))
  .handler(async ({ data }): Promise<ActivityReadResult> => {
    try {
      const { token } = await requireD1Admin();
      const response = await d1Request(`/admin/activity?days=${data}`, token);
      const activity = adminActivitySchema.parse(
        z.object({ activity: z.unknown() }).parse(response).activity,
      );
      return { activity, error: null, status: 200 };
    } catch (error) {
      return { activity: null, ...failure(error) };
    }
  });

export const updateAdminUser = createServerFn({ method: "POST" })
  .inputValidator((input) => adminUserUpdateSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult> => {
    try {
      const { token } = await requireD1Admin();
      await d1Request(`/admin/users/${data.id}`, token, "PATCH", {
        ...(data.role ? { role: data.role } : {}),
        ...(data.status ? { status: data.status } : {}),
      });
      return { error: null, status: 200 };
    } catch (error) {
      return failure(error);
    }
  });

export const updateAdminStore = createServerFn({ method: "POST" })
  .inputValidator((input) => adminStoreUpdateSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult> => {
    try {
      const { token } = await requireD1Admin();
      await d1Request(`/admin/stores/${data.id}`, token, "PATCH", { status: data.status });
      return { error: null, status: 200 };
    } catch (error) {
      return failure(error);
    }
  });

export const updateAdminAnnouncement = createServerFn({ method: "POST" })
  .inputValidator((input) => adminAnnouncementUpdateSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult> => {
    try {
      const { token } = await requireD1Admin();
      await d1Request(`/admin/announcements/${data.id}`, token, "PATCH", { status: data.status });
      return { error: null, status: 200 };
    } catch (error) {
      return failure(error);
    }
  });

// ---------- Console d’administration ----------


export const readAdminStats = createServerFn({ method: "GET" })
  .inputValidator((input) => adminStatsPeriodSchema.parse(input))
  .handler(async ({ data }): Promise<{ stats: AdminStats | null; error: string | null; status: number }> => {
    try {
      const { token } = await requireD1Admin();
      const response = await d1Request(`/admin/stats?period=${data}`, token);
      return { stats: adminStatsSchema.parse(z.object({ stats: z.unknown() }).parse(response).stats), error: null, status: 200 };
    } catch (error) {
      return { stats: null, ...failure(error) };
    }
  });

export const readAdminModeration = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ reports: AdminReport[]; audit: AdminAuditEntry[]; error: string | null; status: number }> => {
    try {
      const { token } = await requireD1Admin();
      const [reports, audit] = await Promise.all([
        d1Request("/admin/reports?status=all", token),
        d1Request("/admin/audit", token),
      ]);
      return {
        reports: z.object({ reports: z.array(adminReportSchema) }).parse(reports).reports,
        audit: z.object({ audit: z.array(adminAuditEntrySchema) }).parse(audit).audit,
        error: null,
        status: 200,
      };
    } catch (error) {
      return { reports: [], audit: [], ...failure(error) };
    }
  },
);

export const deleteAdminEntity = createServerFn({ method: "POST" })
  .inputValidator((input) => adminDeleteSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult> => {
    try {
      const { token } = await requireD1Admin();
      const path = data.type === "user" ? "users" : data.type === "store" ? "stores" : "announcements";
      await d1Request(
        `/admin/${path}/${data.id}`,
        token,
        "DELETE",
        data.type === "user" ? { confirm_email: data.confirm_email ?? "" } : undefined,
      );
      return { error: null, status: 200 };
    } catch (error) {
      return failure(error);
    }
  });

export const bulkDeleteAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) => adminBulkDeleteSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult & { deleted: number; failed: number }> => {
    try {
      const { token } = await requireD1Admin();
      const response = z
        .object({ deleted: z.array(z.string()), failed: z.array(z.string()) })
        .parse(await d1Request("/admin/bulk-delete", token, "POST", data));
      return { error: null, status: 200, deleted: response.deleted.length, failed: response.failed.length };
    } catch (error) {
      return { ...failure(error), deleted: 0, failed: 0 };
    }
  });

export const updateAdminReport = createServerFn({ method: "POST" })
  .inputValidator((input) => adminReportUpdateSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult> => {
    try {
      const { token } = await requireD1Admin();
      await d1Request(`/admin/reports/${data.id}`, token, "PATCH", { status: data.status });
      return { error: null, status: 200 };
    } catch (error) {
      return failure(error);
    }
  });

export const createReport = createServerFn({ method: "POST" })
  .inputValidator((input) => reportCreateSchema.parse(input))
  .handler(async ({ data }): Promise<WriteResult> => {
    try {
      const { token } = await requireD1Session();
      await d1Request("/reports", token, "POST", data);
      return { error: null, status: 201 };
    } catch (error) {
      return failure(error);
    }
  });

/** The forecast is returned only after the D1 session is confirmed to be an administrator. */
export const readAdminForecast = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ forecast: FinancialForecast | null; error: string | null; status: number }> => {
    try {
      await requireD1Admin();
      return { forecast: financialForecast, error: null, status: 200 };
    } catch (error) {
      return { forecast: null, ...failure(error) };
    }
  },
);
