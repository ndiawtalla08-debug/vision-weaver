import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboard } from "@/components/admin-dashboard";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/admin")({
  head: () => {
    const head = pageHead(
      "Administration",
      "Espace sécurisé TOUT∞SUITE ANNONCES pour gérer les utilisateurs, modérer les boutiques et administrer les annonces.",
    );
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex, nofollow" }] };
  },
  component: AdminDashboard,
});
