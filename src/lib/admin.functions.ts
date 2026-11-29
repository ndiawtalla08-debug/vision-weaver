import { createServerFn } from "@tanstack/react-start";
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
