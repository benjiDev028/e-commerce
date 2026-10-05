import { cn } from "../../../utils/cn";

import { Ruler } from "lucide-react";
import { isLight, swatchFor } from "../../../utils/colors";

// Trouver la variante correspondant à la sélection courante
export function findVariant(variants, selected) {
  if (!variants?.length) return null;
  return variants.find((v) =>
    Object.entries(selected).every(([k, val]) => v.attrs?.[k] === val)
  ) ?? null;
}

// ─── Composant ────────────────────────────────────────────────────────────────

export default function VariantSelector({ attributes = [], variants = [], selected, onChange, onSizeGuide }) {
  if (!attributes.length) return null;

  // Disponible = au moins une variante en stock avec cette valeur ET les autres
  // valeurs déjà choisies (ex. taille M barrée si Rose/M est épuisé).
  const availability = (attrName, val) => {
    const matching = variants.filter(
      (v) =>
        v.attrs?.[attrName] === val &&
        Object.entries(selected).every(([k, sv]) => k === attrName || !sv || v.attrs?.[k] === sv)
    );
    if (matching.some((v) => v.stock > 0)) return "available";
    if (!variants.some((v) => v.attrs?.[attrName] === val && v.stock > 0)) return "soldout";
    return matching.length ? "soldout-combo" : "missing-combo";
  };

  const labelFor = (state, val) =>
    state === "soldout" ? `${val} — épuisé`
    : state === "soldout-combo" ? `${val} — épuisé dans cette combinaison`
    : state === "missing-combo" ? `${val} — indisponible dans cette combinaison`
    : val;

  return (
    <div className="space-y-4">
      {attributes.map((attr) => {
        const isColor = attr.type === "color";
        const currentVal = selected[attr.name];

        return (
          <div key={attr.name}>
            <div className="flex items-baseline justify-between mb-2">
              <p className="text-xs font-medium text-stone-700">
                {attr.name}
                {currentVal && <span className="ml-2 text-stone-400 font-normal">{currentVal}</span>}
              </p>
              {attr.type === "size" && onSizeGuide && (
                <button type="button" onClick={onSizeGuide}
                  className="inline-flex items-center gap-1 text-[11px] text-stone-500 underline underline-offset-2 hover:text-stone-900">
                  <Ruler size={11} strokeWidth={1.5} /> Guide des tailles
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {attr.values.map((val) => {
                const active = currentVal === val;
                const state = availability(attr.name, val);
                const unavailable = state !== "available";
                // Le choix du client n'est jamais modifié en douce : il sélectionne
                // la valeur, la fiche indique si la combinaison est disponible.
                const select = () => onChange({ ...selected, [attr.name]: active ? undefined : val });
                const hex = isColor ? swatchFor(attr, val) : null;

                if (isColor && hex) {
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={select}
                      disabled={state === "soldout"}
                      title={labelFor(state, val)}
                      aria-label={labelFor(state, val)}
                      aria-pressed={active}
                      className={cn(
                        "relative w-8 h-8 rounded-full border-2 transition-all",
                        active ? "border-stone-900 ring-2 ring-offset-2 ring-stone-900" : "border-stone-200 hover:border-stone-400",
                        unavailable && "opacity-40",
                        state === "soldout" && "cursor-not-allowed"
                      )}
                      style={{ backgroundColor: hex }}
                    >
                      {unavailable && (
                        <span aria-hidden className="absolute inset-0 flex items-center justify-center">
                          <span className={cn("block w-[130%] h-px rotate-45", isLight(hex) ? "bg-stone-700" : "bg-white")} />
                        </span>
                      )}
                    </button>
                  );
                }

                return (
                  <button
                    key={val}
                    type="button"
                    onClick={select}
                    disabled={state === "soldout"}
                    title={labelFor(state, val)}
                    aria-pressed={active}
                    className={cn(
                      "min-w-[2.5rem] px-3 py-1.5 border text-xs font-medium transition-colors relative",
                      active
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-white text-stone-700 border-stone-200 hover:border-stone-500",
                      unavailable && "line-through",
                      unavailable && !active && "text-stone-400 border-stone-100",
                      state === "soldout" && "cursor-not-allowed opacity-50"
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
