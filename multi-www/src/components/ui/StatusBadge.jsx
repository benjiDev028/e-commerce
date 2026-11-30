import { cn } from "../../utils/cn";

/**
 * StatusBadge — badge de statut unifié pour toutes les entités de la plateforme.
 *
 * Usages :
 *   <StatusBadge type="order" status="PENDING" />
 *   <StatusBadge type="refund" status="APPROVED" />
 *   <StatusBadge type="tenant" status="active" />
 *   <StatusBadge type="user" status="admin" />       ← role badge
 *   <StatusBadge type="active" status={isActive} />  ← boolean actif/inactif
 *   <StatusBadge type="product" status="ACTIVE" />
 */

const CONFIG = {
  // ── Commandes ─────────────────────────────────────────────────────────────
  order: {
    PENDING:   { label: "En attente",  cls: "bg-amber-50  text-amber-800"  },
    PAID:      { label: "Paiement reçu", cls: "bg-green-50 text-green-800" }, // étape de l'historique
    CONFIRMED: { label: "Confirmée",   cls: "bg-blue-50   text-blue-800"   },
    SHIPPED:   { label: "Expédiée",    cls: "bg-indigo-50 text-indigo-800" },
    DELIVERED: { label: "Livrée",      cls: "bg-green-50  text-green-800"  },
    CANCELLED: { label: "Annulée",     cls: "bg-red-50    text-red-700"    },
  },

  // ── Remboursements ────────────────────────────────────────────────────────
  refund: {
    PENDING:   { label: "En attente",  cls: "bg-amber-50  text-amber-800"  },
    APPROVED:  { label: "Accordé",     cls: "bg-blue-50   text-blue-800"   },
    REJECTED:  { label: "Refusé",      cls: "bg-red-50    text-red-700"    },
    COMPLETED: { label: "Remboursé",   cls: "bg-green-50  text-green-800"  },
  },

  // ── Boutiques / Tenants ───────────────────────────────────────────────────
  tenant: {
    active:    { label: "Active",      cls: "bg-green-50  text-green-700"  },
    pending:   { label: "En attente",  cls: "bg-amber-50  text-amber-700"  },
    suspended: { label: "Suspendue",   cls: "bg-red-50    text-red-700"    },
    deleted:   { label: "Supprimée",   cls: "bg-stone-100 text-stone-400"  },
  },

  // ── Produits ──────────────────────────────────────────────────────────────
  product: {
    ACTIVE:    { label: "Actif",       cls: "bg-green-50  text-green-700"  },
    INACTIVE:  { label: "Inactif",     cls: "bg-stone-100 text-stone-500"  },
    DELETED:   { label: "Supprimé",    cls: "bg-red-50    text-red-400"    },
  },

  // ── Rôles utilisateur ─────────────────────────────────────────────────────
  role: {
    admin:     { label: "Admin",       cls: "bg-red-50    text-red-700"    },
    owner:     { label: "Vendeur",     cls: "bg-indigo-50 text-indigo-700" },
    customer:  { label: "Client",      cls: "bg-stone-100 text-stone-600"  },
  },

  // ── Actif / Inactif (boolean) ─────────────────────────────────────────────
  active: {
    true:      { label: "Actif",       cls: "bg-green-50  text-green-700"  },
    false:     { label: "Inactif",     cls: "bg-stone-100 text-stone-500"  },
  },
};

export default function StatusBadge({ type, status, className }) {
  const group = CONFIG[type];
  if (!group) return null;

  const key = String(status);
  const cfg = group[key];
  if (!cfg) return <span className={cn("text-[10px] font-medium px-2 py-0.5 bg-stone-100 text-stone-400", className)}>{key}</span>;

  return (
    <span className={cn("text-[10px] font-medium px-2 py-0.5", cfg.cls, className)}>
      {cfg.label}
    </span>
  );
}
