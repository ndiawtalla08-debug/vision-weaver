import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock3,
  Flag,
  Heart,
  Mail,
  Megaphone,
  Store,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { readAdminForecast, readAdminStats } from "@/lib/admin.functions";
import type { AdminAuditEntry, AdminReport, AdminStats, AdminStatsPeriod } from "@/lib/admin-schema";

export const periodLabels: Record<AdminStatsPeriod, string> = {
  7: "7 jours",
  30: "30 jours",
  90: "3 mois",
  365: "12 mois",
};

export function StatsPanel({ onNavigate }: { onNavigate: (section: string) => void }) {
  const read = useServerFn(readAdminStats);
  const [period, setPeriod] = useState<AdminStatsPeriod>(30);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    read({ data: period })
      .then((result) => {
        if (!alive) return;
        setStats(result.stats);
        setError(result.error);
      })
      .catch(() => alive && setError("Statistiques indisponibles."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [period, read]);

  const c = stats?.counts;
  const groups = c
    ? [
        {
          title: "Utilisateurs",
          section: "users",
          items: [
            { label: "Total", value: c.users_total, icon: Users },
            { label: "Actifs", value: c.users_active, icon: UserCheck },
            { label: `Nouveaux (${periodLabels[period]})`, value: c.users_new, icon: UserPlus },
            { label: "Suspendus", value: c.users_suspended, icon: Ban, alert: true },
          ],
        },
        {
          title: "Boutiques",
          section: "stores",
          items: [
            { label: "Total", value: c.stores_total, icon: Store },
            { label: "À valider", value: c.stores_pending, icon: Clock3, alert: true },
            { label: "Suspendues", value: c.stores_suspended, icon: Ban, alert: true },
          ],
        },
        {
          title: "Annonces",
          section: "announcements",
          items: [
            { label: "Total", value: c.announcements_total, icon: Megaphone },
            { label: "Publiées", value: c.announcements_published, icon: CheckCircle2 },
            { label: "En attente", value: c.announcements_pending, icon: Clock3, alert: true },
            { label: "Refusées", value: c.announcements_rejected, icon: XCircle },
            { label: "Archivées / expirées", value: c.announcements_archived, icon: Ban },
          ],
        },
        {
          title: "Plateforme",
          section: "moderation",
          items: [
            { label: "Messages", value: c.messages_total, icon: Mail },
            { label: "Favoris", value: c.favorites_total, icon: Heart },
            { label: "Signalements ouverts", value: c.reports_open, icon: Flag, alert: true },
          ],
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">Vue d’ensemble</h2>
          <p className="text-sm text-muted-foreground">Chiffres réels issus de la base D1.</p>
        </div>
        <div className="flex rounded-md border border-border bg-card p-1" role="group" aria-label="Période">
          {([7, 30, 90, 365] as AdminStatsPeriod[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setPeriod(value)}
              aria-pressed={period === value}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${period === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
            >
              {periodLabels[value]}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="notice">
          {error} Les statistiques complètes nécessitent la migration 0010 et le déploiement de l’API.
        </p>
      )}
      {loading && !stats ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg border border-border bg-secondary/60" />
          ))}
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-sans text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {group.title}
              </h3>
              <button
                type="button"
                className="text-xs font-semibold text-foreground underline-offset-4 hover:underline"
                onClick={() => onNavigate(group.section)}
              >
                Gérer
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {group.items.map(({ label, value, icon: Icon, ...rest }) => (
                <div
                  key={label}
                  className="admin-stat rounded-lg border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  <span
                    className={`mb-3 inline-flex size-9 items-center justify-center rounded-md ${"alert" in rest && rest.alert && value > 0 ? "bg-destructive/10 text-destructive" : "bg-primary/15 text-foreground"}`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <strong className="block text-2xl tabular-nums">{value.toLocaleString("fr-FR")}</strong>
                  <span className="text-xs text-muted-foreground">{label}</span>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
      {stats && (
        <section className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5">
          <h3 className="mb-1 font-sans text-base font-semibold">Évolution des inscriptions et publications</h3>
          <p className="mb-4 text-xs text-muted-foreground">
            Nouveaux éléments par {period === 365 ? "mois" : "jour"} sur {periodLabels[period]}.
          </p>
          {stats.series.length === 0 ? (
            <p className="empty-state">Aucune nouvelle activité sur cette période.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer>
                <AreaChart data={stats.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip />
                  <Area type="monotone" dataKey="announcements" name="Annonces" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.25} />
                  <Area type="monotone" dataKey="users" name="Utilisateurs" stroke="var(--foreground)" fill="var(--foreground)" fillOpacity={0.08} />
                  <Area type="monotone" dataKey="stores" name="Boutiques" stroke="var(--muted-foreground)" fill="var(--muted-foreground)" fillOpacity={0.08} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export type DeleteRequest = {
  type: "announcement" | "store" | "user" | "bulk-announcements" | "bulk-stores";
  ids: string[];
  label: string;
  email?: string;
  detail?: string;
};

export function DeleteDialog({
  request,
  busy,
  onCancel,
  onConfirm,
}: {
  request: DeleteRequest | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (confirmEmail?: string) => void;
}) {
  const [typed, setTyped] = useState("");
  const [ack, setAck] = useState(false);
  useEffect(() => {
    setTyped("");
    setAck(false);
  }, [request]);
  const isUser = request?.type === "user";
  const ready = isUser ? ack && typed.trim().toLowerCase() === request?.email?.toLowerCase() : true;
  return (
    <AlertDialog open={Boolean(request)} onOpenChange={(open) => !open && !busy && onCancel()}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-destructive" />
            Suppression définitive
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm">
              <p className="break-words font-semibold text-foreground">{request?.label}</p>
              {request?.detail && <p>{request.detail}</p>}
              <p className="text-destructive">Cette opération est irréversible.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {isUser && (
          <div className="space-y-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              Je comprends que le compte, ses boutiques, produits, annonces, favoris, messages et photos seront supprimés.
            </label>
            <label className="block text-xs text-muted-foreground">
              Saisissez <strong className="break-all text-foreground">{request?.email}</strong> pour confirmer
              <input
                className="form-input mt-1 min-h-11 text-base sm:text-sm"
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
          <Button variant="destructive" disabled={!ready || busy} onClick={() => onConfirm(isUser ? typed.trim() : undefined)}>
            <Trash2 />
            {busy ? "Suppression…" : "Supprimer définitivement"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const reasonLabels: Record<AdminReport["reason"], string> = {
  fraud: "Arnaque / fraude",
  inappropriate: "Contenu inapproprié",
  duplicate: "Doublon",
  wrong_category: "Mauvaise catégorie",
  other: "Autre",
};
const auditLabels: Record<string, string> = {
  delete: "Suppression",
  role_change: "Changement de rôle",
  report_resolved: "Signalement traité",
  report_dismissed: "Signalement rejeté",
  report_open: "Signalement rouvert",
};
const entityLabels: Record<string, string> = { user: "Utilisateur", store: "Boutique", announcement: "Annonce" };

function when(value: string) {
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z");
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function ModerationPanel({
  reports,
  busy,
  onResolve,
  onModerate,
}: {
  reports: AdminReport[];
  busy: string;
  onResolve: (report: AdminReport, status: AdminReport["status"]) => void;
  onModerate: (report: AdminReport) => void;
}) {
  const [filter, setFilter] = useState<AdminReport["status"] | "all">("open");
  const shown = reports.filter((r) => filter === "all" || r.status === filter);
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <h2 className="text-xl">Signalements</h2>
        <select className="form-input min-h-10 w-auto text-base sm:text-sm" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Filtrer les signalements">
          <option value="open">Non traités</option>
          <option value="resolved">Traités</option>
          <option value="dismissed">Rejetés</option>
          <option value="all">Tous</option>
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="empty-state">Aucun signalement dans cette catégorie.</p>
      ) : (
        <div className="divide-y divide-border">
          {shown.map((report) => (
            <article key={report.id} className="grid gap-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">{reasonLabels[report.reason]}</span>
                  <span className="text-muted-foreground">{entityLabels[report.entity_type]}</span>
                  {report.target_status && <span className="text-muted-foreground">· statut : {report.target_status}</span>}
                </div>
                <h3 className="break-words font-sans text-base font-semibold">{report.target_label ?? "Élément supprimé"}</h3>
                {report.details && <p className="mt-1 break-words text-sm text-muted-foreground">« {report.details} »</p>}
                <p className="mt-1 break-all text-xs text-muted-foreground">
                  Par {report.reporter_email ?? "compte supprimé"} · {when(report.created_at)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {report.status === "open" ? (
                  <>
                    {report.target_label && report.entity_type !== "user" && (
                      <Button size="sm" variant="destructive" className="h-10" disabled={Boolean(busy)} onClick={() => onModerate(report)}>
                        Suspendre / refuser
                      </Button>
                    )}
                    <Button size="sm" className="h-10" disabled={Boolean(busy)} onClick={() => onResolve(report, "resolved")}>
                      Marquer traité
                    </Button>
                    <Button size="sm" variant="outline" className="h-10" disabled={Boolean(busy)} onClick={() => onResolve(report, "dismissed")}>
                      Rejeter
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="outline" className="h-10" disabled={Boolean(busy)} onClick={() => onResolve(report, "open")}>
                    Rouvrir
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function AuditPanel({ audit }: { audit: AdminAuditEntry[] }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <h2 className="text-xl">Journal de sécurité</h2>
        <p className="text-xs text-muted-foreground">Suppressions, rôles et signalements, enregistrés par le serveur.</p>
      </div>
      {audit.length === 0 ? (
        <p className="empty-state">Aucune opération sensible enregistrée.</p>
      ) : (
        <div className="divide-y divide-border">
          {audit.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5">
              <div className="min-w-0">
                <strong>{auditLabels[entry.action] ?? entry.action}</strong>{" "}
                <span className="text-muted-foreground">· {entityLabels[entry.entity_type] ?? entry.entity_type}</span>
                <p className="break-all text-xs text-muted-foreground">
                  {entry.label ?? entry.entity_id} — par {entry.actor_name || entry.actor_email || "administrateur supprimé"}
                </p>
              </div>
              <time className="text-xs text-muted-foreground">{when(entry.created_at)}</time>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type Forecast = NonNullable<Awaited<ReturnType<typeof readAdminForecast>>["forecast"]>;
/** Financial forecast, fetched from the server only for a verified administrator. */
export function ForecastPanel() {
  const read = useServerFn(readAdminForecast);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    read()
      .then((r) => alive && (setForecast(r.forecast), setError(r.error)))
      .catch(() => alive && setError("Prévisions indisponibles."));
    return () => {
      alive = false;
    };
  }, [read]);
  return (
    <section className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5">
      <h2 className="mb-3 text-xl">Prévisions financières (3 ans)</h2>
      {error && <p role="alert" className="notice">{error}</p>}
      {!forecast && !error && <p role="status" className="text-sm text-muted-foreground">Chargement…</p>}
      {forecast && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead className="bg-secondary">
                <tr>
                  <th className="p-2" />
                  {forecast.columns.map((c) => <th key={c} className="p-2 text-right">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {forecast.rows.map((row, i) => (
                  <tr key={row[0]} className={i === forecast.rows.length - 1 ? "bg-primary font-bold text-primary-foreground" : "border-b border-border"}>
                    {row.map((cell, j) => j === 0 ? <th key={j} className="p-2 text-left font-medium">{cell}</th> : <td key={j} className="whitespace-nowrap p-2 text-right">{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{forecast.note}</p>
        </>
      )}
    </section>
  );
}
