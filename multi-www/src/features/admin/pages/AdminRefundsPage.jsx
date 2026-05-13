import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { Search, ChevronRight, RefreshCw } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";
import Modal from "../../../components/ui/Modal";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_REFUNDS_INIT = [
  { id: "ref-001", order_id: "ord-9a0e38c1", tenant_id: 5, tenant_name: "Épicerie Sauvage", amount: 345.00, currency: "CAD", reason: "Produit défectueux",   note: "Le panier garni avait plusieurs produits avariés.",          status: "PENDING",   date: "2026-04-17T11:00:00Z" },
  { id: "ref-002", order_id: "ord-5b1d72aa", tenant_id: 4, tenant_name: "UrbanWear MTL",    amount: 60.00,  currency: "CAD", reason: "Erreur de commande",    note: "La mauvaise taille a été expédiée.",                        status: "PENDING",   date: "2026-04-16T09:30:00Z" },
  { id: "ref-003", order_id: "ord-c4a7b290", tenant_id: 5, tenant_name: "Épicerie Sauvage", amount: 128.00, currency: "CAD", reason: "Autre",                  note: "Client insatisfait, demande remboursement complet.",        status: "PENDING",   date: "2026-04-15T14:00:00Z" },
  { id: "ref-004", order_id: "ord-e1f9d53b", tenant_id: 4, tenant_name: "UrbanWear MTL",    amount: 89.00,  currency: "CAD", reason: "Produit défectueux",     note: "Couture défectueuse sur la veste.",                        status: "APPROVED",  date: "2026-04-12T10:00:00Z" },
  { id: "ref-005", order_id: "ord-2c8e04df", tenant_id: 5, tenant_name: "Épicerie Sauvage", amount: 30.00,  currency: "CAD", reason: "Erreur de commande",    note: "Mauvais article livré.",                                   status: "COMPLETED", date: "2026-04-10T08:00:00Z" },
  { id: "ref-006", order_id: "ord-7f3a91bc", tenant_id: 4, tenant_name: "UrbanWear MTL",    amount: 187.50, currency: "CAD", reason: "Autre",                  note: "Client ne répond plus aux messages.",                      status: "REJECTED",  date: "2026-04-08T16:00:00Z" },
];

const MOCK_TENANTS = [
  { id: 4, name: "UrbanWear MTL" },
  { id: 5, name: "Épicerie Sauvage" },
];

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABELS = {
  PENDING:   "En attente",
  APPROVED:  "Approuvé",
  REJECTED:  "Refusé",
  COMPLETED: "Complété",
};

const STATUSES = ["ALL", "PENDING", "APPROVED", "REJECTED", "COMPLETED"];

// ─── Modale de décision rapide ─────────────────────────────────────────────────

function DecisionModal({ refund, decision, onConfirm, onCancel, isPending }) {
  const [note, setNote] = useState("");
  const isRefuse = decision === "REJECTED";
  const title = isRefuse ? "Refuser le remboursement" : "Approuver le remboursement";

  return (
    <Modal title={title} onClose={onCancel} size="sm">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900 mb-1">{title}</h3>
        <p className="text-xs text-stone-500 mb-4">
          {isRefuse
            ? "Le customer sera notifié avec votre note."
            : `Le remboursement de ${formatPrice(refund.amount, refund.currency)} sera déclenché immédiatement.`}
        </p>
        {isRefuse && (
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Note obligatoire pour le customer…"
            className="w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 resize-none mb-4"
          />
        )}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onConfirm(note)}
            disabled={isPending || (isRefuse && !note.trim())}
            className={cn(
              "text-white text-xs px-4 py-2 transition-colors disabled:opacity-40",
              isRefuse ? "bg-red-600 hover:bg-red-700" : "bg-stone-900 hover:bg-stone-800"
            )}
          >
            {isPending ? "En cours…" : isRefuse ? "Refuser" : "Approuver"}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </Modal>
  );
}

