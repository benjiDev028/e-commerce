import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus, Search, Pencil, Trash2, Package, AlertTriangle, X,
} from "lucide-react";
import Modal from "../../../components/ui/Modal";
import { productApi } from "../../../lib/api/product.api";
import { categoryApi } from "../../../lib/api/category.api";
import { tenantApi } from "../../../lib/api/tenant.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import { apiErrorMessage } from "../../../utils/apiErrors";

// ─── Palette statuts produit ─────────────────────────────────────────────────

const PRODUCT_STATUS = {
  ACTIVE:   { label: "Actif",    cls: "bg-green-50 text-green-700" },
  INACTIVE: { label: "Inactif",  cls: "bg-stone-100 text-stone-500" },
};

// ─── Modal confirmation suppression ─────────────────────────────────────────

function DeleteModal({ product, onConfirm, onCancel, isPending }) {
  return (
    <Modal title="Supprimer le produit" onClose={onCancel} size="sm" showClose>
      <div className="p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-red-50 flex items-center justify-center shrink-0">
            <AlertTriangle size={16} strokeWidth={1.5} className="text-red-500" />
          </div>
          <h3 className="text-sm font-medium text-stone-900">Supprimer le produit</h3>
        </div>
        <p className="text-sm text-stone-500 mb-1">
          Vous êtes sur le point de supprimer{" "}
          <span className="font-medium text-stone-900">"{product.title}"</span>.
        </p>
        <p className="text-xs text-stone-400 mb-7">
          Cette action est irréversible. Le produit ne sera plus visible sur la vitrine.
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex-1 bg-red-600 text-white py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isPending && (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            Supprimer
          </button>
          <button
            onClick={onCancel}
            disabled={isPending}
            className="flex-1 border border-stone-200 text-stone-600 py-2.5 text-xs font-medium hover:bg-stone-50 transition-colors disabled:opacity-50"
          >
            Annuler
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardProductsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch]           = useSearchParamState("q", "");
  const [statusFilter, setStatus]     = useSearchParamState("status", "ALL");
  const [categoryFilter, setCategory] = useSearchParamState("cat", "ALL");
  const [toDelete, setToDelete]       = useState(null);
  const [searchInput, setSearchInput] = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);

  // Data
  const { data: tenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    staleTime: 5 * 60 * 1000,
  });

  const { data: productsData, isLoading } = useQuery({
    queryKey: ["my-products"],
    queryFn: () => productApi.getMyProducts({ limit: 100 }),
  });

  const { data: categoriesData } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: categoryApi.getAll,
    staleTime: 10 * 60 * 1000,
  });

  const { mutate: deleteProduct, isPending: deleting } = useMutation({
    mutationFn: (id) => productApi.deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-products"] });
      queryClient.invalidateQueries({ queryKey: ["my-products-count"] });
      toast.success("Produit supprimé");
      setToDelete(null);
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de la suppression"));
    },
  });

  const canAddProduct = tenant?.status === "active";

  // Filtres client-side
  const products = (productsData?.data ?? []).filter((p) => {
    const matchSearch   = p.title.toLowerCase().includes(searchInput.toLowerCase());
    const matchStatus   = statusFilter   === "ALL" || p.status === statusFilter;
    const matchCategory = categoryFilter === "ALL" || p.category.id === categoryFilter;
    return matchSearch && matchStatus && matchCategory;
  });

  const categories = categoriesData ?? [];

  return (
    <>
      {toDelete && (
        <DeleteModal
          product={toDelete}
          onConfirm={() => deleteProduct(toDelete.id)}
          onCancel={() => setToDelete(null)}
          isPending={deleting}
        />
      )}

      <div className="flex flex-col gap-6">

        {/* Titre + CTA */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-light text-stone-900 tracking-wide">Catalogue</h1>
            <p className="text-sm text-stone-400 mt-1">
              {productsData?.total ?? 0} produit{productsData?.total !== 1 ? "s" : ""}
            </p>
          </div>
          <div className="relative group">
            <button
              onClick={() => canAddProduct && navigate(ROUTES.DASHBOARD_PRODUCTS_NEW)}
              disabled={!canAddProduct}
              className="flex items-center gap-2 bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus size={13} strokeWidth={1.5} />
              Ajouter un produit
            </button>
            {!canAddProduct && (
              <div className="absolute right-0 top-full mt-2 w-64 bg-stone-900 text-white text-xs px-3 py-2 hidden group-hover:block z-10">
                Votre boutique doit être active pour ajouter des produits.
              </div>
            )}
          </div>
        </div>

        {/* Filtres */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Recherche */}
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
            <input
              type="text"
              placeholder="Rechercher un produit…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full border border-stone-200 pl-8 pr-4 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 transition-colors bg-white"
            />
          </div>

          {/* Statut */}
          <select
            value={statusFilter}
            onChange={(e) => setStatus(e.target.value)}
            className="border border-stone-200 px-3 py-2 text-sm text-stone-700 focus:outline-none focus:border-stone-400 bg-white"
          >
            <option value="ALL">Tous les statuts</option>
            <option value="ACTIVE">Actifs</option>
            <option value="INACTIVE">Inactifs</option>
          </select>

          {/* Catégorie */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategory(e.target.value)}
            className="border border-stone-200 px-3 py-2 text-sm text-stone-700 focus:outline-none focus:border-stone-400 bg-white"
          >
            <option value="ALL">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          {/* Reset */}
          {(search || statusFilter !== "ALL" || categoryFilter !== "ALL") && (
            <button
              onClick={() => { setSearch(""); setStatus("ALL"); setCategory("ALL"); }}
              className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
            >
              <X size={12} strokeWidth={1.5} /> Réinitialiser
            </button>
          )}
        </div>

        {/* Table */}
        <div className="bg-white border border-stone-100">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Package size={36} strokeWidth={1} className="text-stone-200 mb-4" />
              <p className="text-sm font-medium text-stone-900 mb-1">
                {(productsData?.total ?? 0) === 0
                  ? "Aucun produit pour l'instant"
                  : "Aucun résultat pour ces filtres"}
              </p>
              <p className="text-xs text-stone-400">
                {(productsData?.total ?? 0) === 0
                  ? "Ajoutez votre premier produit pour commencer."
                  : "Modifiez votre recherche ou réinitialisez les filtres."}
              </p>
            </div>
          ) : (
            <table className="table-cards w-full">
              <thead>
                <tr className="border-b border-stone-100">
                  {["Image", "Titre", "Catégorie", "Prix", "Stock", "Statut", ""].map((h) => (
                    <th
                      key={h}
                      className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-5 py-3.5"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const status = PRODUCT_STATUS[p.status] ?? { label: p.status, cls: "bg-stone-100 text-stone-500" };
                  return (
                    <tr
                      key={p.id}
                      className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors"
                    >
                      {/* Image */}
                      <td className="px-5 py-3">
                        <div className="w-10 h-10 bg-stone-100 shrink-0 overflow-hidden">
                          {p.main_image ? (
                            <img src={p.main_image} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Package size={14} strokeWidth={1} className="text-stone-300" />
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Titre */}
                      <td className="px-5 py-3">
                        <span
                          className="text-sm text-stone-900 font-medium cursor-pointer hover:underline underline-offset-2"
                          onClick={() => navigate(ROUTES.DASHBOARD_PRODUCT_EDIT(p.id))}
                        >
                          {p.title.length > 40 ? p.title.slice(0, 40) + "…" : p.title}
                        </span>
                      </td>

                      {/* Catégorie */}
                      <td className="px-5 py-3 text-xs text-stone-500">
                        {p.category.name}
                      </td>

                      {/* Prix */}
                      <td className="px-5 py-3 text-sm text-stone-700">
                        {formatPrice(Number(p.price), p.currency)}
                      </td>

                      {/* Stock */}
                      <td className="px-5 py-3">
                        <span className={cn("text-sm font-medium", p.stock === 0 ? "text-red-500" : "text-stone-700")}>
                          {p.stock}
                        </span>
                      </td>

                      {/* Statut */}
                      <td className="px-5 py-3">
                        <span className={cn("text-xs px-2 py-0.5 font-medium", status.cls)}>
                          {status.label}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 justify-end">
                          <button
                            onClick={() => navigate(ROUTES.DASHBOARD_PRODUCT_EDIT(p.id))}
                            className="text-stone-400 hover:text-stone-900 transition-colors"
                            title="Modifier"
                          >
                            <Pencil size={14} strokeWidth={1.5} />
                          </button>
                          <button
                            onClick={() => setToDelete(p)}
                            className="text-stone-400 hover:text-red-500 transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

      </div>
    </>
  );
}
