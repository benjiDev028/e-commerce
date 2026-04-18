import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ShoppingBag,
  TrendingUp,
  Package,
  ArrowRight,
  Plus,
  Store,
  Pencil,
} from "lucide-react";
import { tenantApi } from "../../../lib/api/tenant.api";
import { productApi } from "../../../lib/api/product.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Mock data (à remplacer quand les services orders/wallet seront prêts) ───

const MOCK_ORDERS = [
  { id: "ord-001", amount: 124.5,  status: "DELIVERED", date: "2026-04-16T10:22:00Z" },
  { id: "ord-002", amount: 89.0,   status: "SHIPPED",   date: "2026-04-15T14:05:00Z" },
  { id: "ord-003", amount: 210.75, status: "CONFIRMED", date: "2026-04-14T09:11:00Z" },
  { id: "ord-004", amount: 45.0,   status: "PENDING",   date: "2026-04-13T18:34:00Z" },
  { id: "ord-005", amount: 330.0,  status: "CANCELLED", date: "2026-04-12T08:00:00Z" },
];

const MOCK_STATS = {
  ordersToday: 3,
  ordersDelta: "+2 depuis hier",
  revenueMonth: 1842.5,
  commissionRate: 6,
};

// ─── Palette statuts commandes ────────────────────────────────────────────────