function relativeDate(iso) {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (h < 1)  return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${Math.floor(h)}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminRefundsPage() {
  const [refunds, setRefunds]           = useState(MOCK_REFUNDS_INIT);
  const [statusFilter, setStatusFilter] = useSearchParamState("status", "ALL");
  const [tenantFilter, setTenantFilter] = useSearchParamState("tenant", "all");
  const [search, setSearch]             = useSearchParamState("q", "");
  const [searchInput, setSearchInput]   = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);
  const [modal, setModal]               = useState(null); // { refund, decision }

  // isLoading — remplacer par useQuery quand l'endpoint sera prêt
  const isLoading = false;

  // Mock mutation — câbler sur PATCH /admin/refunds/:id/decision quand prêt
  const mutation = useMutation({
    mutationFn: async ({ id, decision, note }) => {
      await new Promise((r) => setTimeout(r, 600));
      return { id, decision, note };
    },
    onSuccess: (_, vars) => {
      setRefunds((prev) =>
        prev.map((r) => r.id === vars.id ? { ...r, status: vars.decision } : r)
      );
      toast.success(vars.decision === "APPROVED" ? "Remboursement approuvé" : "Remboursement refusé");
      setModal(null);
    },
    onError: () => toast.error("Échec de l'opération"),
  });

  const filtered = refunds.filter((r) => {
    const matchStatus = statusFilter === "ALL" || r.status === statusFilter;
    const matchTenant = tenantFilter === "all" || String(r.tenant_id) === tenantFilter;
    const matchSearch = !searchInput || r.id.toLowerCase().includes(searchInput.toLowerCase()) || r.order_id.includes(searchInput.toLowerCase());
    return matchStatus && matchTenant && matchSearch;
  });

  const pendingCount = refunds.filter((r) => r.status === "PENDING").length;

  return (
    <div className="space-y-6">

      {modal && (
        <DecisionModal
          refund={modal.refund}
          decision={modal.decision}
          onConfirm={(note) => mutation.mutate({ id: modal.refund.id, decision: modal.decision, note })}
          onCancel={() => setModal(null)}
          isPending={mutation.isPending}
        />
      )}

      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">
          Remboursements
          {pendingCount > 0 && (
            <span className="ml-2 inline-flex items-center justify-center min-w-[18px] h-[18px] bg-red-500 text-white text-[9px] font-bold rounded-full px-1">
              {pendingCount}
            </span>
          )}
        </h1>
        <p className="text-xs text-stone-400 mt-0.5">
          {filtered.length} demande{filtered.length !== 1 ? "s" : ""}
          <span className="ml-2 text-amber-500">· données de démonstration</span>
        </p>
      </div>

      {/* Filtres statut */}
      <div className="flex items-center gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "text-xs px-3.5 py-1.5 border transition-colors",
              statusFilter === s
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}
          >
            {s === "ALL" ? "Tous" : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {/* Barre recherche + tenant */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="ID remboursement ou commande…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="border border-stone-200 pl-8 pr-4 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 bg-white w-64"
          />
        </div>
        <select
          value={tenantFilter}
          onChange={(e) => setTenantFilter(e.target.value)}
          className="border border-stone-200 px-3 py-2 text-sm text-stone-600 bg-white focus:outline-none focus:border-stone-400"
        >
          <option value="all">Toutes les boutiques</option>
          {MOCK_TENANTS.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        {isLoading ? (
          <table className="w-full"><tbody><TableSkeleton rows={6} cols={8} /></tbody></table>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <RefreshCw size={36} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune demande</p>
            <p className="text-xs text-stone-400">Modifiez les filtres.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["ID", "Commande", "Boutique", "Montant", "Motif", "Statut", "Date", "Actions"].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50 transition-colors">
                  <td className="px-5 py-3.5">
                    <span className="text-xs font-mono text-stone-600">
                      #{r.id.slice(-6).toUpperCase()}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.ADMIN_ORDER_DETAIL(r.order_id)}
                      className="text-xs font-mono text-stone-600 hover:text-stone-900 hover:underline transition-colors"
                    >
                      #{r.order_id.slice(-8).toUpperCase()}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.ADMIN_TENANT_DETAIL(r.tenant_id)}
                      className="text-xs text-stone-600 hover:text-stone-900 hover:underline transition-colors"
                    >
                      {r.tenant_name}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-stone-900">
                    {formatPrice(r.amount, r.currency)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-500 max-w-[140px] truncate" title={r.reason}>
                    {r.reason}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge type="refund" status={r.status} />
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-400" title={new Date(r.date).toLocaleString("fr-FR")}>
                    {relativeDate(r.date)}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      {r.status === "PENDING" && (
                        <>
                          <button
                            onClick={() => setModal({ refund: r, decision: "APPROVED" })}
                            className="text-[10px] text-green-700 border border-green-200 px-2 py-1 hover:bg-green-50 transition-colors"
                          >
                            Approuver
                          </button>
                          <button
                            onClick={() => setModal({ refund: r, decision: "REJECTED" })}
                            className="text-[10px] text-red-600 border border-red-200 px-2 py-1 hover:bg-red-50 transition-colors"
                          >
                            Refuser
                          </button>
                        </>
                      )}
                      <Link
                        to={ROUTES.ADMIN_REFUND_DETAIL(r.id)}
                        className="flex items-center gap-0.5 text-[10px] text-stone-400 hover:text-stone-900 transition-colors"
                      >
                        Détail <ChevronRight size={11} />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
