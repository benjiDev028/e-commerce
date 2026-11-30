import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useState } from "react";
import {
  ArrowLeft, Store, CheckCircle, PauseCircle, RefreshCw, Trash2,
  XCircle, User, Calendar, FileText, Package,
} from "lucide-react";
import { adminTenantApi, adminUserApi, adminProductApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import Modal from "../../../components/ui/Modal";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { useShopClosureCheck, ShopClosureBlockers } from "../components/ShopClosureCheck";

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_STYLE = {
  active:    "bg-green-50 text-green-700",
  pending:   "bg-amber-50 text-amber-700",
  suspended: "bg-red-50 text-red-700",
  deleted:   "bg-stone-100 text-stone-400",
};
const STATUS_LABEL = { active: "Active", pending: "En attente", suspended: "Suspendue", deleted: "Fermée" };

function fmtDate(iso) { return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "long", year: "numeric" }); }
function fmt(n) { return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "USD" }).format(parseFloat(n)); }

// ─── Confirm modal ────────────────────────────────────────────────────────────

function ConfirmModal({ action, tenant, onConfirm, onCancel, isPending }) {
  const cfg = {
    suspend: { title: "Suspendre la boutique",  body: `Suspendre "${tenant?.name}" ? Les ventes seront bloquées.`,          btn: "Suspendre",  cls: "bg-amber-600 hover:bg-amber-700" },
    delete:  { title: "Fermer la boutique",     body: `Fermer "${tenant?.name}" ? Ses produits ne seront plus visibles. Les commandes, paiements et l'historique sont conservés.`, btn: "Fermer",  cls: "bg-red-600 hover:bg-red-700" },
    reject:  { title: "Rejeter la boutique",    body: `Rejeter "${tenant?.name}" ? Elle sera marquée comme suspendue.`,     btn: "Rejeter",    cls: "bg-red-600 hover:bg-red-700" },
    reopen:  { title: "Rouvrir la boutique",    body: `Rouvrir "${tenant?.name}" ? Elle retrouve ses avis et son historique. Ses articles restent masqués : le vendeur les remet en ligne après avoir vérifié prix et stock.`, btn: "Rouvrir", cls: "bg-green-700 hover:bg-green-800" },
  };
  const isClosing = action === "delete";
  const check = useShopClosureCheck(tenant?.user_id, isClosing);
  const blocked = isClosing && (check.isLoading || check.isError || !check.data?.can_close);
  const c = cfg[action]; if (!c) return null;
  return (
    <Modal title={c.title} onClose={onCancel} size="sm">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900">{c.title}</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">{c.body}</p>
        {isClosing && <ShopClosureBlockers check={check} />}
        <div className="flex items-center gap-3 mt-5">
          <button onClick={onConfirm} disabled={isPending || blocked} className={cn("text-white text-xs px-4 py-2 transition-colors disabled:opacity-50", c.cls)}>
            {isPending ? "En cours…" : c.btn}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminTenantDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [modal, setModal] = useState(null);

  // ✅ Vraie API — tenant
  const { data: tenant, isLoading } = useQuery({
    queryKey: ["admin-tenant", id],
    queryFn: () => adminTenantApi.getById(id),
    placeholderData: null,
    retry: false,
  });

  const t = tenant;

  // ✅ Vraie API — owner (prénom + nom)
  const { data: owner } = useQuery({
    queryKey: ["admin-user", t?.user_id],
    queryFn: () => adminUserApi.getById(t.user_id),
    enabled: !!t?.user_id,
    retry: false,
  });

  const ownerName = owner
    ? [owner.first_name, owner.last_name].filter(Boolean).join(" ") || owner.email
    : t?.user_id ?? "—";

  // ✅ Vraie API — produits de la boutique
  const { data: productsData } = useQuery({
    queryKey: ["admin-products-tenant", id],
    queryFn: () => adminProductApi.getAll({ tenant_id: Number(id), limit: 10, page: 1 }),
    enabled: !!t?.id,
    retry: false,
  });
  const products = productsData?.data ?? [];
  const productsTotal = productsData?.total ?? 0;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin-tenants"] });
    qc.invalidateQueries({ queryKey: ["admin-tenant", id] });
    qc.invalidateQueries({ queryKey: ["admin-tenant-stats"] });
  };

  // ✅ Mutation statut
  const statusMutation = useMutation({
    mutationFn: (status) => adminTenantApi.updateStatus(t.user_id, status),
    onSuccess: (_, status) => {
      const labels = { active: "activée", suspended: "suspendue", deleted: "fermée" };
      toast.success(`Boutique ${labels[status] ?? "mise à jour"}`);
      invalidate(); setModal(null);
    },
    onError: (err) => { toast.error(apiErrorMessage(err, "Échec de la mise à jour")); setModal(null); },
  });

  const handleConfirm = () => {
    const statusMap = { reject: "suspended", suspend: "suspended", delete: "deleted", reopen: "active" };
    statusMutation.mutate(statusMap[modal]);
  };

  if (isLoading && !t) return <div className="flex items-center justify-center h-64 text-sm text-stone-400">Chargement…</div>;
  if (!t) return <div className="flex items-center justify-center h-64 text-sm text-stone-400">Boutique introuvable</div>;

  return (
    <div className="space-y-6">

      {modal && (
        <ConfirmModal action={modal} tenant={t} onConfirm={handleConfirm}
          onCancel={() => setModal(null)} isPending={statusMutation.isPending} />
      )}

      <Link to={ROUTES.ADMIN_TENANTS} className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors">
        <ArrowLeft size={13} strokeWidth={1.5} /> Retour aux boutiques
      </Link>

      {/* Header */}
      <div className="bg-white border border-stone-100 p-6">
        <div className="flex items-start gap-5 flex-wrap">
          <div className="w-14 h-14 bg-stone-100 flex items-center justify-center shrink-0">
            <Store size={22} strokeWidth={1.5} className="text-stone-500" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-base font-semibold text-stone-900">{t.name}</h1>
              <span className={cn("text-[10px] font-medium px-2 py-0.5", STATUS_STYLE[t.status])}>
                {STATUS_LABEL[t.status]}
              </span>
            </div>
            {t.description && <p className="text-xs text-stone-500 mt-1">{t.description}</p>}
            <div className="mt-2 flex flex-wrap gap-4">
              <span className="flex items-center gap-1.5 text-xs text-stone-500">
                <User size={12} strokeWidth={1.5} className="text-stone-400" />
                Propriétaire :&nbsp;
                <span className="font-medium text-stone-700">{ownerName}</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs text-stone-400">
                <Calendar size={12} strokeWidth={1.5} /> Créée le {fmtDate(t.created_at)}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {t.status === "pending" && (
              <>
                <button
                  onClick={() => statusMutation.mutate("active")}
                  disabled={statusMutation.isPending}
                  className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs px-4 py-2 transition-colors disabled:opacity-50"
                >
                  <CheckCircle size={13} strokeWidth={1.5} />
                  {statusMutation.isPending ? "En cours…" : "Activer la boutique"}
                </button>
                <button onClick={() => setModal("reject")}
                  className="flex items-center gap-1.5 border border-red-200 text-red-600 text-xs px-3 py-2 hover:bg-red-50 transition-colors">
                  <XCircle size={13} strokeWidth={1.5} /> Rejeter
                </button>
              </>
            )}
            {t.status === "active" && (
              <button onClick={() => setModal("suspend")}
                className="flex items-center gap-1.5 border border-amber-200 text-amber-700 text-xs px-3 py-2 hover:bg-amber-50 transition-colors">
                <PauseCircle size={13} strokeWidth={1.5} /> Suspendre
              </button>
            )}
            {t.status === "suspended" && (
              <button onClick={() => statusMutation.mutate("active")} disabled={statusMutation.isPending}
                className="flex items-center gap-1.5 border border-green-200 text-green-700 text-xs px-3 py-2 hover:bg-green-50 transition-colors disabled:opacity-50">
                <RefreshCw size={13} strokeWidth={1.5} /> Réactiver
              </button>
            )}
            {t.status === "deleted" && (
              <button onClick={() => setModal("reopen")} disabled={statusMutation.isPending}
                className="flex items-center gap-1.5 border border-green-200 text-green-700 text-xs px-3 py-2 hover:bg-green-50 transition-colors disabled:opacity-50">
                <RefreshCw size={13} strokeWidth={1.5} /> Rouvrir
              </button>
            )}
            {t.status !== "deleted" && (
              <button onClick={() => setModal("delete")}
                className="flex items-center gap-1.5 border border-red-200 text-red-600 text-xs px-3 py-2 hover:bg-red-50 transition-colors">
                <Trash2 size={13} strokeWidth={1.5} /> Fermer
              </button>
            )}
            <Link to={ROUTES.ADMIN_USER_DETAIL(t.user_id)}
              className="flex items-center gap-1.5 border border-stone-200 text-stone-600 text-xs px-3 py-2 hover:bg-stone-50 transition-colors">
              <User size={13} strokeWidth={1.5} /> Voir le propriétaire
            </Link>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Infos */}
        <div className="bg-white border border-stone-100 p-5 space-y-4">
          <p className="text-xs font-medium text-stone-700">Informations</p>
          <div className="space-y-3">
            {[
              { icon: Store,    label: "ID boutique",   value: `#${t.id}` },
              { icon: Calendar, label: "Créée le",      value: fmtDate(t.created_at) },
              { icon: Calendar, label: "Mise à jour",   value: fmtDate(t.updated_at) },
              { icon: FileText, label: "Description",   value: t.description ?? "—" },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3">
                <Icon size={13} strokeWidth={1.5} className="text-stone-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[10px] text-stone-400">{label}</p>
                  <p className="text-xs text-stone-700 mt-0.5">{value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Produits */}
        <div className="lg:col-span-2 bg-white border border-stone-100">
          <div className="px-5 py-4 border-b border-stone-100 flex items-center gap-2">
            <Package size={14} strokeWidth={1.5} className="text-stone-500" />
            <span className="text-sm font-medium text-stone-900">Produits</span>
            <span className="ml-auto text-[10px] text-stone-400">{productsTotal} produit{productsTotal > 1 ? "s" : ""}</span>
          </div>

          {products.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-stone-400">
              <Package size={20} strokeWidth={1} className="text-stone-200 mx-auto mb-2" />
              Aucun produit
            </div>
          ) : (
            <div className="divide-y divide-stone-50">
              {products.map((p) => (
                <div key={p.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="w-8 h-8 bg-stone-100 flex items-center justify-center shrink-0 overflow-hidden">
                    {p.main_image ? (
                      <img src={p.main_image} alt={p.title} className="w-full h-full object-cover" />
                    ) : (
                      <Package size={12} strokeWidth={1.5} className="text-stone-400" />
                    )}
                  </div>
                  <span className="flex-1 text-xs text-stone-700 truncate">{p.title}</span>
                  <span className="text-xs font-medium text-stone-900">{fmt(p.price)}</span>
                  <span className={cn("text-[10px] font-medium px-2 py-0.5",
                    p.status === "ACTIVE" || p.status === "active"
                      ? "bg-green-50 text-green-700"
                      : "bg-stone-100 text-stone-500")}>
                    {p.status === "ACTIVE" || p.status === "active" ? "Actif" : "Inactif"}
                  </span>
                  <span className="text-[10px] text-stone-400">{new Date(p.created_at).toLocaleDateString("fr-CA")}</span>
                </div>
              ))}
            </div>
          )}

          {productsTotal > 10 && (
            <div className="px-5 py-3 border-t border-stone-50">
              <Link
                to={`${ROUTES.ADMIN_PRODUCTS}?tenant_id=${t.id}`}
                className="text-xs text-stone-400 hover:text-stone-900 transition-colors"
              >
                Voir tous les produits ({productsTotal}) →
              </Link>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