const ORDER_STATUS = {
  PENDING:   { label: "En attente",  cls: "bg-amber-50 text-amber-700" },
  CONFIRMED: { label: "Confirmée",   cls: "bg-blue-50 text-blue-700" },
  SHIPPED:   { label: "Expédiée",    cls: "bg-indigo-50 text-indigo-700" },
  DELIVERED: { label: "Livrée",      cls: "bg-green-50 text-green-700" },
  CANCELLED: { label: "Annulée",     cls: "bg-red-50 text-red-700" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${h}h`;
  const d = Math.floor(h / 24);
  return `Il y a ${d}j`;
}

// ─── Composants ───────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <div className="bg-white border border-stone-100 p-6 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-stone-400 font-medium tracking-wide uppercase">
          {label}
        </span>
        <div className={cn("w-8 h-8 flex items-center justify-center", accent)}>
          <Icon size={15} strokeWidth={1.5} />
        </div>
      </div>
      <p className="text-2xl font-light text-stone-900 tracking-tight">{value}</p>
      <p className="text-xs text-stone-400">{sub}</p>
    </div>
  );
}

function StatusPill({ status }) {
  const cfg = ORDER_STATUS[status] ?? { label: status, cls: "bg-stone-50 text-stone-500" };
  return (
    <span className={cn("text-xs px-2 py-0.5 font-medium", cfg.cls)}>
      {cfg.label}
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardHomePage() {
  const navigate = useNavigate();

  const { data: tenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    staleTime: 5 * 60 * 1000,
  });

  const { data: productsData } = useQuery({
    queryKey: ["my-products-count"],
    queryFn: () => productApi.getMyProducts({ limit: 1 }),
    retry: false,
    meta: { silentError: true },
  });

  const activeCount   = productsData?.total ?? 0;
  const inactiveCount = 0; // sera disponible quand l'API retournera le breakdown

  return (
    <div className="flex flex-col gap-8">

      {/* ── Titre ─────────────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-light text-stone-900 tracking-wide">
          Tableau de bord
        </h1>
        <p className="text-sm text-stone-400 mt-1">
          Bienvenue dans votre espace vendeur.
        </p>
      </div>

      {/* ── KPI cards ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4">
        <KpiCard
          icon={ShoppingBag}
          label="Commandes aujourd'hui"
          value={MOCK_STATS.ordersToday}
          sub={MOCK_STATS.ordersDelta}
          accent="bg-stone-100 text-stone-500"
        />
        <KpiCard
          icon={TrendingUp}
          label="Revenus du mois"
          value={formatPrice(MOCK_STATS.revenueMonth, "CAD")}
          sub={`Taux commission ${MOCK_STATS.commissionRate}%`}
          accent="bg-stone-100 text-stone-500"
        />
        <KpiCard
          icon={Package}
          label="Produits actifs"
          value={activeCount}
          sub={`${inactiveCount} inactif${inactiveCount > 1 ? "s" : ""}`}
          accent="bg-stone-100 text-stone-500"
        />
      </div>

      {/* ── Contenu principal ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-6">

        {/* Dernières commandes — 2/3 */}
        <div className="col-span-2 bg-white border border-stone-100">
          <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-medium text-stone-900">Dernières commandes</h2>
            <button
              onClick={() => navigate(ROUTES.DASHBOARD_ORDERS)}
              className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
            >
              Voir toutes <ArrowRight size={12} strokeWidth={1.5} />
            </button>
          </div>

          {MOCK_ORDERS.length > 0 ? (
            <table className="w-full">
              <thead>
                <tr className="border-b border-stone-50">
                  {["ID", "Montant", "Statut", "Date"].map((h) => (
                    <th
                      key={h}
                      className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-6 py-3"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MOCK_ORDERS.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => navigate(ROUTES.DASHBOARD_ORDER_DETAIL(o.id))}
                    className="border-b border-stone-50 last:border-0 hover:bg-stone-50 cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-3.5 text-xs font-medium text-stone-900">
                      #{o.id.slice(-6).toUpperCase()}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-stone-700">
                      {formatPrice(o.amount, "CAD")}
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusPill status={o.status} />
                    </td>
                    <td className="px-6 py-3.5 text-xs text-stone-400">
                      {relativeDate(o.date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            /* État vide — aucune commande */
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <Store size={36} strokeWidth={1} className="text-stone-200 mb-4" />
              <p className="text-sm font-medium text-stone-900 mb-1">
                Votre boutique est prête.
              </p>
              <p className="text-xs text-stone-400 mb-6">
                Commencez par ajouter vos premiers produits.
              </p>
              <button
                onClick={() => navigate(ROUTES.DASHBOARD_PRODUCTS_NEW)}
                className="flex items-center gap-2 bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors"
              >
                <Plus size={13} strokeWidth={1.5} />
                Ajouter un produit
              </button>
            </div>
          )}
        </div>

        {/* Info boutique — 1/3 */}
        <div className="bg-white border border-stone-100">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-medium text-stone-900">Ma boutique</h2>
          </div>
          <div className="px-6 py-5 flex flex-col gap-4">
            {tenant ? (
              <>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-stone-400 uppercase tracking-wide">Nom</span>
                  <span className="text-sm text-stone-900 font-medium">{tenant.name}</span>
                </div>
                {tenant.description && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] text-stone-400 uppercase tracking-wide">Description</span>
                    <span className="text-xs text-stone-600 leading-relaxed line-clamp-3">
                      {tenant.description}
                    </span>
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-stone-400 uppercase tracking-wide">Statut</span>
                  <span className="text-sm text-stone-700">
                    {tenant.status === "active"    && "Actif"}
                    {tenant.status === "pending"   && "En attente de validation"}
                    {tenant.status === "suspended" && "Suspendu"}
                  </span>
                </div>
                {tenant.created_at && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] text-stone-400 uppercase tracking-wide">Créée le</span>
                    <span className="text-xs text-stone-600">
                      {new Date(tenant.created_at).toLocaleDateString("fr-FR", {
                        day: "numeric", month: "long", year: "numeric",
                      })}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-stone-50">
                  <button
                    onClick={() => navigate(ROUTES.DASHBOARD_SETTINGS)}
                    className="flex items-center gap-2 text-xs text-stone-500 hover:text-stone-900 transition-colors"
                  >
                    <Pencil size={12} strokeWidth={1.5} />
                    Modifier la boutique
                  </button>
                </div>
              </>
            ) : (
              <div className="text-xs text-stone-400">Chargement…</div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
