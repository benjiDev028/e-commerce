import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus, Pencil, Trash2, ChevronRight, FolderOpen, Folder,
  ToggleLeft, ToggleRight, Settings2, X, FolderPlus, Ruler,
} from "lucide-react";
import { adminCategoryApi, adminCategoryAttributeApi } from "../../../lib/api/admin.api";
import { cn } from "../../../utils/cn";
import Modal from "../../../components/ui/Modal";
import { SIZE_GUIDE_TEMPLATES, SizeGuideTable } from "../../../components/ui/SizeGuide";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "short", year: "numeric" });
}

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

const isHexColor = (v) => /^#[0-9A-Fa-f]{3,6}$/.test(v);

// ─── Modal catégorie ──────────────────────────────────────────────────────────

function CategoryModal({ initial, categories, defaultParentId, onClose, onSave, isPending }) {
  const isEdit = !!initial;
  const [form, setForm] = useState({
    name:      initial?.name      ?? "",
    parent_id: initial?.parent_id ?? defaultParentId ?? "",
    is_active: initial?.is_active ?? true,
  });

  // Parents disponibles : toutes les catégories (tous niveaux), avec leur chemin
  const byId = Object.fromEntries(categories.map((c) => [c.id, c]));
  const pathOf = (c) => {
    const names = [];
    for (let cur = c, guard = 0; cur && guard < 10; cur = byId[cur.parent_id], guard++) names.unshift(cur.name);
    return names.join(" › ");
  };
  const parents = categories
    .filter((c) => c.id !== initial?.id)
    .map((c) => ({ id: c.id, label: pathOf(c) }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  const title = isEdit ? "Modifier la catégorie" : "Nouvelle catégorie";

  return (
    <Modal title={title} onClose={onClose} size="md">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900 mb-4">{title}</h3>
        <div className="space-y-4">

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Nom</label>
            <input
              autoFocus
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              onKeyDown={(e) => { if (e.key === "Enter" && form.name.trim()) onSave(form); }}
              placeholder="Ex : Mode, Électronique…"
              className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Catégorie parente{" "}
              <span className="text-stone-400 font-normal">— optionnel</span>
            </label>
            <select
              value={form.parent_id}
              onChange={(e) => setForm((p) => ({ ...p, parent_id: e.target.value }))}
              disabled={isEdit}
              className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 bg-white disabled:bg-stone-50 disabled:text-stone-500"
            >
              <option value="">Aucune (catégorie racine)</option>
              {parents.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            {isEdit && <p className="text-xs text-stone-400 mt-1">La catégorie parente ne se modifie pas après création.</p>}
          </div>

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
          <button onClick={onClose} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Modal suppression ────────────────────────────────────────────────────────

function DeleteModal({ category, onConfirm, onCancel, isPending }) {
  return (
    <Modal title="Supprimer la catégorie" onClose={onCancel} size="sm">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900">Supprimer la catégorie</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">
          Supprimer <strong>"{category?.name}"</strong> ? Les produits associés conserveront
          leur catégorie mais elle ne sera plus accessible.
        </p>
        <div className="flex items-center gap-3 mt-5">
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="bg-red-600 hover:bg-red-700 text-white text-xs px-4 py-2 transition-colors disabled:opacity-50"
          >
            {isPending ? "Suppression…" : "Supprimer"}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Modal guide des tailles ──────────────────────────────────────────────────

const EMPTY_GUIDE = { unit: "cm", columns: ["Taille", ""], rows: [["", ""]], notes: "" };
const UNITS = [
  { value: "cm", label: "Centimètres" }, { value: "in", label: "Pouces" },
  { value: "EU", label: "Pointures EU" }, { value: "US", label: "Tailles US" }, { value: "UK", label: "Tailles UK" },
];

function SizeGuideModal({ category, onClose }) {
  const qc = useQueryClient();
  const [guide, setGuide] = useState(() => category.size_guide
    ? JSON.parse(JSON.stringify(category.size_guide))
    : null);
  const [preview, setPreview] = useState(false);

  const { mutate: save, isPending } = useMutation({
    mutationFn: (size_guide) => adminCategoryApi.update(category.id, { size_guide }),
    onSuccess: (_, sizeGuide) => {
      toast.success(sizeGuide ? "Guide des tailles enregistré" : "Guide des tailles supprimé");
      qc.invalidateQueries({ queryKey: ["nav-categories"] });
      onClose();
    },
    onError: (err) => {
      const detail = err.response?.data?.detail;
      toast.error(Array.isArray(detail) ? detail[0]?.msg?.replace(/^Value error, /, "") : detail || "Enregistrement impossible");
    },
  });

  const setCell = (r, c, value) => setGuide((g) => ({ ...g, rows: g.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? value : x)) : row)) }));
  const setColumn = (c, value) => setGuide((g) => ({ ...g, columns: g.columns.map((x, j) => (j === c ? value : x)) }));
  const addColumn = () => setGuide((g) => ({ ...g, columns: [...g.columns, ""], rows: g.rows.map((r) => [...r, ""]) }));
  const removeColumn = (c) => setGuide((g) => ({ ...g, columns: g.columns.filter((_, j) => j !== c), rows: g.rows.map((r) => r.filter((_, j) => j !== c)) }));
  const addRow = () => setGuide((g) => ({ ...g, rows: [...g.rows, g.columns.map(() => "")] }));
  const removeRow = (r) => setGuide((g) => ({ ...g, rows: g.rows.filter((_, i) => i !== r) }));

  const problem = !guide ? null
    : guide.columns.some((c) => !c.trim()) ? "Chaque colonne doit avoir un intitulé."
    : guide.rows.some((r) => !r[0]?.trim()) ? "Chaque ligne doit avoir une taille (1re colonne)."
    : null;

  const input = "border border-stone-200 px-2 py-1.5 text-xs text-stone-900 focus:outline-none focus:border-stone-500 w-full min-w-[70px]";

  return (
    <Modal title={`Guide des tailles — ${category.name}`} onClose={onClose} size="lg">
      <div className="p-6 flex flex-col gap-5 max-h-[80vh] overflow-y-auto">
        <div>
          <h3 className="text-sm font-semibold text-stone-900">Guide des tailles — {category.name}</h3>
          <p className="text-xs text-stone-500 mt-1">
            Affiché sur toutes les fiches produit de cette catégorie (et de ses sous-catégories sans guide propre),
            via le lien « Guide des tailles ». La 1re colonne doit correspondre aux tailles proposées (S, M, L…).
          </p>
        </div>

        {/* Modèles */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-stone-400">Partir d'un modèle :</span>
          {SIZE_GUIDE_TEMPLATES.map((t) => (
            <button key={t.key} type="button"
              onClick={() => (!guide || window.confirm("Remplacer le tableau actuel par ce modèle ?")) && setGuide(JSON.parse(JSON.stringify(t.guide)))}
              className="text-xs border border-stone-200 px-3 py-1.5 text-stone-600 hover:border-stone-400">
              {t.label}
            </button>
          ))}
          {!guide && (
            <button type="button" onClick={() => setGuide(JSON.parse(JSON.stringify(EMPTY_GUIDE)))}
              className="text-xs border border-dashed border-stone-300 px-3 py-1.5 text-stone-500 hover:border-stone-500">
              Tableau vide
            </button>
          )}
        </div>

        {guide && (
          <>
            <div className="flex items-center gap-3">
              <label className="text-xs text-stone-600 flex items-center gap-2">
                Unité
                <select value={guide.unit} onChange={(e) => setGuide((g) => ({ ...g, unit: e.target.value }))}
                  className="border border-stone-200 px-2 py-1.5 text-xs bg-white">
                  {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => setPreview((p) => !p)} className="ml-auto text-xs text-stone-500 hover:text-stone-900 underline">
                {preview ? "Modifier" : "Aperçu côté client"}
              </button>
            </div>

            {preview ? (
              <SizeGuideTable guide={guide} />
            ) : (
              <div className="overflow-x-auto border border-stone-100">
                <table className="text-xs">
                  <thead>
                    <tr className="bg-stone-50">
                      {guide.columns.map((c, j) => (
                        <th key={j} className="p-1.5 align-top">
                          <div className="flex items-center gap-1">
                            <input value={c} onChange={(e) => setColumn(j, e.target.value)}
                              placeholder={j === 0 ? "Taille" : "Mesure"} className={cn(input, "font-medium", j > 0 && "min-w-[130px]")} maxLength={40} />
                            {j > 0 && guide.columns.length > 2 && (
                              <button type="button" onClick={() => removeColumn(j)} title="Supprimer la colonne"
                                className="text-stone-300 hover:text-red-500"><X size={12} /></button>
                            )}
                          </div>
                        </th>
                      ))}
                      <th className="p-1.5">
                        {guide.columns.length < 8 && (
                          <button type="button" onClick={addColumn} className="text-[11px] text-stone-500 hover:text-stone-900 whitespace-nowrap">+ Colonne</button>
                        )}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {guide.rows.map((row, r) => (
                      <tr key={r} className="border-t border-stone-50">
                        {row.map((cell, c) => (
                          <td key={c} className="p-1.5">
                            <input value={cell} onChange={(e) => setCell(r, c, e.target.value)} maxLength={40}
                              placeholder={c === 0 ? "ex. M" : "ex. 96-100"} className={input} />
                          </td>
                        ))}
                        <td className="p-1.5">
                          {guide.rows.length > 1 && (
                            <button type="button" onClick={() => removeRow(r)} title="Supprimer la ligne"
                              className="text-stone-300 hover:text-red-500"><Trash2 size={12} /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {guide.rows.length < 30 && (
                  <button type="button" onClick={addRow} className="m-2 text-[11px] text-stone-500 hover:text-stone-900">+ Ligne</button>
                )}
              </div>
            )}

            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Comment mesurer (optionnel)
              <textarea rows={3} maxLength={1500} value={guide.notes ?? ""}
                onChange={(e) => setGuide((g) => ({ ...g, notes: e.target.value }))}
                placeholder="ex. Tour de poitrine : sous les bras, à l'endroit le plus large…"
                className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-500 resize-none" />
            </label>
          </>
        )}

        {problem && <p className="text-xs text-red-600">{problem}</p>}

        <div className="flex items-center gap-3 pt-1">
          <button type="button" disabled={!guide || !!problem || isPending}
            onClick={() => save({ ...guide, notes: guide.notes?.trim() || null })}
            className="bg-stone-900 text-white text-xs px-5 py-2.5 hover:bg-stone-700 transition-colors disabled:opacity-40">
            Enregistrer
          </button>
          {category.size_guide && (
            <button type="button" disabled={isPending}
              onClick={() => window.confirm("Supprimer le guide des tailles de cette catégorie ?") && save(null)}
              className="text-xs text-red-600 hover:text-red-700">
              Supprimer le guide
            </button>
          )}
          <button type="button" onClick={onClose} className="text-xs text-stone-500 hover:text-stone-900 ml-auto">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Modal attributs ──────────────────────────────────────────────────────────

const ATTR_TYPES = [
  { value: "size",   label: "Taille" },
  { value: "color",  label: "Couleur" },
  { value: "number", label: "Numérique" },
  { value: "other",  label: "Autre" },
];

function AttributeForm({ onSave, isPending, onCancel }) {
  const [form, setForm] = useState({ name: "", type: "size", values: [] });
  const [textInput, setTextInput] = useState("");
  const [colorInput, setColorInput] = useState("#c26840");

  const isColorType = form.type === "color";

  const addTextValue = () => {
    const v = textInput.trim();
    if (!v || form.values.includes(v)) return;
    setForm((p) => ({ ...p, values: [...p.values, v] }));
    setTextInput("");
  };

  const addColorValue = () => {
    if (!colorInput || form.values.includes(colorInput)) return;
    setForm((p) => ({ ...p, values: [...p.values, colorInput] }));
  };

  const removeValue = (v) =>
    setForm((p) => ({ ...p, values: p.values.filter((x) => x !== v) }));

  const valid = form.name.trim() && form.values.length > 0;

  return (
    <div className="border border-stone-200 p-4 space-y-3 bg-stone-50">
      {/* Nom + Type */}
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          placeholder="Nom de l'attribut (ex : Taille)"
          className="flex-1 border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-900 bg-white"
        />
        <select
          value={form.type}
          onChange={(e) => setForm((p) => ({ ...p, type: e.target.value, values: [] }))}
          className="border border-stone-200 px-3 py-2 text-sm text-stone-700 bg-white focus:outline-none focus:border-stone-900"
        >
          {ATTR_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {/* Valeurs existantes */}
      <div className="flex flex-wrap items-center gap-2 min-h-[2rem]">
        {form.values.map((v) =>
          isHexColor(v) ? (
            <span key={v} className="inline-flex items-center gap-1.5 bg-white border border-stone-200 text-stone-700 text-xs px-2 py-1">
              <span style={{ backgroundColor: v }} className="inline-block w-3 h-3 rounded-full border border-stone-300 shrink-0" />
              <span className="font-mono">{v}</span>
              <button type="button" onClick={() => removeValue(v)} className="text-stone-400 hover:text-red-500">
                <X size={10} strokeWidth={2} />
              </button>
            </span>
          ) : (
            <span key={v} className="inline-flex items-center gap-1 bg-white border border-stone-200 text-stone-700 text-xs px-2.5 py-1">
              {v}
              <button type="button" onClick={() => removeValue(v)} className="text-stone-400 hover:text-red-500">
                <X size={10} strokeWidth={2} />
              </button>
            </span>
          )
        )}
      </div>

      {/* Input selon le type */}
      {isColorType ? (
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={colorInput}
            onChange={(e) => setColorInput(e.target.value)}
            className="w-9 h-9 border border-stone-200 cursor-pointer p-0.5 bg-white shrink-0"
          />
          <span className="text-xs text-stone-500 font-mono w-16">{colorInput}</span>
          <button
            type="button"
            onClick={addColorValue}
            disabled={form.values.includes(colorInput)}
            className="text-xs text-stone-500 hover:text-stone-900 px-3 py-1.5 border border-stone-200 hover:border-stone-400 disabled:opacity-40"
          >
            Ajouter cette couleur
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTextValue(); } }}
            placeholder="Ajouter une valeur…"
            className="border border-stone-200 px-2.5 py-1 text-xs text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-900 w-40 bg-white"
          />
          <button
            type="button"
            onClick={addTextValue}
            className="text-xs text-stone-500 hover:text-stone-900 px-2 py-1 border border-stone-200 hover:border-stone-400"
          >
            +
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onSave(form)}
          disabled={!valid || isPending}
          className="text-xs bg-stone-900 text-white px-4 py-1.5 hover:bg-stone-700 transition-colors disabled:opacity-40"
        >
          {isPending ? "Enregistrement…" : "Ajouter"}
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900">
          Annuler
        </button>
      </div>
    </div>
  );
}

function AttributesModal({ category, onClose }) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data: attrs = [], isLoading } = useQuery({
    queryKey: ["admin-cat-attrs", category.id],
    queryFn: () => adminCategoryAttributeApi.getAll(category.id),
    staleTime: 0,
  });

  const createMutation = useMutation({
    mutationFn: (data) => adminCategoryAttributeApi.create(category.id, data),
    onSuccess: () => {
      toast.success("Attribut ajouté");
      qc.invalidateQueries({ queryKey: ["admin-cat-attrs", category.id] });
      qc.invalidateQueries({ queryKey: ["category-attributes", category.id] });
      setShowForm(false);
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Erreur"),
  });

  const deleteMutation = useMutation({
    mutationFn: (attrId) => adminCategoryAttributeApi.delete(attrId),
    onSuccess: () => {
      toast.success("Attribut supprimé");
      qc.invalidateQueries({ queryKey: ["admin-cat-attrs", category.id] });
      qc.invalidateQueries({ queryKey: ["category-attributes", category.id] });
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Erreur"),
  });

  const typeLabel = (type) => ATTR_TYPES.find((t) => t.value === type)?.label ?? type;

  return (
    <Modal title={`Attributs — ${category.name}`} onClose={onClose} size="lg">
      <div className="p-6 space-y-4">
        <p className="text-xs text-stone-400">
          Ces attributs définissent les options de variantes disponibles pour les produits de
          cette catégorie (ex : Taille, Couleur, Pointure…).
        </p>

        {/* Liste des attributs existants */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => <div key={i} className="h-12 bg-stone-50 animate-pulse" />)}
          </div>
        ) : attrs.length === 0 ? (
          <p className="text-xs text-stone-400 italic py-4 text-center">
            Aucun attribut pour cette catégorie.
          </p>
        ) : (
          <div className="space-y-2">
            {attrs.map((attr) => (
              <div key={attr.id} className="flex items-start justify-between gap-3 border border-stone-100 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-medium text-stone-900">{attr.name}</span>
                    <span className="text-[10px] text-stone-400 bg-stone-50 px-1.5 py-0.5 border border-stone-100">
                      {typeLabel(attr.type)}
                    </span>
                  </div>

                  {attr.type === "color" ? (
                    <div className="flex flex-wrap gap-1.5">
                      {attr.values.map((v) =>
                        isHexColor(v) ? (
                          <span key={v} title={v} className="flex items-center gap-1 text-[11px] bg-stone-50 px-2 py-0.5 border border-stone-100 text-stone-500">
                            <span style={{ backgroundColor: v }} className="inline-block w-3 h-3 rounded-full border border-stone-200 shrink-0" />
                            <span className="font-mono">{v}</span>
                          </span>
                        ) : (
                          <span key={v} className="text-[11px] bg-stone-50 text-stone-600 px-2 py-0.5 border border-stone-100">
                            {v}
                          </span>
                        )
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {attr.values.map((v) => (
                        <span key={v} className="text-[11px] bg-stone-50 text-stone-600 px-2 py-0.5 border border-stone-100">
                          {v}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => deleteMutation.mutate(attr.id)}
                  disabled={deleteMutation.isPending}
                  className="text-stone-300 hover:text-red-500 transition-colors shrink-0 mt-0.5"
                >
                  <Trash2 size={13} strokeWidth={1.5} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Formulaire ajout */}
        {showForm ? (
          <AttributeForm
            onSave={(data) => createMutation.mutate(data)}
            isPending={createMutation.isPending}
            onCancel={() => setShowForm(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 text-xs text-stone-500 hover:text-stone-900 border border-dashed border-stone-300 hover:border-stone-500 px-4 py-2.5 w-full justify-center transition-colors"
          >
            <Plus size={12} strokeWidth={1.5} /> Ajouter un attribut
          </button>
        )}

        <div className="pt-2 border-t border-stone-100 flex justify-end">
          <button onClick={onClose} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Fermer
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Row récursif ─────────────────────────────────────────────────────────────

function CategoryRow({ node, depth, onEdit, onDelete, onAttributes, onSizeGuide, onAddSub }) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children?.length > 0;

  return (
    <>
      <tr className={cn("group hover:bg-stone-50 transition-colors", !node.is_active && "opacity-50")}>
        <td className="px-5 py-3.5">
          <div className="flex items-center gap-2" style={{ paddingLeft: depth * 20 }}>
            {hasChildren ? (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="text-stone-400 hover:text-stone-700 transition-colors shrink-0"
              >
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

            {depth > 0 && (
              <span className="text-[10px] text-stone-400">sous-catégorie</span>
            )}

            {/* Bouton rapide : ajouter sous-catégorie (visible au hover) */}
            {depth === 0 && (
              <button
                onClick={(e) => { e.stopPropagation(); onAddSub(node); }}
                title="Ajouter une sous-catégorie"
                className="opacity-0 group-hover:opacity-100 transition-opacity text-stone-300 hover:text-stone-700 ml-0.5"
              >
                <FolderPlus size={12} strokeWidth={1.5} />
              </button>
            )}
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
            <button
              onClick={() => onAttributes(node)}
              className="flex items-center gap-1 text-[10px] text-stone-400 hover:text-stone-700 transition-colors"
            >
              <Settings2 size={11} strokeWidth={1.5} /> Attributs
            </button>
            <button
              onClick={() => onSizeGuide(node)}
              className={cn("flex items-center gap-1 text-[10px] transition-colors",
                node.size_guide ? "text-accent-600 hover:text-accent-700" : "text-stone-400 hover:text-stone-700")}
              title={node.size_guide ? "Guide des tailles défini" : "Ajouter un guide des tailles"}
            >
              <Ruler size={11} strokeWidth={1.5} /> Guide des tailles
            </button>
            <button
              onClick={() => onEdit(node)}
              className="flex items-center gap-1 text-[10px] text-stone-400 hover:text-stone-900 transition-colors"
            >
              <Pencil size={11} strokeWidth={1.5} /> Modifier
            </button>
            <button
              onClick={() => onDelete(node)}
              className="flex items-center gap-1 text-[10px] text-red-400 hover:text-red-600 transition-colors"
            >
              <Trash2 size={11} strokeWidth={1.5} /> Supprimer
            </button>
          </div>
        </td>
      </tr>

      {expanded && hasChildren && node.children.map((child) => (
        <CategoryRow
          key={child.id}
          node={child}
          depth={depth + 1}
          onEdit={onEdit}
          onDelete={onDelete}
          onAttributes={onAttributes}
          onSizeGuide={onSizeGuide}
          onAddSub={onAddSub}
        />
      ))}
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminCategoriesPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState(null);
  // { type: "create"|"edit"|"delete"|"attributes", category?, defaultParentId? }

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: () => adminCategoryApi.getAll(),
    staleTime: 5 * 60 * 1000,
  });

  const flat = Array.isArray(categories) ? categories : Array.isArray(categories?.data) ? categories.data : [];
  const tree = buildTree(flat);

  // ── Mutations ──────────────────────────────────────────────────────────────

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

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => adminCategoryApi.update(id, {
      name:      data.name      || null,
      is_active: data.is_active,
      parent_id: data.parent_id || null,
    }),
    onSuccess: () => {
      toast.success("Catégorie mise à jour");
      qc.invalidateQueries({ queryKey: ["nav-categories"] });
      setModal(null);
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Échec de la mise à jour"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => adminCategoryApi.delete(id),
    onSuccess: () => {
      toast.success("Catégorie supprimée");
      qc.invalidateQueries({ queryKey: ["nav-categories"] });
      setModal(null);
    },
    onError: (err) => toast.error(err?.response?.data?.detail ?? "Échec de la suppression"),
  });

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleSave = (form) => {
    if (modal.type === "create") createMutation.mutate(form);
    if (modal.type === "edit")   updateMutation.mutate({ id: modal.category.id, data: form });
  };

  const handleAddSub = (parentCategory) => {
    setModal({ type: "create", defaultParentId: parentCategory.id });
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">

      {/* ── Modals ──────────────────────────────────────────────────────── */}

      {(modal?.type === "create" || modal?.type === "edit") && (
        <CategoryModal
          initial={modal.type === "edit" ? modal.category : null}
          categories={flat}
          defaultParentId={modal.defaultParentId}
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
      {modal?.type === "size-guide" && (
        <SizeGuideModal category={modal.category} onClose={() => setModal(null)} />
      )}
      {modal?.type === "attributes" && (
        <AttributesModal
          category={modal.category}
          onClose={() => setModal(null)}
        />
      )}

      {/* ── Header ──────────────────────────────────────────────────────── */}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Catégories</h1>
          <p className="text-xs text-stone-400 mt-0.5">
            {flat.length} catégories ·{" "}
            {flat.filter((c) => !c.parent_id).length} racines ·{" "}
            {flat.filter((c) => !!c.parent_id).length} sous-catégories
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

      {/* ── Table ───────────────────────────────────────────────────────── */}

      <div className="bg-white border border-stone-100">
        <table className="table-cards w-full text-sm">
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
                <tr key={i}>
                  <td colSpan={5} className="px-5 py-4">
                    <div className="h-4 bg-stone-100 animate-pulse w-full" />
                  </td>
                </tr>
              ))
            ) : tree.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-sm text-stone-400">
                  Aucune catégorie
                </td>
              </tr>
            ) : tree.map((node) => (
              <CategoryRow
                key={node.id}
                node={node}
                depth={0}
                onEdit={(c) => setModal({ type: "edit", category: c })}
                onDelete={(c) => setModal({ type: "delete", category: c })}
                onAttributes={(c) => setModal({ type: "attributes", category: c })}
                onSizeGuide={(c) => setModal({ type: "size-guide", category: c })}
                onAddSub={handleAddSub}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
