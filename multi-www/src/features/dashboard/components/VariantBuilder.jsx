import { RefreshCw, Check } from "lucide-react";
import { cn } from "../../../utils/cn";
import { swatchFor } from "../../../utils/colors";

// Produit cartésien des valeurs sélectionnées
function cartesian(attrs) {
  if (!attrs.length) return [];
  return attrs.reduce(
    (acc, attr) => acc.flatMap((combo) => attr.values.map((val) => ({ ...combo, [attr.name]: val }))),
    [{}]
  );
}

function uid() {
  return `new-${Math.random().toString(36).slice(2, 9)}`;
}

const sameCombo = (a, b, names) => names.every((n) => a?.[n] === b?.[n]);

/**
 * Variantes d'un produit (modèle Shopify) :
 * - options : celles de la catégorie (définies par l'admin) ; le vendeur COCHE
 *   les valeurs qu'il propose et, pour une couleur, choisit sa vraie teinte ;
 * - variantes : une par combinaison, avec stock, prix spécifique et référence.
 *
 * categoryAttributes : options de la catégorie (toutes les valeurs permises)
 * attributes         : options du produit (valeurs cochées + teintes)
 */
export default function VariantBuilder({ categoryAttributes = [], attributes, variants, onChange }) {
  // Options affichées : celles de la catégorie ; à défaut celles du produit (ancien produit)
  const options = categoryAttributes.length > 0 ? categoryAttributes : attributes;
  const productAttr = (name) => attributes.find((a) => a.name === name);
  const selectedValues = (name) => productAttr(name)?.values ?? [];

  const emit = (nextAttributes, nextVariants = variants) => onChange({ attributes: nextAttributes, variants: nextVariants });

  const toggleValue = (option, value) => {
    const current = selectedValues(option.name);
    const values = current.includes(value)
      ? current.filter((v) => v !== value)
      : option.values.filter((v) => [...current, value].includes(v)); // garde l'ordre de la catégorie
    const existing = productAttr(option.name);
    const updated = { name: option.name, type: option.type, values, ...(existing?.swatches && { swatches: existing.swatches }) };
    const others = attributes.filter((a) => a.name !== option.name);
    const next = options
      .map((o) => (o.name === option.name ? updated : others.find((a) => a.name === o.name)))
      .filter((a) => a && a.values.length > 0);
    emit(next);
  };

  const setSwatch = (option, value, hex) => {
    emit(attributes.map((a) => (a.name === option.name ? { ...a, swatches: { ...(a.swatches ?? {}), [value]: hex } } : a)));
  };

  const generateVariants = () => {
    const valid = attributes.filter((a) => a.values?.length > 0);
    if (!valid.length) return;
    const names = valid.map((a) => a.name);
    emit(
      attributes,
      cartesian(valid).map((attrs) => {
        // Combinaison déjà saisie : on garde son id (mise à jour sur place), stock, prix, référence
        const existing = variants.find((v) => sameCombo(v.attrs, attrs, names));
        return {
          id: existing?.id ?? uid(),
          attrs,
          stock: existing?.stock ?? 0,
          price: existing?.price ?? null,
          sku: existing?.sku ?? "",
        };
      })
    );
  };

  const updateVariant = (id, field, value) => {
    emit(attributes, variants.map((v) => (v.id === id ? { ...v, [field]: value } : v)));
  };

  const validAttrs = attributes.filter((a) => a.values?.length > 0);
  const attrNames = validAttrs.map((a) => a.name);
  const totalCombos = validAttrs.reduce((acc, a) => acc * a.values.length, 1);
  const outdated =
    variants.length > 0 &&
    (variants.length !== totalCombos || variants.some((v) => attrNames.some((n) => !productAttr(n)?.values.includes(v.attrs?.[n]))));

  if (options.length === 0) {
    return <p className="text-xs text-stone-400 italic">Aucune option de variante n'est définie pour cette catégorie.</p>;
  }

  return (
    <div className="space-y-5">
      {/* ── Options : valeurs à cocher ─────────────────────────────────── */}
      <div className="space-y-4">
        {options.map((option) => {
          const selected = selectedValues(option.name);
          const isColor = option.type === "color";
          return (
            <div key={option.name}>
              <p className="text-xs font-medium text-stone-700 mb-2">
                {option.name}
                <span className="text-stone-400 font-normal"> · cochez les valeurs que vous proposez</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {option.values.map((value) => {
                  const on = selected.includes(value);
                  const hex = isColor ? swatchFor(productAttr(option.name), value) : null;
                  return (
                    <div key={value} className={cn("flex items-center border transition-colors",
                      on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 text-stone-600 hover:border-stone-400")}>
                      <button type="button" onClick={() => toggleValue(option, value)}
                        aria-pressed={on} className="flex items-center gap-1.5 text-xs px-3 py-1.5">
                        {on ? <Check size={11} strokeWidth={2.5} /> : null}
                        {isColor && <span className="w-3 h-3 rounded-full border border-white/40" style={{ background: hex ?? "#d6d3d1" }} />}
                        {value}
                      </button>
                      {isColor && on && (
                        <label title={`Teinte exacte de « ${value} »`}
                          className="relative w-6 h-full flex items-center justify-center border-l border-white/20 cursor-pointer">
                          <span className="text-[10px]">🎨</span>
                          <input type="color" value={hex ?? "#cccccc"}
                            onChange={(e) => setSwatch(option, value, e.target.value.toUpperCase())}
                            className="absolute inset-0 opacity-0 cursor-pointer" aria-label={`Teinte de ${value}`} />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Génération ─────────────────────────────────────────────────── */}
      {validAttrs.length > 0 && (
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={generateVariants}
            className="flex items-center gap-2 text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 px-4 py-2 transition-colors">
            <RefreshCw size={12} strokeWidth={1.5} />
            {variants.length ? "Mettre à jour" : "Générer"} {totalCombos > 1 ? `les ${totalCombos} variantes` : "la variante"}
          </button>
          {outdated && (
            <span className="text-xs text-amber-700">Les options ont changé : mettez à jour les variantes avant d'enregistrer.</span>
          )}
        </div>
      )}

      {/* ── Tableau des variantes ──────────────────────────────────────── */}
      {variants.length > 0 && (
        <div className="border border-stone-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {attrNames.map((n) => (
                  <th key={n} className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">{n}</th>
                ))}
                <th className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">Stock *</th>
                <th className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">
                  Prix spécifique <span className="text-stone-400 font-normal">(optionnel)</span>
                </th>
                <th className="text-left text-xs font-medium text-stone-500 px-4 py-2.5">
                  Référence <span className="text-stone-400 font-normal">(optionnel)</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {variants.map((v) => (
                <tr key={v.id} className={cn("hover:bg-stone-50/50", Number(v.stock) === 0 && "opacity-60")}>
                  {attrNames.map((n) => {
                    const attr = productAttr(n);
                    const hex = attr?.type === "color" ? swatchFor(attr, v.attrs[n]) : null;
                    return (
                      <td key={n} className="px-4 py-2.5 text-xs font-medium text-stone-700 whitespace-nowrap">
                        {hex && <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle border border-stone-200" style={{ background: hex }} />}
                        {v.attrs[n]}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5">
                    <input type="number" min="0" step="1" value={v.stock}
                      onChange={(e) => updateVariant(v.id, "stock", Number(e.target.value))}
                      className="w-20 border border-stone-200 px-2 py-1 text-xs text-stone-900 focus:outline-none focus:border-stone-500" />
                  </td>
                  <td className="px-4 py-2.5">
                    <input type="number" min="0" step="0.01" value={v.price ?? ""}
                      onChange={(e) => updateVariant(v.id, "price", e.target.value ? Number(e.target.value) : null)}
                      placeholder="Prix de base"
                      className="w-28 border border-stone-200 px-2 py-1 text-xs text-stone-900 placeholder-stone-300 focus:outline-none focus:border-stone-500" />
                  </td>
                  <td className="px-4 py-2.5">
                    <input type="text" maxLength={64} value={v.sku ?? ""}
                      onChange={(e) => updateVariant(v.id, "sku", e.target.value)}
                      placeholder="ex. SW-ROSE-M"
                      className="w-32 border border-stone-200 px-2 py-1 text-xs text-stone-900 placeholder-stone-300 focus:outline-none focus:border-stone-500" />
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
