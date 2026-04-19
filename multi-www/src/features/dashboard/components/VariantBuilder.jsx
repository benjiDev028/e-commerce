import { useState } from "react";
import { Plus, X, RefreshCw } from "lucide-react";
import { cn } from "../../../utils/cn";

const ATTR_TYPES = [
  { value: "size",   label: "Taille" },
  { value: "color",  label: "Couleur" },
  { value: "number", label: "Numérique" },
  { value: "other",  label: "Autre" },
];

// Produit cartésien de toutes les valeurs d'attributs
function cartesian(attrs) {
  if (!attrs.length) return [];
  return attrs.reduce(
    (acc, attr) =>
      acc.flatMap((combo) =>
        attr.values.map((val) => ({ ...combo, [attr.name]: val }))
      ),
    [{}]
  );
}

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

// ─── Ligne attribut ───────────────────────────────────────────────────────────

function AttributeRow({ attr, onChange, onRemove }) {
  const [input, setInput] = useState("");

  const addValue = () => {
    const v = input.trim();
    if (!v || attr.values.includes(v)) return;
    onChange({ ...attr, values: [...attr.values, v] });
    setInput("");
  };

  const removeValue = (val) =>
    onChange({ ...attr, values: attr.values.filter((v) => v !== val) });

  return (
    <div className="border border-stone-200 p-4 space-y-3">
      <div className="flex items-center gap-3">
        <input
          type="text"
          value={attr.name}
          onChange={(e) => onChange({ ...attr, name: e.target.value })}
          placeholder="Nom de l'attribut (ex: Taille)"
          className="flex-1 border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500"
        />
        <select
          value={attr.type}
          onChange={(e) => onChange({ ...attr, type: e.target.value })}
          className="border border-stone-200 px-3 py-2 text-sm text-stone-700 bg-white focus:outline-none focus:border-stone-500"
        >
          {ATTR_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 text-stone-400 hover:text-red-500 transition-colors"
        >
          <X size={14} strokeWidth={1.5} />
        </button>
      </div>

      {/* Valeurs */}
      <div className="flex flex-wrap items-center gap-2">
        {attr.values.map((val) => (
          <span
            key={val}
            className="inline-flex items-center gap-1.5 bg-stone-100 text-stone-700 text-xs px-2.5 py-1"
          >
            {val}
            <button
              type="button"
              onClick={() => removeValue(val)}
              className="text-stone-400 hover:text-red-500 transition-colors"
            >
              <X size={10} strokeWidth={2} />
            </button>
          </span>
        ))}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addValue(); } }}
            placeholder="Ajouter une valeur…"
            className="border border-stone-200 px-2.5 py-1 text-xs text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 w-36"
          />
          <button
            type="button"
            onClick={addValue}
            className="text-xs text-stone-500 hover:text-stone-900 transition-colors px-2 py-1 border border-stone-200 hover:border-stone-400"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────

export default function VariantBuilder({ attributes, variants, onChange }) {
  const setAttributes = (next) => {
    const newAttrs = typeof next === "function" ? next(attributes) : next;
    onChange({ attributes: newAttrs, variants });
  };

  const setVariants = (next) => {
    const newVars = typeof next === "function" ? next(variants) : next;
    onChange({ attributes, variants: newVars });
  };

  const addAttribute = () => {
    setAttributes((prev) => [
      ...prev,
      { id: uid(), name: "", type: "size", values: [] },
    ]);
  };

  const updateAttribute = (id, updated) => {
    setAttributes((prev) => prev.map((a) => (a.id === id ? updated : a)));
  };

  const removeAttribute = (id) => {
    setAttributes((prev) => prev.filter((a) => a.id !== id));
  };

  const generateVariants = () => {
    const valid = attributes.filter((a) => a.name.trim() && a.values.length > 0);
    if (!valid.length) return;
    const combos = cartesian(valid);
    setVariants(
      combos.map((attrs) => {
        // Conserver stock/prix si la variante existait déjà
        const existing = variants.find((v) =>
          valid.every((a) => v.attrs?.[a.name] === attrs[a.name])
        );
        return {
          id: existing?.id ?? uid(),
          attrs,
          stock: existing?.stock ?? 0,
          price: existing?.price ?? null,
        };
      })
    );
  };

  const updateVariant = (id, field, value) => {
    setVariants((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [field]: value } : v))
    );
  };

  const attrNames = attributes
    .filter((a) => a.name.trim() && a.values.length > 0)
    .map((a) => a.name);
  const totalCombos = attributes
    .filter((a) => a.name.trim() && a.values.length > 0)
    .reduce((acc, a) => acc * a.values.length, 1);

  return (
    <div className="space-y-4">
      {/* Attributs */}
      <div className="space-y-3">
        {attributes.map((attr) => (
          <AttributeRow
            key={attr.id}
            attr={attr}
            onChange={(updated) => updateAttribute(attr.id, updated)}
            onRemove={() => removeAttribute(attr.id)}
          />
        ))}
        <button
          type="button"
          onClick={addAttribute}
          className="flex items-center gap-2 text-xs text-stone-500 hover:text-stone-900 border border-dashed border-stone-300 hover:border-stone-500 px-4 py-2.5 w-full justify-center transition-colors"
        >
          <Plus size={12} strokeWidth={1.5} /> Ajouter un attribut
        </button>
      </div>

      {/* Générer */}
      {attributes.some((a) => a.name.trim() && a.values.length > 0) && (
        <button
          type="button"
          onClick={generateVariants}
          className="flex items-center gap-2 text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 px-4 py-2 transition-colors"
        >
          <RefreshCw size={12} strokeWidth={1.5} />
          Générer {totalCombos > 1 ? `les ${totalCombos} variantes` : "la variante"}
        </button>
      )}

      {/* Table variantes */}
      {variants.length > 0 && (
        <div className="border border-stone-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {attrNames.map((n) => (
                  <th key={n} className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">
                    {n}
                  </th>
                ))}
                <th className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">Stock *</th>
                <th className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">
                  Prix spécifique
                  <span className="text-stone-400 font-normal"> (optionnel)</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {variants.map((v) => (
                <tr key={v.id} className={cn("hover:bg-stone-50/50", v.stock === 0 && "opacity-60")}>
                  {attrNames.map((n) => (
                    <td key={n} className="px-4 py-2.5 text-xs font-medium text-stone-700">
                      {v.attrs[n]}
                    </td>
                  ))}
                  <td className="px-4 py-2.5">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={v.stock}
                      onChange={(e) => updateVariant(v.id, "stock", Number(e.target.value))}
                      className="w-20 border border-stone-200 px-2 py-1 text-xs text-stone-900 focus:outline-none focus:border-stone-500"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={v.price ?? ""}
                      onChange={(e) =>
                        updateVariant(v.id, "price", e.target.value ? Number(e.target.value) : null)
                      }
                      placeholder="Prix de base"
                      className="w-28 border border-stone-200 px-2 py-1 text-xs text-stone-900 placeholder-stone-300 focus:outline-none focus:border-stone-500"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
