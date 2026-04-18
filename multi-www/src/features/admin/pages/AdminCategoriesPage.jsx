import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, ChevronRight, FolderOpen, Folder, ToggleLeft, ToggleRight } from "lucide-react";
import { adminCategoryApi } from "../../../lib/api/admin.api";
import { cn } from "../../../utils/cn";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "short", year: "numeric" });
}

// Construit l'arbre parent→enfants
function buildTree(cats) {
  const map = {};
  const roots = [];
  cats.forEach((c) => (map[c.id] = { ...c, children: [] }));
  cats.forEach((c) => {
    if (c.parent_id && map[c.parent_id]) map[c.parent_id].children.push(map[c.id]);
    else roots.push(map[c.id]);
  });
  return roots;
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function CategoryModal({ initial, categories, onClose, onSave, isPending }) {
  const isEdit = !!initial;
  const [form, setForm] = useState({
    name:      initial?.name      ?? "",
    parent_id: initial?.parent_id ?? "",
    is_active: initial?.is_active ?? true,
  });

  const roots = categories.filter((c) => !c.parent_id && c.id !== initial?.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white w-full max-w-md mx-4 p-6 shadow-xl">
        <h3 className="text-sm font-semibold text-stone-900 mb-4">
          {isEdit ? "Modifier la catégorie" : "Nouvelle catégorie"}
        </h3>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Nom</label>
            <input
              autoFocus
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ex : Mode, Électronique…"
              className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 bg-white"
            />
          </div>
          {!isEdit && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Catégorie parente <span className="text-stone-400 font-normal">— optionnel</span>
              </label>
              <select
                value={form.parent_id}
                onChange={(e) => setForm((p) => ({ ...p, parent_id: e.target.value }))}
                className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 bg-white"
              >
                <option value="">Aucune (catégorie racine)</option>
                {roots.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
          {isEdit && (
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-stone-700">Statut</label>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, is_active: !p.is_active }))}
                className={cn("flex items-center gap-2 text-xs transition-colors",
                  form.is_active ? "text-green-600" : "text-stone-400")}
              >
                {form.is_active
                  ? <><ToggleRight size={20} strokeWidth={1.5} /> Active</>
                  : <><ToggleLeft  size={20} strokeWidth={1.5} /> Inactive</>
                }
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 mt-5 pt-4 border-t border-stone-100">
          <button
            onClick={() => onSave(form)}
            disabled={isPending || !form.name.trim()}
            className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-700 transition-colors disabled:opacity-50"
          >
            {isPending ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer"}
          </button>
          <button onClick={onClose} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </div>
  );
}

function DeleteModal({ category, onConfirm, onCancel, isPending }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white w-full max-w-sm mx-4 p-6 shadow-xl">
        <h3 className="text-sm font-semibold text-stone-900">Supprimer la catégorie</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">
          Supprimer <strong>"{category?.name}"</strong> ? Les produits associés conserveront leur catégorie mais elle ne sera plus accessible.
        </p>
        <div className="flex items-center gap-3 mt-5">
          <button onClick={onConfirm} disabled={isPending}
            className="bg-red-600 hover:bg-red-700 text-white text-xs px-4 py-2 transition-colors disabled:opacity-50">
            {isPending ? "Suppression…" : "Supprimer"}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </div>
  );
}

// ─── Row récursif ─────────────────────────────────────────────────────────────

function CategoryRow({ node, depth, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children?.length > 0;

  return (
    <>
      <tr className={cn("hover:bg-stone-50 transition-colors", !node.is_active && "opacity-50")}>
        <td className="px-5 py-3.5">
          <div className="flex items-center gap-2" style={{ paddingLeft: depth * 20 }}>
            {hasChildren ? (
              <button onClick={() => setExpanded((v) => !v)} className="text-stone-400 hover:text-stone-700 transition-colors shrink-0">
                {expanded
                  ? <FolderOpen size={14} strokeWidth={1.5} className="text-amber-500" />
                  : <Folder     size={14} strokeWidth={1.5} className="text-amber-500" />
                }
              </button>
            ) : (
              <ChevronRight size={14} strokeWidth={1.5} className="text-stone-300 shrink-0" />
            )}
            <span className={cn("text-xs font-medium", depth === 0 ? "text-stone-900" : "text-stone-700")}>
              {node.name}
            </span>
            {depth > 0 && <span className="text-[10px] text-stone-400">sous-catégorie</span>}
          </div>
        </td>
        <td className="px-5 py-3.5">
          <span className={cn("text-[10px] font-medium px-2 py-0.5",
            node.is_active ? "bg-green-50 text-green-700" : "bg-stone-100 text-stone-500")}>
            {node.is_active ? "Active" : "Inactive"}
          </span>
        </td>
        <td className="px-5 py-3.5 text-xs text-stone-400">{fmtDate(node.created_at)}</td>
        <td className="px-5 py-3.5 text-xs text-stone-400 font-mono text-[10px]">{node.id.slice(0, 8)}…</td>
        <td className="px-5 py-3.5">
          <div className="flex items-center justify-end gap-3">
            <button onClick={() => onEdit(node)}
              className="flex items-center gap-1 text-[10px] text-stone-400 hover:text-stone-900 transition-colors">
              <Pencil size={11} strokeWidth={1.5} /> Modifier
            </button>
            <button onClick={() => onDelete(node)}
              className="flex items-center gap-1 text-[10px] text-red-400 hover:text-red-600 transition-colors">
              <Trash2 size={11} strokeWidth={1.5} /> Supprimer
            </button>
          </div>
        </td>
      </tr>
      {expanded && hasChildren && node.children.map((child) => (
        <CategoryRow key={child.id} node={child} depth={depth + 1} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminCategoriesPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState(null); // { type: "create"|"edit"|"delete", category? }

  // ✅ Vraie API — GET /v1/categories
  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: () => adminCategoryApi.getAll(),
    staleTime: 5 * 60 * 1000,
  });

  const flat = Array.isArray(categories) ? categories : categories.data ?? [];
  const tree = buildTree(flat);

  // ✅ Créer
  const createMutation = useMutation({
    mutationFn: (data) => adminCategoryApi.create({
      name:      data.name,
      parent_id: data.parent_id || null,
      is_active: data.is_active,
    }),
    onSuccess: () => {
      toast.success("Catégorie créée");
      qc.invalidateQueries({ queryKey: ["nav-categories"] });
      setModal(null);
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Échec de la création"),
  });

  // ✅ Modifier
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => adminCategoryApi.update(id, {
      name:      data.name      || null,
      is_active: data.is_active,
    }),
    onSuccess: () => {
      toast.success("Catégorie mise à jour");
      qc.invalidateQueries({ queryKey: ["nav-categories"] });
      setModal(null);
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Échec de la mise à jour"),
  });

  // ✅ Supprimer
  const deleteMutation = useMutation({
    mutationFn: (id) => adminCategoryApi.delete(id),
    onSuccess: () => {
      toast.success("Catégorie supprimée");
      qc.invalidateQueries({ queryKey: ["nav-categories"] });
      setModal(null);
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Échec de la suppression"),
  });

  const handleSave = (form) => {
    if (modal.type === "create") createMutation.mutate(form);
    if (modal.type === "edit")   updateMutation.mutate({ id: modal.category.id, data: form });
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">

      {/* Modals */}
      {(modal?.type === "create" || modal?.type === "edit") && (
        <CategoryModal
          initial={modal.type === "edit" ? modal.category : null}
          categories={flat}
          onClose={() => setModal(null)}
          onSave={handleSave}
          isPending={isSaving}
        />
      )}
      {modal?.type === "delete" && (
        <DeleteModal
          category={modal.category}
          onConfirm={() => deleteMutation.mutate(modal.category.id)}
          onCancel={() => setModal(null)}
          isPending={deleteMutation.isPending}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Catégories</h1>
          <p className="text-xs text-stone-400 mt-0.5">
            {flat.length} catégories · {flat.filter((c) => !c.parent_id).length} racines · {flat.filter((c) => !!c.parent_id).length} sous-catégories
          </p>
        </div>
        <button
          onClick={() => setModal({ type: "create" })}
          className="flex items-center gap-2 bg-stone-900 text-white text-xs px-4 py-2.5 hover:bg-stone-700 transition-colors"
        >
          <Plus size={13} strokeWidth={1.5} />
          Nouvelle catégorie
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-100 bg-stone-50">
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Nom</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Statut</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Créée le</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">ID</th>
              <th className="text-right text-xs font-medium text-stone-500 px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}><td colSpan={5} className="px-5 py-4"><div className="h-4 bg-stone-100 animate-pulse w-full" /></td></tr>
              ))
            ) : tree.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-stone-400">Aucune catégorie</td></tr>
            ) : tree.map((node) => (
              <CategoryRow
                key={node.id}
                node={node}
                depth={0}
                onEdit={(c) => setModal({ type: "edit", category: c })}
                onDelete={(c) => setModal({ type: "delete", category: c })}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
