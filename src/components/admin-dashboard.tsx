import { SafeImage, PhotoFallback } from "./safe-image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  Archive,
  ArrowRight,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Mail,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "./ui/button";
import { productImageUrl } from "@/lib/api-client";
import { formatMoney } from "@/lib/catalog";
import {
  readAdminActivity,
  readAdminDashboard,
  updateAdminAnnouncement,
  updateAdminStore,
  updateAdminUser,
} from "@/lib/admin.functions";
import type {
  AdminActivity as AdminActivityData,
  AdminActivityDays,
  AdminAnnouncement,
  AdminDashboard as AdminDashboardData,
  AdminRole,
  AdminStore,
  AdminUser,
} from "@/lib/admin-schema";

type Tab = "users" | "stores" | "announcements" | "activity";
type WriteResult = { error: string | null; status: number };
const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "users", label: "Utilisateurs", icon: Users },
  { id: "stores", label: "Boutiques", icon: Store },
  { id: "announcements", label: "Annonces", icon: Megaphone },
  { id: "activity", label: "Activité", icon: Activity },
];
const labels: Record<string, string> = {
  active: "Actif",
  suspended: "Suspendu",
  pending: "En attente",
  published: "Publiée",
  rejected: "Refusée",
  archived: "Archivée",
  draft: "Brouillon",
  user: "Utilisateur",
  seller: "Vendeur",
  admin: "Administrateur",
  starter: "Starter",
  pro: "Pro",
  premium: "Premium",
  users: "Utilisateurs",
  stores: "Boutiques",
  announcements: "Annonces",
  store: "Boutique",
  announcement: "Annonce",
  validation: "Validation",
  rejection: "Refus",
  archival: "Archivage",
  suspension: "Suspension",
};
const badgeClass: Record<string, string> = {
  active: "bg-success/10 text-success",
  published: "bg-success/10 text-success",
  validation: "bg-success/10 text-success",
  pending: "bg-primary/20 text-foreground",
  suspended: "bg-destructive/10 text-destructive",
  rejected: "bg-destructive/10 text-destructive",
  rejection: "bg-destructive/10 text-destructive",
  suspension: "bg-destructive/10 text-destructive",
  archived: "bg-muted text-muted-foreground",
  archival: "bg-muted text-muted-foreground",
  draft: "bg-muted text-muted-foreground",
  admin: "bg-primary/20 text-foreground",
};
function StatusBadge({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass[value] ?? "bg-secondary text-secondary-foreground"}`}
    >
      {labels[value] ?? value}
    </span>
  );
}
function formatDate(value: string) {
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z");
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium" }).format(date);
}

export function AdminDashboard() {
  const read = useServerFn(readAdminDashboard);
  const readActivity = useServerFn(readAdminActivity);
  const changeUser = useServerFn(updateAdminUser);
  const changeStore = useServerFn(updateAdminStore);
  const changeAnnouncement = useServerFn(updateAdminAnnouncement);
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [activity, setActivity] = useState<AdminActivityData | null>(null);
  const [activityDays, setActivityDays] = useState<AdminActivityDays>(30);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [tab, setTab] = useState<Tab>("users");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await read();
      setDashboard(result.dashboard);
      setError(result.error);
      setStatus(result.status);
    } catch {
      setDashboard(null);
      setError("Impossible de charger l’administration.");
      setStatus(500);
    } finally {
      setLoading(false);
    }
  }, [read]);
  const loadActivity = useCallback(
    async (days: AdminActivityDays) => {
      setActivityLoading(true);
      try {
        const result = await readActivity({ data: days });
        setActivity(result.activity);
        setActivityError(result.error);
      } catch {
        setActivity(null);
        setActivityError("Impossible de charger l’activité administrateur.");
      } finally {
        setActivityLoading(false);
      }
    },
    [readActivity],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void loadActivity(activityDays);
  }, [activityDays, loadActivity]);

  async function mutate(
    key: string,
    action: () => Promise<WriteResult>,
    message: string,
    confirmation?: string,
  ) {
    if (confirmation && !window.confirm(confirmation)) return;
    setBusy(key);
    setError(null);
    setNotice("");
    try {
      const result = await action();
      if (result.error) {
        setError(result.error);
        return;
      }
      setNotice(message);
      await Promise.all([load(), loadActivity(activityDays)]);
    } catch {
      setError("Modification non confirmée. Rechargez avant de réessayer.");
    } finally {
      setBusy("");
    }
  }

  const normalized = search.trim().toLocaleLowerCase("fr");
  const filtered = useMemo(() => {
    if (!dashboard) return { users: [], stores: [], announcements: [] };
    const matches = (...values: (string | null)[]) =>
      !normalized || values.some((value) => value?.toLocaleLowerCase("fr").includes(normalized));
    return {
      users: dashboard.users.filter((item) => matches(item.email, item.full_name, item.city)),
      stores: dashboard.stores.filter((item) =>
        matches(item.name, item.slug, item.owner_email, item.owner_name),
      ),
      announcements: dashboard.announcements.filter((item) =>
        matches(item.title, item.city, item.owner_email, item.owner_name),
      ),
    };
  }, [dashboard, normalized]);
  const tabCounts: Record<Tab, number> = {
    users: dashboard?.users.length ?? 0,
    stores: dashboard?.stores.length ?? 0,
    announcements: dashboard?.announcements.length ?? 0,
    activity: activity?.total ?? 0,
  };
  const resultCounts: Record<Tab, number> = {
    users: filtered.users.length,
    stores: filtered.stores.length,
    announcements: filtered.announcements.length,
    activity: activity?.events.length ?? 0,
  };
  const resultCount = resultCounts[tab];

  return (
    <main className="container-site page-main">
      <div className="mb-6 flex flex-col gap-4 sm:mb-7 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Espace réservé</p>
          <h1 className="flex items-center gap-3 text-3xl sm:text-4xl">
            <ShieldCheck className="size-8 shrink-0 text-primary sm:size-9" />
            Administration
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Gérez les accès, validez les boutiques et modérez les annonces. Chaque action est
            vérifiée par le serveur.
          </p>
        </div>
        {dashboard && (
          <Button
            variant="outline"
            className="h-11 w-full sm:h-10 sm:w-auto"
            disabled={loading || activityLoading || Boolean(busy)}
            onClick={() => void Promise.all([load(), loadActivity(activityDays)])}
          >
            <RefreshCw className={loading || activityLoading ? "animate-spin" : ""} />
            Actualiser
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="notice mb-5">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mb-5 rounded-md border border-success/40 bg-success/10 p-3 text-sm"
        >
          {notice}
        </p>
      )}

      {loading && !dashboard ? (
        <div className="empty-state" role="status">
          <ShieldCheck className="mx-auto mb-4 size-10 text-primary" />
          Vérification de vos droits…
        </div>
      ) : !dashboard ? (
        <div className="empty-state rounded-md border border-border bg-card">
          {status === 403 ? (
            <ShieldCheck className="mx-auto mb-4 size-12 text-primary" />
          ) : (
            <UserRound className="mx-auto mb-4 size-12 text-primary" />
          )}
          <h2 className="mb-2 text-2xl text-foreground">
            {status === 403
              ? "Accès réservé aux administrateurs"
              : status === 401
                ? "Connexion requise"
                : "Administration indisponible"}
          </h2>
          <p className="mb-5">
            {status === 403
              ? "Votre compte est connecté, mais ne possède pas le rôle administrateur."
              : status === 401
                ? "Connectez-vous avec un compte administrateur pour continuer."
                : "Aucune donnée privée n’a été affichée. Vérifiez que la dernière version de l’API est déployée."}
          </p>
          <Button asChild>
            <Link to="/mon-compte">
              {status === 401 ? "Me connecter" : "Retour à mon compte"}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <section
            aria-label="Vue d’ensemble"
            className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-5"
          >
            {[
              { label: "Utilisateurs", value: dashboard.overview.users, icon: Users },
              { label: "Boutiques", value: dashboard.overview.stores, icon: Store },
              { label: "Annonces", value: dashboard.overview.announcements, icon: Megaphone },
              {
                label: "Boutiques à valider",
                value: dashboard.overview.pending_stores,
                icon: Clock3,
              },
              {
                label: "Annonces à valider",
                value: dashboard.overview.pending_announcements,
                icon: Archive,
              },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-md border border-border bg-card p-4">
                <Icon className="mb-3 size-5 text-primary" />
                <strong className="block text-2xl">{value}</strong>
                <span className="text-xs text-muted-foreground">{label}</span>
              </div>
            ))}
          </section>

          <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
              role="tablist"
              aria-label="Rubriques d’administration"
            >
              {tabs.map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  variant={tab === id ? "default" : "outline"}
                  className="h-11 shrink-0 snap-start sm:h-10"
                  onClick={() => {
                    setTab(id);
                    setSearch("");
                  }}
                >
                  <Icon />
                  {label}
                  <span className="rounded-full bg-background/60 px-2 py-0.5 text-xs">
                    {tabCounts[id]}
                  </span>
                </Button>
              ))}
            </div>
            {tab === "activity" ? (
              <label className="flex w-full items-center gap-2 text-sm text-muted-foreground sm:w-auto">
                <CalendarDays className="size-4 text-primary" />
                <span>Période</span>
                <select
                  aria-label="Période d’analyse"
                  className="form-input min-h-11 flex-1 sm:w-auto sm:flex-none"
                  value={activityDays}
                  disabled={activityLoading}
                  onChange={(event) =>
                    setActivityDays(Number(event.target.value) as AdminActivityDays)
                  }
                >
                  <option value={7}>7 jours</option>
                  <option value={30}>30 jours</option>
                  <option value={90}>90 jours</option>
                </select>
              </label>
            ) : (
              <label className="relative block w-full lg:max-w-sm">
                <span className="sr-only">Rechercher dans {labels[tab] ?? tab}</span>
                <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
                <input
                  className="form-input min-h-11 pl-10 text-base sm:text-sm"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nom, e-mail ou ville…"
                />
              </label>
            )}
          </div>

          {tab === "activity" ? (
            <ActivityPanel activity={activity} loading={activityLoading} error={activityError} />
          ) : (
          <section
            className="overflow-hidden rounded-md border border-border bg-card"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5 sm:py-4">
              <h2 className="text-xl">{tabs.find((item) => item.id === tab)?.label}</h2>
              <span className="text-xs text-muted-foreground">
                {resultCount} résultat{resultCount > 1 ? "s" : ""}
              </span>
            </div>
            {resultCount === 0 ? (
              <p className="empty-state">Aucun résultat pour cette recherche.</p>
            ) : (
              <div className="divide-y divide-border">
                {tab === "users" &&
                  filtered.users.map((user) => (
                    <UserRow
                      key={user.id}
                      user={user}
                      currentUserId={dashboard.current_user_id}
                      busy={busy}
                      onChange={(data, message, confirmation) =>
                        void mutate(
                          `user-${user.id}`,
                          () => changeUser({ data: { id: user.id, ...data } }),
                          message,
                          confirmation,
                        )
                      }
                    />
                  ))}
                {tab === "stores" &&
                  filtered.stores.map((store) => (
                    <StoreRow
                      key={store.id}
                      store={store}
                      busy={busy}
                      onChange={(value) =>
                        void mutate(
                          `store-${store.id}`,
                          () => changeStore({ data: { id: store.id, status: value } }),
                          "Statut de la boutique enregistré.",
                          value === "suspended"
                            ? `Suspendre la boutique « ${store.name} » ?`
                            : undefined,
                        )
                      }
                    />
                  ))}
                {tab === "announcements" &&
                  filtered.announcements.map((announcement) => (
                    <AnnouncementRow
                      key={announcement.id}
                      announcement={announcement}
                      busy={busy}
                      onChange={(value) =>
                        void mutate(
                          `announcement-${announcement.id}`,
                          () =>
                            changeAnnouncement({ data: { id: announcement.id, status: value } }),
                          "Statut de l’annonce enregistré.",
                          ["rejected", "archived"].includes(value)
                            ? `Confirmer le changement de « ${announcement.title} » en ${labels[value]} ?`
                            : undefined,
                        )
                      }
                    />
                  ))}
              </div>
            )}
            <p className="border-t border-border bg-secondary/50 px-5 py-3 text-xs text-muted-foreground">
              Les 200 éléments les plus récents sont affichés. Les changements prennent effet après
              confirmation de l’API.
            </p>
          </section>
          )}
        </>
      )}
    </main>
  );
}

function formatDateTime(value: string) {
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z");
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function ActivityPanel({
  activity,
  loading,
  error,
}: {
  activity: AdminActivityData | null;
  loading: boolean;
  error: string | null;
}) {
  const cards = activity
    ? [
        {
          action: "validation",
          label: "Validations",
          value: activity.totals.validation,
          icon: CheckCircle2,
          className: "text-success",
        },
        {
          action: "rejection",
          label: "Refus",
          value: activity.totals.rejection,
          icon: XCircle,
          className: "text-destructive",
        },
        {
          action: "archival",
          label: "Archivages",
          value: activity.totals.archival,
          icon: Archive,
          className: "text-muted-foreground",
        },
        {
          action: "suspension",
          label: "Suspensions",
          value: activity.totals.suspension,
          icon: Ban,
          className: "text-destructive",
        },
      ]
    : [];

  return (
    <div className="space-y-5" aria-live="polite">
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {loading && !activity ? (
        <div className="empty-state rounded-md border border-border bg-card" role="status">
          <Activity className="mx-auto mb-4 size-10 text-primary" />
          Calcul de l’activité…
        </div>
      ) : !activity ? (
        <div className="empty-state rounded-md border border-border bg-card">
          <Activity className="mx-auto mb-4 size-10 text-primary" />
          <h2 className="mb-2 text-2xl text-foreground">Activité indisponible</h2>
          <p>Appliquez la migration 0008 et déployez l’API pour commencer les mesures.</p>
        </div>
      ) : (
        <>
          <section aria-label="Mesures de la période">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-xl">Actions sur {activity.period_days} jours</h2>
              <span className="text-sm text-muted-foreground">
                {activity.total} action{activity.total > 1 ? "s" : ""} au total
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {cards.map(({ action, label, value, icon: Icon, className }) => (
                <div key={action} className="rounded-md border border-border bg-card p-4">
                  <Icon className={`mb-3 size-5 ${className}`} />
                  <strong className="block text-2xl">{value}</strong>
                  <span className="text-xs text-muted-foreground">{label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5 sm:py-4">
              <h2 className="text-xl">Historique récent</h2>
              <span className="text-xs text-muted-foreground">
                {activity.events.length} événement{activity.events.length > 1 ? "s" : ""}
              </span>
            </div>
            {activity.events.length === 0 ? (
              <p className="empty-state">Aucune action enregistrée sur cette période.</p>
            ) : (
              <div className="divide-y divide-border">
                {activity.events.map((event) => (
                  <article key={event.id} className="grid gap-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <StatusBadge value={event.action} />
                        <span className="text-xs text-muted-foreground">
                          {labels[event.entity_type] ?? event.entity_type}
                        </span>
                      </div>
                      <h3 className="break-words font-sans text-base font-semibold">
                        {event.target_label || `${labels[event.entity_type]} ${event.entity_id}`}
                      </h3>
                      <p className="mt-1 break-all text-sm text-muted-foreground">
                        Par {event.actor_name || event.actor_email || "Administrateur supprimé"}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <StatusBadge value={event.previous_status} />
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                        <StatusBadge value={event.new_status} />
                      </div>
                    </div>
                    <time className="text-xs text-muted-foreground lg:text-right">
                      {formatDateTime(event.created_at)}
                    </time>
                  </article>
                ))}
              </div>
            )}
            <p className="border-t border-border bg-secondary/50 px-5 py-3 text-xs text-muted-foreground">
              Les 100 événements récents sont affichés. Le suivi commence après activation :
              aucune action passée n’est inventée.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function UserRow({
  user,
  currentUserId,
  busy,
  onChange,
}: {
  user: AdminUser;
  currentUserId: string;
  busy: string;
  onChange: (
    data: { role?: AdminRole; status?: "active" | "suspended" },
    message: string,
    confirmation?: string,
  ) => void;
}) {
  const own = user.id === currentUserId;
  const disabled = busy === `user-${user.id}`;
  return (
    <article className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(180px,.8fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary">
          <UserRound className="size-5 text-primary" />
        </span>
        <div className="min-w-0">
          <h3 className="break-words font-sans text-base font-semibold">
            {user.full_name || user.email}
            {own && <span className="ml-2 text-xs font-normal text-muted-foreground">(vous)</span>}
          </h3>
          <p className="flex items-center gap-1 break-all text-sm text-muted-foreground">
            <Mail className="size-3.5 shrink-0" />
            {user.email}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Inscrit le {formatDate(user.created_at)} · {user.store_count} boutique
            {user.store_count > 1 ? "s" : ""} · {user.announcement_count} annonce
            {user.announcement_count > 1 ? "s" : ""}
          </p>
        </div>
      </div>
      <label className="text-xs text-muted-foreground">
        Rôle
        <select
          aria-label={`Rôle de ${user.email}`}
          className="form-input mt-1 min-h-11 text-base sm:text-sm"
          value={user.role}
          disabled={disabled || own}
          onChange={(event) =>
            onChange(
              { role: event.target.value as AdminRole },
              "Rôle utilisateur enregistré.",
              event.target.value !== "admin" && user.role === "admin"
                ? `Retirer les droits administrateur de ${user.email} ?`
                : undefined,
            )
          }
        >
          <option value="user">Utilisateur</option>
          <option value="seller">Vendeur</option>
          <option value="admin">Administrateur</option>
        </select>
      </label>
      <div className="flex items-center justify-between gap-3 lg:justify-end">
        <StatusBadge value={user.status} />
        <Button
          variant={user.status === "active" ? "destructive" : "outline"}
          size="sm"
          className="h-11 min-w-28 sm:h-9"
          disabled={disabled || own}
          onClick={() =>
            onChange(
              { status: user.status === "active" ? "suspended" : "active" },
              user.status === "active"
                ? "Compte suspendu et sessions révoquées."
                : "Compte réactivé.",
              user.status === "active" ? `Suspendre le compte ${user.email} ?` : undefined,
            )
          }
        >
          {user.status === "active" ? "Suspendre" : "Réactiver"}
        </Button>
      </div>
    </article>
  );
}

function StoreRow({
  store,
  busy,
  onChange,
}: {
  store: AdminStore;
  busy: string;
  onChange: (status: AdminStore["status"]) => void;
}) {
  return (
    <article className="grid gap-4 p-4 sm:p-5 md:grid-cols-[minmax(0,1.4fr)_minmax(170px,.6fr)_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 break-words font-sans text-lg font-semibold">{store.name}</h3>
          <StatusBadge value={store.plan} />
        </div>
        <p className="break-all text-sm text-muted-foreground">
          {store.owner_name || store.owner_email} · {store.owner_email}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {store.product_count} produit{store.product_count > 1 ? "s" : ""} · Créée le{" "}
          {formatDate(store.created_at)}
        </p>
        {store.status === "active" && (
          <Link
            to="/boutique/$id"
            params={{ id: store.id }}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold"
          >
            Voir la boutique
            <ArrowRight className="size-3" />
          </Link>
        )}
      </div>
      <label className="text-xs text-muted-foreground">
        Statut
        <select
          aria-label={`Statut de ${store.name}`}
          className="form-input mt-1 min-h-11 text-base sm:text-sm"
          value={store.status}
          disabled={busy === `store-${store.id}`}
          onChange={(event) => onChange(event.target.value as AdminStore["status"])}
        >
          <option value="pending">En attente</option>
          <option value="active">Active</option>
          <option value="suspended">Suspendue</option>
        </select>
      </label>
      <StatusBadge value={store.status} />
    </article>
  );
}

function AnnouncementRow({
  announcement,
  busy,
  onChange,
}: {
  announcement: AdminAnnouncement;
  busy: string;
  onChange: (status: AdminAnnouncement["status"]) => void;
}) {
  const shownStatus = announcement.draft ? "draft" : announcement.status;
  return (
    <article className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(170px,.6fr)_auto] lg:items-center">
      <div className="flex min-w-0 gap-4">
        {announcement.image ? (
          <span className="size-16 shrink-0 overflow-hidden rounded-md border border-border sm:size-20">
            <SafeImage
              src={productImageUrl(announcement.image)}
              alt={announcement.title}
              className="size-full object-cover"
              fallback={<PhotoFallback label={announcement.title} compact />}
            />
          </span>
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-md bg-secondary sm:size-20">
            <Megaphone className="size-7 text-muted-foreground" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="break-words font-sans text-base font-semibold">{announcement.title}</h3>
          <p className="text-sm text-muted-foreground">
            {announcement.price == null ? "Prix non indiqué" : formatMoney(announcement.price)}
            {announcement.city ? ` · ${announcement.city}` : ""}
          </p>
          <p className="mt-1 break-all text-xs text-muted-foreground">
            {announcement.owner_name || announcement.owner_email} · {announcement.views} vue
            {announcement.views > 1 ? "s" : ""}
          </p>
          {announcement.status === "published" && !announcement.draft && (
            <Link
              to="/annonce/$id"
              params={{ id: announcement.id }}
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold"
            >
              Voir l’annonce
              <ArrowRight className="size-3" />
            </Link>
          )}
        </div>
      </div>
      <label className="text-xs text-muted-foreground">
        Modération
        <select
          aria-label={`Statut de ${announcement.title}`}
          className="form-input mt-1 min-h-11 text-base sm:text-sm"
          value={announcement.status}
          disabled={busy === `announcement-${announcement.id}`}
          onChange={(event) => onChange(event.target.value as AdminAnnouncement["status"])}
        >
          <option value="pending">En attente</option>
          <option value="published">Publiée</option>
          <option value="rejected">Refusée</option>
          <option value="archived">Archivée</option>
        </select>
      </label>
      <StatusBadge value={shownStatus} />
    </article>
  );
}
