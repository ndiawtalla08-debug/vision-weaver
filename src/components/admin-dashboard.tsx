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
  CreditCard,
  Flag,
  Heart,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Tags,
  Trash2,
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
  readAdminModeration,
  deleteAdminEntity,
  bulkDeleteAdmin,
  updateAdminReport,
} from "@/lib/admin.functions";
import { logoutD1 } from "@/lib/favorites.functions";
import { AuditPanel, DeleteDialog, ForecastPanel, ModerationPanel, StatsPanel, type DeleteRequest } from "./admin-console";
import type {
  AdminActivity as AdminActivityData,
  AdminActivityDays,
  AdminAnnouncement,
  AdminDashboard as AdminDashboardData,
  AdminRole,
  AdminStore,
  AdminUser,
  AdminReport,
  AdminAuditEntry,
} from "@/lib/admin-schema";

type Section =
  | "dashboard" | "users" | "stores" | "announcements" | "categories" | "messages"
  | "favorites" | "payments" | "moderation" | "activity" | "settings" | "security";
type WriteResult = { error: string | null; status: number };
const PAGE_SIZE = 20;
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
      users: dashboard.users.filter((item) => matches(item.email, item.full_name, item.city, item.phone)),
      stores: dashboard.stores.filter((item) =>
        matches(item.name, item.slug, item.owner_email, item.owner_name),
      ),
      announcements: dashboard.announcements.filter((item) =>
        matches(item.title, item.city, item.owner_email, item.owner_name),
      ),
    };
  }, [dashboard, normalized]);
  const [section, setSection] = useState<Section>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState<"recent" | "oldest" | "price-asc" | "price-desc">("recent");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<DeleteRequest | null>(null);
  const [moderation, setModeration] = useState<{ reports: AdminReport[]; audit: AdminAuditEntry[] }>({ reports: [], audit: [] });
  const readMod = useServerFn(readAdminModeration);
  const removeEntity = useServerFn(deleteAdminEntity);
  const removeMany = useServerFn(bulkDeleteAdmin);
  const changeReport = useServerFn(updateAdminReport);
  const logout = useServerFn(logoutD1);
  const loadModeration = useCallback(async () => {
    try {
      const result = await readMod();
      if (!result.error) setModeration({ reports: result.reports, audit: result.audit });
    } catch {
      /* rubrique facultative tant que la migration 0010 n’est pas appliquée */
    }
  }, [readMod]);
  useEffect(() => {
    if (dashboard) void loadModeration();
  }, [dashboard, loadModeration]);
  useEffect(() => {
    setPage(1);
    setSelected([]);
  }, [section, search, statusFilter, sort]);

  const me = dashboard?.users.find((u) => u.id === dashboard.current_user_id);
  const openReports = moderation.reports.filter((r) => r.status === "open").length;

  const lists = useMemo(() => {
    const byStatus = <T extends { status: string }>(items: T[]) =>
      statusFilter === "all" ? items : items.filter((i) => i.status === statusFilter);
    const announcements = byStatus(filtered.announcements).slice().sort((a, b) => {
      if (sort === "price-asc") return (a.price ?? 0) - (b.price ?? 0);
      if (sort === "price-desc") return (b.price ?? 0) - (a.price ?? 0);
      const diff = a.created_at.localeCompare(b.created_at);
      return sort === "oldest" ? diff : -diff;
    });
    return { users: byStatus(filtered.users), stores: byStatus(filtered.stores), announcements };
  }, [filtered, statusFilter, sort]);
  const current = section === "users" ? lists.users : section === "stores" ? lists.stores : lists.announcements;
  const pages = Math.max(1, Math.ceil(current.length / PAGE_SIZE));
  const slice = <T,>(items: T[]) => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function confirmDelete(confirmEmail?: string) {
    if (!pendingDelete) return;
    const request = pendingDelete;
    setBusy("delete");
    setError(null);
    setNotice("");
    try {
      if (request.type === "bulk-announcements" || request.type === "bulk-stores") {
        const result = await removeMany({
          data: { type: request.type === "bulk-stores" ? "stores" : "announcements", ids: request.ids },
        });
        if (result.error) setError(result.error);
        else setNotice(`${result.deleted} élément(s) supprimé(s) définitivement${result.failed ? `, ${result.failed} en échec` : ""}.`);
      } else {
        const result = await removeEntity({
          data: {
            type: request.type,
            id: request.ids[0] ?? "",
            ...(request.type === "user" ? { confirm_email: confirmEmail ?? "" } : {}),
          },
        });
        if (result.error) setError(result.error);
        else setNotice(`« ${request.label} » a été supprimé définitivement.`);
      }
      setSelected([]);
      setPendingDelete(null);
      await Promise.all([load(), loadModeration()]);
    } catch {
      setError("Suppression non confirmée par le serveur. Rechargez avant de réessayer.");
    } finally {
      setBusy("");
    }
  }

  const nav: { id: Section; label: string; icon: typeof Users; badge?: number | undefined }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "users", label: "Utilisateurs", icon: Users, badge: dashboard?.users.length },
    { id: "stores", label: "Boutiques", icon: Store, badge: dashboard?.overview.pending_stores },
    { id: "announcements", label: "Annonces", icon: Megaphone, badge: dashboard?.overview.pending_announcements },
    { id: "categories", label: "Catégories", icon: Tags },
    { id: "messages", label: "Messages", icon: Mail },
    { id: "favorites", label: "Favoris", icon: Heart },
    { id: "payments", label: "Transactions", icon: CreditCard },
    { id: "moderation", label: "Modération", icon: Flag, badge: openReports },
    { id: "activity", label: "Activité admin", icon: Activity },
    { id: "settings", label: "Paramètres", icon: Settings },
    { id: "security", label: "Sécurité", icon: ShieldCheck },
  ];
  const go = (id: string) => {
    setSection(id as Section);
    setSearch("");
    setStatusFilter("all");
    setMobileOpen(false);
  };
  const statusOptions: Record<string, [string, string][]> = {
    users: [["active", "Actifs"], ["suspended", "Suspendus"]],
    stores: [["pending", "En attente"], ["active", "Validées"], ["suspended", "Suspendues"]],
    announcements: [["published", "Publiées"], ["pending", "En attente"], ["rejected", "Refusées"], ["archived", "Archivées / expirées"]],
  };

  if (!dashboard)
    return (
      <main className="container-site page-main">
        {loading ? (
          <div className="empty-state" role="status">
            <ShieldCheck className="mx-auto mb-4 size-10 text-primary" />
            Vérification de vos droits…
          </div>
        ) : (
          <div className="empty-state rounded-md border border-border bg-card">
            {status === 403 ? <ShieldCheck className="mx-auto mb-4 size-12 text-primary" /> : <UserRound className="mx-auto mb-4 size-12 text-primary" />}
            <h1 className="mb-2 text-2xl text-foreground">
              {status === 403 ? "Accès réservé aux administrateurs" : status === 401 ? "Connexion requise" : "Administration indisponible"}
            </h1>
            <p className="mb-5">
              {status === 403
                ? error ?? "Votre compte est connecté, mais ne possède pas le rôle administrateur."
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
        )}
      </main>
    );

  const sidebar = (
    <nav aria-label="Administration" className="flex h-full flex-col">
      <div className={`flex items-center gap-2 border-b border-sidebar-border px-4 py-4 ${collapsed ? "lg:justify-center lg:px-2" : ""}`}>
        <img src="/icon-192.png" alt="" className="size-9 rounded-md" />
        <div className={collapsed ? "lg:hidden" : ""}>
          <strong className="block font-sans text-sm tracking-wide">TOUT∞SUITE</strong>
          <span className="text-[11px] uppercase tracking-widest text-primary">Administration</span>
        </div>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {nav.map(({ id, label, icon: Icon, badge }) => (
          <li key={id}>
            <button
              type="button"
              title={label}
              onClick={() => go(id)}
              aria-current={section === id ? "page" : undefined}
              className={`flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm transition-colors ${collapsed ? "lg:justify-center lg:px-0" : ""} ${section === id ? "bg-primary font-semibold text-primary-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"}`}
            >
              <Icon className="size-4 shrink-0" />
              <span className={`flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>{label}</span>
              {Boolean(badge) && (
                <span className={`rounded-full bg-sidebar-accent px-2 text-[11px] text-sidebar-foreground ${collapsed ? "lg:hidden" : ""}`}>{badge}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-sidebar-border p-3">
        <div className={`mb-2 flex items-center gap-2 ${collapsed ? "lg:justify-center" : ""}`}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
            {(me?.full_name || me?.email || "A").charAt(0).toUpperCase()}
          </span>
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <p className="truncate text-sm font-semibold">{me?.full_name || me?.email}</p>
            <p className="text-[11px] text-primary">Administrateur</p>
          </div>
        </div>
        <button
          type="button"
          title="Déconnexion"
          onClick={async () => {
            await logout().catch(() => undefined);
            window.location.href = "/mon-compte";
          }}
          className={`flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
        >
          <LogOut className="size-4" />
          <span className={collapsed ? "lg:hidden" : ""}>Déconnexion</span>
        </button>
      </div>
    </nav>
  );

  const listSection = section === "users" || section === "stores" || section === "announcements";
  const pageIds = section === "announcements" ? slice(lists.announcements).map((a) => a.id) : section === "stores" ? slice(lists.stores).map((s) => s.id) : [];
  const toggle = (value: string) => setSelected((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));

  return (
    <div className="admin-shell flex min-h-dvh w-full bg-secondary/40">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:block ${collapsed ? "w-[72px]" : "w-64"}`}>
        {sidebar}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Fermer le menu" className="absolute inset-0 bg-foreground/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw] bg-sidebar text-sidebar-foreground shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Ouvrir le menu" onClick={() => setMobileOpen(true)}>
            <Menu />
          </Button>
          <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? "Déplier le menu" : "Replier le menu"} onClick={() => setCollapsed((v) => !v)}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          <h1 className="min-w-0 flex-1 truncate font-sans text-base font-semibold sm:text-lg">{nav.find((n) => n.id === section)?.label}</h1>
          <Button variant="outline" size="sm" disabled={loading || Boolean(busy)} onClick={() => void Promise.all([load(), loadActivity(activityDays), loadModeration()])}>
            <RefreshCw className={loading ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Actualiser</span>
          </Button>
        </header>
        <main className="admin-main w-full min-w-0 flex-1 space-y-5 p-4 pb-28 sm:p-6 lg:pb-8">
          {error && <p role="alert" className="notice">{error}</p>}
          {notice && <p role="status" className="rounded-md border border-success/40 bg-success/10 p-3 text-sm">{notice}</p>}

          {section === "dashboard" && <StatsPanel onNavigate={go} />}

          {listSection && (
            <>
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 shadow-sm sm:flex-row sm:flex-wrap sm:items-center">
                <label className="relative block flex-1 sm:min-w-64">
                  <span className="sr-only">Rechercher</span>
                  <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
                  <input
                    className="form-input min-h-11 pl-10 text-base sm:text-sm"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={section === "announcements" ? "Titre, auteur, téléphone, ville…" : "Nom, e-mail, téléphone ou ville…"}
                  />
                </label>
                <select aria-label="Filtrer par statut" className="form-input min-h-11 text-base sm:w-48 sm:text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">Tous les statuts</option>
                  {statusOptions[section]?.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {section === "announcements" && (
                  <select aria-label="Trier" className="form-input min-h-11 text-base sm:w-48 sm:text-sm" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                    <option value="recent">Plus récentes</option>
                    <option value="oldest">Plus anciennes</option>
                    <option value="price-asc">Prix croissant</option>
                    <option value="price-desc">Prix décroissant</option>
                  </select>
                )}
              </div>
              {selected.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                  <span>{selected.length} sélectionné(s)</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSelected([])}>Désélectionner</Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setPendingDelete({
                          type: section === "stores" ? "bulk-stores" : "bulk-announcements",
                          ids: selected,
                          label: `${selected.length} ${section === "stores" ? "boutique(s)" : "annonce(s)"} sélectionnée(s)`,
                          detail: section === "stores" ? "Leurs produits et photos seront aussi supprimés." : "Leurs photos et favoris associés seront aussi supprimés.",
                        })
                      }
                    >
                      <Trash2 />
                      Supprimer la sélection
                    </Button>
                  </div>
                </div>
              )}
              <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm" aria-live="polite">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
                  {section !== "users" && pageIds.length > 0 ? (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={pageIds.every((v) => selected.includes(v))}
                        onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...pageIds])].slice(0, 50) : selected.filter((v) => !pageIds.includes(v)))}
                      />
                      Tout sélectionner
                    </label>
                  ) : (
                    <span className="text-sm font-semibold">Liste</span>
                  )}
                  <span className="text-xs text-muted-foreground">{current.length} résultat{current.length > 1 ? "s" : ""}</span>
                </div>
                {current.length === 0 ? (
                  <p className="empty-state">Aucun résultat pour ces critères.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {section === "users" &&
                      slice(lists.users).map((user) => (
                        <UserRow
                          key={user.id}
                          user={user}
                          currentUserId={dashboard.current_user_id}
                          busy={busy}
                          onDelete={() =>
                            setPendingDelete({
                              type: "user",
                              ids: [user.id],
                              label: `${user.full_name || "Compte"} — ${user.email}`,
                              email: user.email,
                              detail: `${user.store_count} boutique(s) et ${user.announcement_count} annonce(s) seront supprimées avec le compte.`,
                            })
                          }
                          onChange={(data, message, confirmation) =>
                            void mutate(`user-${user.id}`, () => changeUser({ data: { id: user.id, ...data } }), message, confirmation)
                          }
                        />
                      ))}
                    {section === "stores" &&
                      slice(lists.stores).map((store) => (
                        <div key={store.id} className="flex items-start gap-2 pl-3 sm:pl-4">
                          <input type="checkbox" aria-label={`Sélectionner ${store.name}`} className="mt-6 size-4 shrink-0" checked={selected.includes(store.id)} onChange={() => toggle(store.id)} />
                          <div className="min-w-0 flex-1">
                            <StoreRow
                              store={store}
                              busy={busy}
                              onDelete={() =>
                                setPendingDelete({
                                  type: "store",
                                  ids: [store.id],
                                  label: store.name,
                                  detail: `Propriétaire : ${store.owner_name || ""} ${store.owner_email}. ${store.product_count} produit(s) et leurs photos seront supprimés.`,
                                })
                              }
                              onChange={(value) =>
                                void mutate(`store-${store.id}`, () => changeStore({ data: { id: store.id, status: value } }), "Statut de la boutique enregistré.", value === "suspended" ? `Suspendre la boutique « ${store.name} » ?` : undefined)
                              }
                            />
                          </div>
                        </div>
                      ))}
                    {section === "announcements" &&
                      slice(lists.announcements).map((announcement) => (
                        <div key={announcement.id} className="flex items-start gap-2 pl-3 sm:pl-4">
                          <input type="checkbox" aria-label={`Sélectionner ${announcement.title}`} className="mt-6 size-4 shrink-0" checked={selected.includes(announcement.id)} onChange={() => toggle(announcement.id)} />
                          <div className="min-w-0 flex-1">
                            <AnnouncementRow
                              announcement={announcement}
                              busy={busy}
                              onDelete={() => setPendingDelete({ type: "announcement", ids: [announcement.id], label: announcement.title, detail: "Ses photos, favoris et messages associés seront aussi supprimés." })}
                              onChange={(value) =>
                                void mutate(`announcement-${announcement.id}`, () => changeAnnouncement({ data: { id: announcement.id, status: value } }), "Statut de l’annonce enregistré.", ["rejected", "archived"].includes(value) ? `Confirmer le changement de « ${announcement.title} » en ${labels[value]} ?` : undefined)
                              }
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
                {pages > 1 && (
                  <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Précédent</Button>
                    <span className="text-muted-foreground">Page {page} / {pages}</span>
                    <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Suivant</Button>
                  </div>
                )}
              </section>
            </>
          )}

          {section === "moderation" && (
            <ModerationPanel
              reports={moderation.reports}
              busy={busy}
              onResolve={(report, value) =>
                void mutate(`report-${report.id}`, () => changeReport({ data: { id: report.id, status: value } }), "Signalement mis à jour.").then(loadModeration)
              }
              onModerate={(report) =>
                void mutate(
                  `report-${report.id}`,
                  () =>
                    report.entity_type === "store"
                      ? changeStore({ data: { id: report.entity_id, status: "suspended" } })
                      : changeAnnouncement({ data: { id: report.entity_id, status: "rejected" } }),
                  report.entity_type === "store" ? "Boutique suspendue." : "Annonce refusée.",
                  `Confirmer la sanction pour « ${report.target_label} » ?`,
                ).then(loadModeration)
              }
            />
          )}

          {section === "activity" && (
            <>
              <label className="flex w-full items-center gap-2 text-sm text-muted-foreground sm:w-auto">
                <CalendarDays className="size-4 text-primary" />
                <span>Période</span>
                <select aria-label="Période d’analyse" className="form-input min-h-11 w-auto" value={activityDays} disabled={activityLoading} onChange={(e) => setActivityDays(Number(e.target.value) as AdminActivityDays)}>
                  <option value={7}>7 jours</option>
                  <option value={30}>30 jours</option>
                  <option value={90}>90 jours</option>
                </select>
              </label>
              <ActivityPanel activity={activity} loading={activityLoading} error={activityError} />
              <AuditPanel audit={moderation.audit} />
            </>
          )}

          {section === "security" && (
            <>
              <InfoCard icon={ShieldCheck} title="Contrôles en place">
                Chaque action est revérifiée par l’API Cloudflare (rôle administrateur, mot de passe temporaire remplacé). Impossible de se supprimer, se suspendre ou retirer le dernier administrateur. La suppression d’un compte exige la saisie de son e-mail.
              </InfoCard>
              <AuditPanel audit={moderation.audit} />
            </>
          )}
          {section === "categories" && <InfoCard icon={Tags} title="Catégories">La gestion des catégories (ajout, renommage) n’est pas encore disponible dans l’API. Les catégories actuelles restent celles du site.</InfoCard>}
          {section === "messages" && <InfoCard icon={Mail} title="Messages">Les messages entre visiteurs et vendeurs sont privés : seul leur nombre est visible dans le Dashboard. Leur contenu reste réservé aux vendeurs.</InfoCard>}
          {section === "favorites" && <InfoCard icon={Heart} title="Favoris">Les favoris sont personnels ; seul leur total apparaît dans le Dashboard. Ils sont supprimés automatiquement avec l’annonce concernée.</InfoCard>}
          {section === "payments" && <div className="mb-4"><ForecastPanel /></div>}
          {section === "payments" && <InfoCard icon={CreditCard} title="Transactions et paiements">Aucun prestataire de paiement réel n’est encore connecté (Wave, Orange Money…). Aucune transaction n’est donc affichée.</InfoCard>}
          {section === "settings" && <InfoCard icon={Settings} title="Paramètres">Les paramètres sensibles (secrets, base de données, domaines) restent gérés dans Cloudflare et ne sont jamais exposés ici.</InfoCard>}
        </main>
      </div>
      <DeleteDialog request={pendingDelete} busy={busy === "delete"} onCancel={() => setPendingDelete(null)} onConfirm={(email) => void confirmDelete(email)} />
    </div>
  );
}

function InfoCard({ icon: Icon, title, children }: { icon: typeof Users; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-2 flex items-center gap-2 text-xl"><Icon className="size-5 text-primary" />{title}</h2>
      <p className="text-sm text-muted-foreground">{children}</p>
    </section>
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
  onDelete,
}: {
  user: AdminUser;
  currentUserId: string;
  busy: string;
  onDelete: () => void;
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
        {!own && (
          <Button variant="ghost" size="icon" className="size-11 text-destructive sm:size-9" aria-label={`Supprimer le compte ${user.email}`} disabled={disabled} onClick={onDelete}>
            <Trash2 />
          </Button>
        )}
      </div>
    </article>
  );
}

function StoreRow({
  store,
  busy,
  onChange,
  onDelete,
}: {
  store: AdminStore;
  busy: string;
  onDelete: () => void;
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
      <div className="flex items-center gap-2">
        <StatusBadge value={store.status} />
        <Button variant="ghost" size="icon" className="size-11 text-destructive sm:size-9" aria-label={`Supprimer ${store.name}`} onClick={onDelete}>
          <Trash2 />
        </Button>
      </div>
    </article>
  );
}

function AnnouncementRow({
  announcement,
  busy,
  onChange,
  onDelete,
}: {
  announcement: AdminAnnouncement;
  busy: string;
  onDelete: () => void;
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
          <p className="text-xs text-muted-foreground">Créée le {formatDate(announcement.created_at)}</p>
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
      <div className="flex items-center gap-2">
        <StatusBadge value={shownStatus} />
        <Button variant="ghost" size="icon" className="size-11 text-destructive sm:size-9" aria-label={`Supprimer ${announcement.title}`} onClick={onDelete}>
          <Trash2 />
        </Button>
      </div>
    </article>
  );
}
