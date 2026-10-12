import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, Package, MoreVertical, CheckCircle, XCircle, Trash2, Store, Pencil } from "lucide-react";
import { adminProductApi, adminCategoryApi } from "../../../lib/api/admin.api";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";
import Modal from "../../../components/ui/Modal";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { apiErrorMessage } from "../../../utils/apiErrors";

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABEL = { ACTIVE: "Actif", INACTIVE: "Inactif", DELETED: "Supprimé" };

function fmt(n) {
  return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "USD" }).format(parseFloat(n));
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "short", year: "numeric" });
}

// ─── Action menu ──────────────────────────────────────────────────────────────

function ActionMenu({ product, onAction, onEdit }) {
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
      setOpenUp(window.innerHeight - rect.bottom < 160);
    }
    setOpen((v) => !v);
  };

  const act = (a) => { setOpen(false); onAction(product, a); };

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
        <div
          role="menu"
          className={cn("absolute right-0 w-44 bg-white border border-stone-100 shadow-lg z-50 py-1",
            openUp ? "bottom-full mb-1" : "top-full mt-1")}
        >
          <button role="menuitem" onClick={() => { setOpen(false); onEdit(product); }} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-stone-700 hover:bg-stone-50">
            <Pencil size={12} strokeWidth={1.5} /> Modifier
          </button>
          <div className="border-t border-stone-100 my-1" />
          {product.status !== "ACTIVE" && (
            <button role="menuitem" onClick={() => act("activate")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-green-700 hover:bg-green-50">
              <CheckCircle size={12} strokeWidth={1.5} /> Activer
            </button>
          )}
          {product.status === "ACTIVE" && (
            <button role="menuitem" onClick={() => act("deactivate")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-amber-700 hover:bg-amber-50">
              <XCircle size={12} strokeWidth={1.5} /> Désactiver
            </button>
          )}
          {product.status !== "DELETED" && (
            <>
              <div className="border-t border-stone-100 my-1" />
              <button role="menuitem" onClick={() => act("delete")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50">
                <Trash2 size={12} strokeWidth={1.5} /> Supprimer
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Status modal (avec raison obligatoire) ───────────────────────────────────

function StatusModal({ action, product, onConfirm, onCancel, isPending }) {
  const [reason, setReason] = useState("");

  const cfg = {
    deactivate: { title: "Désactiver le produit",  status: "INACTIVE", btn: "Désactiver", cls: "bg-amber-600 hover:bg-amber-700", placeholder: "Raison de désactivation…" },
    delete:     { title: "Supprimer le produit",   status: "DELETED",  btn: "Supprimer",  cls: "bg-red-600 hover:bg-red-700",    placeholder: "Raison de suppression…"  },
    activate:   { title: "Activer le produit",     status: "ACTIVE",   btn: "Activer",    cls: "bg-green-600 hover:bg-green-700", placeholder: "Raison de réactivation…" },
  };
  const c = cfg[action]; if (!c) return null;

  return (
    <Modal title={c.title} onClose={onCancel} size="md">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900">{c.title}</h3>
        <p className="text-xs text-stone-500 mt-1 truncate">Produit : <strong>{product?.title}</strong></p>
        <div className="mt-4">
          <label className="block text-xs font-medium text-stone-700 mb-1.5">
            Raison <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={c.placeholder}
            maxLength={500}
            className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 resize-none bg-white"
          />
          <p className="text-[10px] text-stone-400 mt-1 text-right">{reason.length}/500</p>
        </div>
        <div className="flex items-center gap-3 mt-4">
          <button
            onClick={() => onConfirm(c.status, reason)}
            disabled={isPending || reason.trim().length === 0}
            className={cn("text-white text-xs px-4 py-2 transition-colors disabled:opacity-50", c.cls)}
          >
            {isPending ? "En cours…" : c.btn}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminProductsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [search, setSearch]             = useSearchParamState("q", "");
  const [statusFilter, setStatusFilter] = useSearchParamState("status", "all");
  const [categoryFilter, setCategoryFilter] = useSearchParamState("cat", "");
  const [page, setPage]                 = useSearchParamState("page", "1");
  const pageNum = Number(page);
  const [searchInput, setSearchInput]   = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);
  const [modal, setModal] = useState(null); // { type, product }
  const LIMIT = 20;

  // ✅ Catégories pour le filtre
  const { data: catData = [] } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: adminCategoryApi.getAll,
    staleTime: 5 * 60 * 1000,
  });
  const categories = Array.isArray(catData) ? catData : Array.isArray(catData?.data) ? catData.data : [];

  // ✅ Produits
  const { data: rawData, isLoading } = useQuery({
    queryKey: ["admin-products", { status: statusFilter, category_id: categoryFilter, page: pageNum }],
    queryFn: () => adminProductApi.getAll({
      status:      statusFilter !== "all" ? statusFilter : undefined,
      category_id: categoryFilter || undefined,
      page:        pageNum,
      limit:       LIMIT,
    }),
    placeholderData: (prev) => prev,
    retry: 1,
  });

  const products = rawData?.data ?? [];
  const total    = rawData?.total ?? 0;

  // ✅ Mutation statut (reason obligatoire)
  const statusMutation = useMutation({
    mutationFn: ({ id, status, reason }) => adminProductApi.updateStatus(id, status, reason),
    onSuccess: (_, vars) => {
      const labels = { ACTIVE: "activé", INACTIVE: "désactivé", DELETED: "supprimé" };
      toast.success(`Produit ${labels[vars.status] ?? "mis à jour"}`);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      setModal(null);
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Échec de la mise à jour")),
  });

  const handleAction = (product, action) => setModal({ type: action, product });
  const handleEdit = (product) => navigate(`/admin/catalog/products/${product.id}`);

  const handleConfirm = (status, reason) => {
    statusMutation.mutate({ id: modal.product.id, status, reason });
  };

  // Filtre client-side sur la recherche
  const filtered = searchInput
    ? products.filter((p) => p.title.toLowerCase().includes(searchInput.toLowerCase()))
    : products;


  return (
    <div className="space-y-6">

      {modal && (
        <StatusModal
          action={modal.type}
          product={modal.product}
          onConfirm={handleConfirm}
          onCancel={() => setModal(null)}
          isPending={statusMutation.isPending}
        />
      )}

      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Produits</h1>
        <p className="text-xs text-stone-400 mt-0.5">{total} produit{total > 1 ? "s" : ""} — modération du catalogue</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 border border-stone-200 bg-white px-3 py-2 w-56">
          <Search size={13} strokeWidth={1.5} className="text-stone-400 shrink-0" />
          <input type="text" placeholder="Titre du produit…" value={searchInput}
            onChange={(e) => { setSearchInput(e.target.value); setPage("1"); }}
            className="flex-1 text-sm text-stone-900 placeholder-stone-400 outline-none bg-transparent" />
        </div>

        {/* Filtre statut */}
        {["all", "ACTIVE", "INACTIVE", "DELETED"].map((s) => (
          <button key={s} onClick={() => { setStatusFilter(s); setPage("1"); }}
            className={cn("text-xs px-3 py-2 border transition-colors",
              statusFilter === s ? "bg-stone-900 text-white border-stone-900" : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}>
            {s === "all" ? "Tous" : STATUS_LABEL[s]}
          </button>
        ))}

        {/* Filtre catégorie */}
        {categories.length > 0 && (
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage("1"); }}
            className="text-xs border border-stone-200 bg-white px-3 py-2 outline-none focus:border-stone-400 text-stone-600"
          >
            <option value="">Toutes catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <table className="table-cards w-full text-sm">
          <thead>
            <tr className="border-b border-stone-100 bg-stone-50">
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Produit</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Boutique</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Catégorie</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Prix</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Stock</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Statut</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Ajouté le</th>
              <th className="text-right text-xs font-medium text-stone-500 px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {isLoading ? (
              <TableSkeleton rows={5} cols={8} />
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center">
                  <Package size={24} strokeWidth={1.5} className="text-stone-300 mx-auto mb-2" />
                  <p className="text-sm text-stone-400">Aucun produit trouvé</p>
                </td>
              </tr>
            ) : filtered.map((p) => (
              <tr key={p.id} className={cn("hover:bg-stone-50 transition-colors", p.status === "DELETED" && "opacity-40")}>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 bg-stone-100 flex items-center justify-center shrink-0 overflow-hidden">
                      {p.main_image ? (
                        <img src={p.main_image} alt={p.title} className="w-full h-full object-cover" />
                      ) : (
                        <Package size={12} strokeWidth={1.5} className="text-stone-400" />
                      )}
                    </div>
                    <span className="text-xs font-medium text-stone-900 max-w-[160px] truncate">{p.title}</span>
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-stone-500">
                    <Store size={11} strokeWidth={1.5} className="text-stone-400" />
                    #{p.tenant_id}
                  </div>
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-500">{p.category?.name ?? "—"}</td>
                <td className="px-5 py-3.5 text-xs font-medium text-stone-900">{fmt(p.price)}</td>
                <td className="px-5 py-3.5 text-xs text-stone-500">
                  <span className={cn(p.stock === 0 && "text-red-500 font-medium")}>{p.stock}</span>
                </td>
                <td className="px-5 py-3.5">
                  <StatusBadge type="product" status={p.status} />
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-400">{fmtDate(p.created_at)}</td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end">
                    <ActionMenu product={p} onAction={handleAction} onEdit={handleEdit} />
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
              className="text-xs text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors">← Précédent</button>
            <span className="text-xs text-stone-400">Page {pageNum} · {total} produits</span>
            <button onClick={() => setPage(String(pageNum + 1))} disabled={pageNum * LIMIT >= total}
              className="text-xs text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors">Suivant →</button>
          </div>
        )}
      </div>
    </div>
  );
}
