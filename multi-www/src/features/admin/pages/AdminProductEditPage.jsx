import { useState, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Package,
  Trash2,
  Upload,
  Loader2,
} from "lucide-react";
import { adminProductApi, adminCategoryApi } from "../../../lib/api/admin.api";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";

const STATUS_OPTIONS = [
  { value: "ACTIVE",   label: "Actif" },
  { value: "INACTIVE", label: "Inactif" },
  { value: "DELETED",  label: "Supprimé" },
];

function fmt(n) {
  return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(parseFloat(n));
}

// ─── Image card ───────────────────────────────────────────────────────────────

function ImageCard({ image, productId, onDeleted }) {
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => adminProductApi.deleteImage(productId, image.id),
    onSuccess: () => {
      toast.success("Image supprimée");
      qc.invalidateQueries({ queryKey: ["admin-product", productId] });
      onDeleted?.();
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Erreur suppression image"),
  });

  return (
    <div className="relative group border border-stone-200 overflow-hidden bg-stone-50">
      <img
        src={image.url}
        alt={`image ${image.sort_order}`}
        className="w-full h-32 object-cover"
      />
      {image.sort_order === 1 && (
        <span className="absolute top-1.5 left-1.5 text-[10px] bg-stone-900 text-white px-1.5 py-0.5">
          Principale
        </span>
      )}
      <button
        onClick={() => del.mutate()}
        disabled={del.isPending}
        className="absolute top-1.5 right-1.5 p-1 bg-white border border-stone-200 text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50"
      >
        {del.isPending ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
      </button>
    </div>
  );
}

// ─── Upload zone ──────────────────────────────────────────────────────────────

function UploadZone({ productId, currentCount }) {
  const qc = useQueryClient();
  const inputRef = useRef(null);
  const remaining = 4 - currentCount;

  const upload = useMutation({
    mutationFn: (files) => {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      return adminProductApi.uploadImages(productId, fd);
    },
    onSuccess: (data) => {
      toast.success(`${data.length} image${data.length > 1 ? "s" : ""} ajoutée${data.length > 1 ? "s" : ""}`);
      qc.invalidateQueries({ queryKey: ["admin-product", productId] });
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Erreur upload"),
  });

  const handleFiles = (files) => {
    const arr = Array.from(files).slice(0, remaining);
    if (arr.length === 0) return;
    upload.mutate(arr);
  };

  if (remaining <= 0) return null;

  return (
    <button
      onClick={() => inputRef.current?.click()}
      disabled={upload.isPending}
      className="border-2 border-dashed border-stone-200 hover:border-stone-400 transition-colors h-32 flex flex-col items-center justify-center gap-1.5 text-stone-400 hover:text-stone-600 disabled:opacity-50"
    >
      {upload.isPending ? (
        <Loader2 size={20} className="animate-spin" />
      ) : (
        <>
          <Upload size={20} strokeWidth={1.5} />
          <span className="text-xs">Ajouter ({remaining} restante{remaining > 1 ? "s" : ""})</span>
        </>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
    </button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminProductEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ["admin-product", id],
    queryFn: () => adminProductApi.getById(id),
    retry: 1,
  });

  const { data: catData = [] } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: adminCategoryApi.getAll,
    staleTime: 5 * 60 * 1000,
  });
  const categories = Array.isArray(catData) ? catData : Array.isArray(catData?.data) ? catData.data : [];

  // Form state — initialisé quand product est chargé
  const [form, setForm] = useState(null);

  // Synchro form dès le chargement initial
  if (product && form === null) {
    setForm({
      title:       product.title,
      description: product.description ?? "",
      price:       product.price,
      stock:       product.stock,
      status:      product.status,
      category_id: product.category_id,
    });
  }

  const updateMutation = useMutation({
    mutationFn: (data) => adminProductApi.update(id, data),
    onSuccess: (updated) => {
      toast.success("Produit mis à jour");
      qc.setQueryData(["admin-product", id], updated);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Erreur mise à jour"),
  });

  const handleSave = (e) => {
    e.preventDefault();
    if (!form) return;
    updateMutation.mutate({
      title:       form.title.trim() || undefined,
      description: form.description || null,
      price:       parseFloat(form.price),
      stock:       parseInt(form.stock, 10),
      status:      form.status,
      category_id: form.category_id,
    });
  };

  const set = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  // ── Loading / error ──
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={20} className="animate-spin text-stone-400" />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="text-center py-20">
        <Package size={24} className="text-stone-300 mx-auto mb-2" />
        <p className="text-sm text-stone-400">Produit introuvable</p>
        <Link to="/admin/catalog/products" className="text-xs text-stone-500 underline mt-3 inline-block">
          ← Retour aux produits
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => navigate("/admin/catalog/products")}
          className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
        >
          <ArrowLeft size={13} strokeWidth={1.5} />
          Produits
        </button>
        <span className="text-stone-200">/</span>
        <span className="text-xs text-stone-600 truncate max-w-xs">{product.title}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Modifier le produit</h1>
          <p className="text-xs text-stone-400 mt-0.5 font-mono">{product.id}</p>
        </div>
        <StatusBadge type="product" status={product.status} />
      </div>

      {/* Images */}
      <section className="bg-white border border-stone-100 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-stone-900">Images</h2>
        <div className="grid grid-cols-4 gap-2">
          {product.images.map((img) => (
            <ImageCard
              key={img.id}
              image={img}
              productId={id}
            />
          ))}
          <UploadZone productId={id} currentCount={product.images.length} />
        </div>
        <p className="text-[10px] text-stone-400">
          {product.images.length}/4 image{product.images.length > 1 ? "s" : ""} — la première est l'image principale
        </p>
      </section>

      {/* Form */}
      {form && (
        <form onSubmit={handleSave} className="bg-white border border-stone-100 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-stone-900">Informations</h2>

          {/* Titre */}
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Titre</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={200}
              required
              className="w-full border border-stone-200 text-sm px-3 py-2 outline-none focus:border-stone-900 bg-white"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Description</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className="w-full border border-stone-200 text-sm px-3 py-2 outline-none focus:border-stone-900 resize-none bg-white"
            />
          </div>

          {/* Prix + Stock */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Prix (CAD)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
                required
                className="w-full border border-stone-200 text-sm px-3 py-2 outline-none focus:border-stone-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Stock</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(e) => set("stock", e.target.value)}
                required
                className="w-full border border-stone-200 text-sm px-3 py-2 outline-none focus:border-stone-900 bg-white"
              />
            </div>
          </div>

          {/* Catégorie + Statut */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Catégorie</label>
              <select
                value={form.category_id}
                onChange={(e) => set("category_id", e.target.value)}
                className="w-full border border-stone-200 text-sm px-3 py-2 outline-none focus:border-stone-900 bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Statut</label>
              <select
                value={form.status}
                onChange={(e) => set("status", e.target.value)}
                className="w-full border border-stone-200 text-sm px-3 py-2 outline-none focus:border-stone-900 bg-white"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={() => navigate("/admin/catalog/products")}
              className="text-xs text-stone-400 hover:text-stone-900 transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="bg-stone-900 text-white text-xs px-5 py-2 hover:bg-stone-700 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {updateMutation.isPending && <Loader2 size={12} className="animate-spin" />}
              Enregistrer
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
