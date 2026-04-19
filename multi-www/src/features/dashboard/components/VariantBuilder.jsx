import { RefreshCw } from "lucide-react";
import { cn } from "../../../utils/cn";

// Produit cartésien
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

// ─── Mode libre (admin-only, non utilisé par l'owner) ─────────────────────────
// Conservé pour compatibilité future, non exposé dans l'UI owner.

// ─── Composant principal ──────────────────────────────────────────────────────
// locked=true  → attributs définis par l'admin (lecture seule), owner remplit stock/prix
// locked=false → mode libre (owner définit ses propres attributs)

export default function VariantBuilder({ attributes, variants, onChange, locked = false }) {
  const setVariants = (next) => {
    const newVars = typeof next === "function" ? next(variants) : next;
    onChange({ attributes, variants: newVars });
  };

  const generateVariants = () => {
    const valid = attributes.filter((a) => a.name && a.values?.length > 0);
    if (!valid.length) return;
    const combos = cartesian(valid);
    setVariants(
      combos.map((attrs) => {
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

  const validAttrs = attributes.filter((a) => a.name && a.values?.length > 0);
  const attrNames  = validAttrs.map((a) => a.name);
  const totalCombos = validAttrs.reduce((acc, a) => acc * a.values.length, 1);

  if (!locked && attributes.length === 0) {
    return (
      <p className="text-xs text-stone-400 italic">
        Aucun attribut de variante défini pour cette catégorie.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* ── Résumé attributs (locked) ───────────────────────────────────── */}
      {locked && validAttrs.length > 0 && (
        <div className="bg-stone-50 border border-stone-100 px-4 py-3 space-y-1.5">
          <p className="text-[11px] uppercase tracking-widest text-stone-400 font-medium mb-2">
            Attributs définis par l'administrateur
          </p>
          {validAttrs.map((attr) => (
            <div key={attr.name} className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-stone-700 min-w-[80px]">
                {attr.name}
              </span>
              <div className="flex flex-wrap gap-1">
                {attr.values.map((v) => (
                  <span
                    key={v}
                    className="text-[11px] bg-white border border-stone-200 text-stone-600 px-2 py-0.5"
                  >
                    {v}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Bouton générer ──────────────────────────────────────────────── */}
      {validAttrs.length > 0 && (
        <button
          type="button"
          onClick={generateVariants}
          className="flex items-center gap-2 text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 px-4 py-2 transition-colors"
        >
          <RefreshCw size={12} strokeWidth={1.5} />
          Générer {totalCombos > 1 ? `les ${totalCombos} variantes` : "la variante"}
        </button>
      )}

      {/* ── Table variantes ─────────────────────────────────────────────── */}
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
