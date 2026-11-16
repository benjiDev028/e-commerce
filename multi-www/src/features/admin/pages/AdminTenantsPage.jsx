import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { toast } from "sonner";
import {
  Search, ChevronRight, CheckCircle, XCircle, PauseCircle,
  RefreshCw, Trash2, MoreVertical, Store,
} from "lucide-react";
import { adminTenantApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";
import Modal from "../../../components/ui/Modal";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { useShopClosureCheck, ShopClosureBlockers } from "../components/ShopClosureCheck";

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABEL = {
  active: "Active", pending: "En attente", suspended: "Suspendue", deleted: "Fermée",
};

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "short", year: "numeric" });
}

// ─── Action menu ──────────────────────────────────────────────────────────────

function ActionMenu({ tenant, onAction }) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const handleOpen = () => {
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setOpenUp(window.innerHeight - rect.bottom < 180);
    }
    setOpen((v) => !v);
  };

  const act = (a) => { setOpen(false); onAction(tenant, a); };

  return (
    <div ref={ref} className="relative">
      <button
        ref={btnRef}
        onClick={handleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Actions"
        className="p-1 text-stone-400 hover:text-stone-900 transition-colors"
      >
        <MoreVertical size={14} strokeWidth={1.5} />
      </button>
      {open && (
        <div role="menu" className={cn("absolute right-0 w-48 bg-white border border-stone-100 shadow-lg z-50 py-1",
          openUp ? "bottom-full mb-1" : "top-full mt-1")}>
          {tenant.status === "pending" && (<>
            <button role="menuitem" onClick={() => act("activate")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-green-700 hover:bg-green-50">
              <CheckCircle size={12} strokeWidth={1.5} /> Activer
            </button>
            <button role="menuitem" onClick={() => act("reject")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50">
              <XCircle size={12} strokeWidth={1.5} /> Rejeter
            </button>
          </>)}
          {tenant.status === "active" && (
            <button role="menuitem" onClick={() => act("suspend")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-amber-700 hover:bg-amber-50">
              <PauseCircle size={12} strokeWidth={1.5} /> Suspendre
            </button>
          )}
          {tenant.status === "suspended" && (
            <button role="menuitem" onClick={() => act("activate")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-green-700 hover:bg-green-50">
              <RefreshCw size={12} strokeWidth={1.5} /> Réactiver
            </button>
          )}
          {tenant.status === "deleted" && (
            <button role="menuitem" onClick={() => act("reopen")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-green-700 hover:bg-green-50">
              <RefreshCw size={12} strokeWidth={1.5} /> Rouvrir
            </button>
          )}
          {tenant.status !== "deleted" && (
            <>
              <div className="border-t border-stone-100 my-1" />
              <button role="menuitem" onClick={() => act("delete")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50">
                <Trash2 size={12} strokeWidth={1.5} /> Fermer
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Confirm modal ────────────────────────────────────────────────────────────

function ConfirmModal({ action, tenant, onConfirm, onCancel, isPending }) {
  const cfg = {
    reject:  { title: "Rejeter la boutique",    body: `Rejeter "${tenant?.name}" ? Elle sera suspendue.`,                btn: "Rejeter",    cls: "bg-red-600 hover:bg-red-700" },
    suspend: { title: "Suspendre la boutique",  body: `Suspendre "${tenant?.name}" ? Les ventes seront bloquées.`,      btn: "Suspendre",  cls: "bg-amber-600 hover:bg-amber-700" },
    delete:  { title: "Fermer la boutique",     body: `Fermer "${tenant?.name}" ? Ses produits ne seront plus visibles. Les commandes, paiements et l'historique sont conservés.`, btn: "Fermer",  cls: "bg-red-600 hover:bg-red-700" },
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

export default function AdminTenantsPage() {
  const qc = useQueryClient();
  const [search, setSearch]             = useSearchParamState("q", "");
  const [statusFilter, setStatusFilter] = useSearchParamState("status", "all");
  const [page, setPage]                 = useSearchParamState("page", "1");
  const pageNum = Number(page);
  const [searchInput, setSearchInput]   = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);
  const [modal, setModal] = useState(null); // { type, tenant }
  const LIMIT = 20;

  // ✅ Vraie API
  const { data: rawData, isLoading, isError } = useQuery({
    queryKey: ["admin-tenants", { status: statusFilter !== "all" ? statusFilter : undefined, page: pageNum }],
    queryFn: () => adminTenantApi.getAll({
      status: statusFilter !== "all" ? statusFilter : undefined,
      page:   pageNum,
      limit:  LIMIT,
    }),
    placeholderData: (prev) => prev,
    retry: 1,
  });

  // ✅ Stats réelles
  const { data: stats } = useQuery({
    queryKey: ["admin-tenant-stats"],
    queryFn: adminTenantApi.getStats,
    staleTime: 2 * 60 * 1000,
  });

  const tenants = isError ? [] : (Array.isArray(rawData?.data) ? rawData.data : Array.isArray(rawData) ? rawData : []);
  const total   = rawData?.total ?? tenants.length;

  // ✅ Mutation statut — utilise user_id (UUID)
  const statusMutation = useMutation({
    mutationFn: ({ userId, status }) => adminTenantApi.updateStatus(userId, status),
    onSuccess: (_, vars) => {
      const labels = { active: "activée", suspended: "suspendue", deleted: "fermée" };
      toast.success(`Boutique ${labels[vars.status] ?? "mise à jour"}`);
      qc.invalidateQueries({ queryKey: ["admin-tenants"] });
      qc.invalidateQueries({ queryKey: ["admin-tenant-stats"] });
      setModal(null);
    },
    onError: (err) => { toast.error(apiErrorMessage(err, "Échec de la mise à jour")); setModal(null); },
  });

  const handleAction = (tenant, action) => {
    if (action === "activate") return statusMutation.mutate({ userId: tenant.user_id, status: "active" });
    if (action === "reject")   return setModal({ type: "reject",  tenant });
    if (action === "suspend")  return setModal({ type: "suspend", tenant });
    if (action === "delete")   return setModal({ type: "delete",  tenant });
    if (action === "reopen")   return setModal({ type: "reopen",  tenant });
  };

  const handleConfirm = () => {
    const { type, tenant } = modal;
    const statusMap = { reject: "suspended", suspend: "suspended", delete: "deleted", reopen: "active" };
    statusMutation.mutate({ userId: tenant.user_id, status: statusMap[type] });
  };

  // Filtre client-side : recherche + statut (double sécurité si mock ou API sans filtre)
  const filtered = tenants.filter((t) => {
    const q = searchInput.toLowerCase();
    const matchSearch = !q || t.name.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q);
    const matchStatus = statusFilter === "all" || t.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const pendingCount = stats?.pending ?? tenants.filter((t) => t.status === "pending").length;

  return (
    <div className="space-y-6">

      {modal && (
        <ConfirmModal action={modal.type} tenant={modal.tenant}
          onConfirm={handleConfirm} onCancel={() => setModal(null)}
          isPending={statusMutation.isPending} />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">
            Boutiques
            {pendingCount > 0 && (
              <span className="ml-2 inline-flex items-center justify-center min-w-[18px] h-[18px] bg-red-500 text-white text-[9px] font-bold rounded-full px-1">
                {pendingCount}
              </span>
            )}
          </h1>
          <p className="text-xs text-stone-400 mt-0.5">
            {stats ? `${stats.total} total — ${stats.active} actives, ${stats.pending} en attente, ${stats.suspended} suspendues` : `${total} boutiques`}
          </p>
        </div>
      </div>

      {/* Stats cards */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total",       value: stats.total,     color: "bg-stone-50  text-stone-600"  },
            { label: "Actives",     value: stats.active,    color: "bg-green-50  text-green-700"  },
            { label: "En attente",  value: stats.pending,   color: "bg-amber-50  text-amber-700"  },
            { label: "Suspendues",  value: stats.suspended, color: "bg-red-50    text-red-700"    },
          ].map((s) => (
            <div key={s.label} className="bg-white border border-stone-100 p-4 flex items-center gap-3">
              <div className={cn("w-9 h-9 flex items-center justify-center", s.color.split(" ")[0])}>
                <Store size={15} strokeWidth={1.5} className={s.color.split(" ")[1]} />
              </div>
              <div>
                <p className="text-lg font-semibold text-stone-900">{s.value}</p>
                <p className="text-[11px] text-stone-400">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 border border-stone-200 bg-white px-3 py-2 w-64">
          <Search size={13} strokeWidth={1.5} className="text-stone-400 shrink-0" />
          <input type="text" placeholder="Nom, description…" value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="flex-1 text-sm text-stone-900 placeholder-stone-400 outline-none bg-transparent" />
        </div>
        {["all", "pending", "active", "suspended", "deleted"].map((s) => (
          <button key={s} onClick={() => { setStatusFilter(s); setPage("1"); }}
            className={cn("text-xs px-3 py-2 border transition-colors",
              statusFilter === s ? "bg-stone-900 text-white border-stone-900" : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}>
            {s === "all" ? "Toutes" : STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <table className="table-cards w-full text-sm">
          <thead>
            <tr className="border-b border-stone-100 bg-stone-50">
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Boutique</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Description</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Statut</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Créée le</th>
              <th className="text-right text-xs font-medium text-stone-500 px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {isLoading ? (
              <TableSkeleton rows={5} cols={5} />
            ) : filtered.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-stone-400">Aucune boutique trouvée</td></tr>
            ) : filtered.map((t) => (
              <tr key={t.id} className={cn("hover:bg-stone-50 transition-colors", t.status === "deleted" && "opacity-40")}>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 bg-stone-100 flex items-center justify-center shrink-0">
                      <Store size={13} strokeWidth={1.5} className="text-stone-500" />
                    </div>
                    <span className="text-xs font-medium text-stone-900">{t.name}</span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-400 max-w-[200px] truncate">
                  {t.description ?? <span className="italic">—</span>}
                </td>
                <td className="px-5 py-3.5">
                  <StatusBadge type="tenant" status={t.status} />
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-400">{fmtDate(t.created_at)}</td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-2">
                    {/* Actions rapides inline pour "pending" */}
                    {t.status === "pending" && (
                      <>
                        <button
                          onClick={() => statusMutation.mutate({ userId: t.user_id, status: "active" })}
                          disabled={statusMutation.isPending}
                          className="flex items-center gap-1 text-[10px] text-green-600 hover:text-green-800 transition-colors disabled:opacity-50"
                        >
                          <CheckCircle size={12} strokeWidth={1.5} /> Activer
                        </button>
                        <button
                          onClick={() => setModal({ type: "reject", tenant: t })}
                          className="flex items-center gap-1 text-[10px] text-red-500 hover:text-red-700 transition-colors"
                        >
                          <XCircle size={12} strokeWidth={1.5} /> Rejeter
                        </button>
                      </>
                    )}
                    <Link to={ROUTES.ADMIN_TENANT_DETAIL(t.id)}
                      className="flex items-center gap-0.5 text-[10px] text-stone-400 hover:text-stone-900 transition-colors">
                      Détail <ChevronRight size={11} />
                    </Link>
                    {t.status !== "deleted" && <ActionMenu tenant={t} onAction={handleAction} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pagination */}
        {!isLoading && total > LIMIT && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-stone-100">
            <button onClick={() => setPage(String(Math.max(1, pageNum - 1)))} disabled={pageNum === 1}
              className="text-xs text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors">
              ← Précédent
            </button>
            <span className="text-xs text-stone-400">Page {pageNum} · {total} boutiques</span>
            <button onClick={() => setPage(String(pageNum + 1))} disabled={pageNum * LIMIT >= total}
              className="text-xs text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors">
              Suivant →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
