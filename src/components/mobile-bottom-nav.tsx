import { Link } from "@tanstack/react-router";
import { Heart, Home, MessageCircle, Plus, User } from "lucide-react";

const items = [
  { to: "/", label: "Accueil", icon: Home },
  { to: "/favoris", label: "Favoris", icon: Heart },
  { to: "/mes-annonces", label: "Publier", icon: Plus, primary: true },
  { to: "/messages", label: "Messages", icon: MessageCircle },
  { to: "/mon-compte", label: "Profil", icon: User },
] as const;

export function MobileBottomNav() {
  return (
    <nav className="mobile-bottom-nav" aria-label="Navigation mobile">
      {items.map(({ to, label, icon: Icon, ...rest }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: to === "/" }}
          className={`mobile-bottom-link ${"primary" in rest ? "is-primary" : ""}`}
          activeProps={{ "aria-current": "page", className: "is-active" }}
        >
          <span className="mobile-bottom-icon"><Icon /></span>
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
