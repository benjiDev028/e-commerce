import { cn } from "../../../utils/cn";

// Couleurs CSS communes → hex pour les swatches
const COLOR_MAP = {
  noir: "#1a1a1a", black: "#1a1a1a",
  blanc: "#ffffff", white: "#ffffff",
  rouge: "#ef4444", red: "#ef4444",
  bleu: "#3b82f6", blue: "#3b82f6",
  vert: "#22c55e", green: "#22c55e",
  jaune: "#eab308", yellow: "#eab308",
  orange: "#f97316",
  rose: "#ec4899", pink: "#ec4899",
  violet: "#a855f7", purple: "#a855f7",
  gris: "#6b7280", grey: "#6b7280", gray: "#6b7280",
  marine: "#1e3a5f", navy: "#1e3a5f",
  beige: "#d4b896",
  marron: "#92400e", brown: "#92400e",
  or: "#d97706", gold: "#d97706",
  argent: "#9ca3af", silver: "#9ca3af",
};

function getColor(val) {
  if (val.startsWith("#")) return val;
  return COLOR_MAP[val.toLowerCase()] ?? null;
}

function isLight(hex) {
  if (!hex) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 128;
}

// Trouver la variante correspondant à la sélection courante
export function findVariant(variants, selected) {
  if (!variants?.length) return null;
  return variants.find((v) =>
    Object.entries(selected).every(([k, val]) => v.attrs?.[k] === val)
  ) ?? null;
}

// ─── Composant ────────────────────────────────────────────────────────────────

export default function VariantSelector({ attributes = [], variants = [], selected, onChange }) {
  if (!attributes.length) return null;

  return (
    <div className="space-y-4">
      {attributes.map((attr) => {
        const isColor = attr.type === "color";
        const currentVal = selected[attr.name];

        return (
          <div key={attr.name}>
            <p className="text-xs font-medium text-stone-700 mb-2">
              {attr.name}
              {currentVal && (
                <span className="ml-2 text-stone-400 font-normal">{currentVal}</span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {attr.values.map((val) => {
                const hex = isColor ? getColor(val) : null;
                const active = currentVal === val;

                // Désactiver uniquement si cette valeur n'a AUCUNE variante en stock
                // (indépendamment des autres attributs sélectionnés — les conflits sont
                //  résolus automatiquement au clic, voir handleSelect)
                const hasStock = variants.some(
                  (v) => v.attrs?.[attr.name] === val && v.stock > 0
                );
                const outOfStock = variants.length > 0 && !hasStock;

                // Sélection intelligente : si la combinaison exacte n'existe pas,
                // auto-adapter les autres attributs à la première variante compatible
                const handleSelect = () => {
                  const newSelected = { ...selected, [attr.name]: val };
                  const exactMatch = variants.find((v) =>
                    Object.entries(newSelected).every(([k, sv]) => !sv || v.attrs?.[k] === sv) &&
                    v.stock > 0
                  );
                  if (exactMatch) {
                    onChange(newSelected);
                  } else {
                    // Pas de combinaison exacte → prendre la 1re variante dispo pour cette valeur
                    const firstAvailable = variants.find(
                      (v) => v.attrs?.[attr.name] === val && v.stock > 0
                    );
                    onChange(firstAvailable ? { ...firstAvailable.attrs } : { [attr.name]: val });
                  }
                };

                if (isColor && hex) {
                  return (
                    <button
                      key={val}
                      type="button"
                      title={val}
                      onClick={handleSelect}
                      disabled={outOfStock}
                      className={cn(
                        "w-8 h-8 rounded-full border-2 transition-all relative",
                        active ? "border-stone-900 scale-110" : "border-transparent hover:border-stone-300",
                        outOfStock && "opacity-30 cursor-not-allowed"
                      )}
                      style={{ backgroundColor: hex }}
                    >
                      {active && (
                        <span
                          className={cn(
                            "absolute inset-0 flex items-center justify-center text-[10px] font-bold",
                            isLight(hex) ? "text-stone-900" : "text-white"
                          )}
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  );
                }

                return (
                  <button
                    key={val}
                    type="button"
                    onClick={handleSelect}
                    disabled={outOfStock}
                    className={cn(
                      "min-w-[2.5rem] px-3 py-1.5 border text-xs font-medium transition-colors relative",
                      active
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-white text-stone-700 border-stone-200 hover:border-stone-500",
                      outOfStock && "opacity-30 cursor-not-allowed line-through"
                    )}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
