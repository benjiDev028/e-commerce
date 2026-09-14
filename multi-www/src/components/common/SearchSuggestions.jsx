import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Store, Search, ShoppingBag } from "lucide-react";
import { productApi } from "../../lib/api/product.api";
import { shopApi } from "../../lib/api/shop.api";
import { ROUTES } from "../../constants/routes";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import { formatPrice } from "../../utils/formatPrice";
import { toSlug } from "../../utils/toSlug";
import { cn } from "../../utils/cn";

// ─── Debounce léger ─────────────────────────────────────────────────────────────
function useDebouncedValue(value, delay = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

// ─── Suggestions de recherche (produits + boutiques) ──────────────────────────
export default function SearchSuggestions({ open, query, inputRef, onPick }) {
  const navigate = useNavigate();
  const q       = query.trim();
  const debQ    = useDebouncedValue(q, 250);
  const active  = open && q.length >= 2;
  const [activeIndex, setActiveIndex] = useState(-1);

  // Produits — même endpoint que SearchPage (param `search`)
  const { data: prodRes, isFetching: productsFetching } = useQuery({
    queryKey: ["search-suggest", debQ],
    queryFn:  () => productApi.getAll({ q: debQ, limit: 4 }),
    enabled:  active && debQ.length >= 2,
    staleTime: 60_000,
    retry: 1,
  });

  // Boutiques — liste publique filtrée côté client (gaffe : pas de param search API)
  const { data: shopsRes } = useQuery({
    queryKey: ["nav-shops-suggest"],
    queryFn:  shopApi.getAll,
    enabled:  active && debQ.length >= 2,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const products = useMemo(() => prodRes?.data ?? [], [prodRes]);
  const shops = useMemo(() => {
    const list = shopsRes?.data ?? [];
    if (!debQ) return [];
    const needle = debQ.toLowerCase();
    return list
      .filter((s) =>
        `${s.name} ${(s.categories ?? []).join(" ")}`.toLowerCase().includes(needle)
      )
      .slice(0, 3);
  }, [shopsRes, debQ]);

  // Feuille fusionnée pour la navigation clavier (produits puis boutiques)
  const sheet = useMemo(() => [
    ...products.map((p) => ({ kind: "product", key: `p${p.id}`, ...p })),
    ...shops.map((s) => ({ kind: "shop", key: `s${s.id}`, ...s })),
  ], [products, shops]);

  const busy  = active && productsFetching && products.length === 0;
  const empty = active && !busy && products.length === 0 && shops.length === 0;

  const go = (item) => {
    if (item.kind === "product") {
      const shopSlug = item.tenant_name ? toSlug(item.tenant_name) : "boutique";
      navigate(ROUTES.PRODUCT(shopSlug, item.id));
    } else {
      navigate(ROUTES.SHOP(item.id));
    }
    onPick?.();
  };

  // Navigation clavier (↑ ↓ Entrée) branchée sur le champ de recherche
  useEffect(() => {
    if (!active || !inputRef?.current) return;
    const onKey = (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (sheet.length ? Math.min(i + 1, sheet.length - 1) : -1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, -1));
      } else if (e.key === "Enter" && sheet[activeIndex]) {
        e.preventDefault();
        go(sheet[activeIndex]);
      }
    };
    const el = inputRef.current;
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, inputRef, sheet, activeIndex]);

  useEffect(() => { if (!active) setActiveIndex(-1); }, [active, q]);

  if (!active) return null;

  return (
    <div className="absolute top-full left-0 right-0 z-50 px-6" aria-label="Suggestions de recherche">
      <div className="max-w-7xl mx-auto bg-white border border-stone-100 shadow-xl shadow-black/5 rounded-2xl overflow-hidden">
        {/* Squelette */}
        {busy && (
          <div className="p-3 space-y-2 animate-pulse">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-2 py-2">
                <div className="w-11 h-14 bg-stone-100 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-2.5 bg-stone-100 rounded w-2/3" />
                  <div className="h-2 bg-stone-100 rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Résultats */}
        {!busy && !empty && (
          <ul className="max-h-[70vh] overflow-y-auto py-2" role="listbox">
            {products.length > 0 && (
              <>
                <li className="px-4 pt-2 pb-1 text-[10px] tracking-[0.25em] uppercase text-stone-400">
                  Produits
                </li>
                {products.map((p, idx) => {
                  const activeRow = activeIndex === idx;
                  return (
                    <li key={p.id} role="option" aria-selected={activeRow}>
                      <button
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); go({ kind: "product", ...p }); }}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={cn(
                          "w-full flex items-center gap-3 px-4 py-2 text-left transition-colors",
                          activeRow ? "bg-stone-50" : "bg-transparent"
                        )}
                      >
                        <span className="w-11 h-14 rounded-lg bg-stone-100 overflow-hidden shrink-0">
                          {resolveImageUrl(p.main_image) ? (
                            <img src={resolveImageUrl(p.main_image)} alt="" className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <span className="w-full h-full flex items-center justify-center">
                              <ShoppingBag size={14} strokeWidth={1} className="text-stone-300" />
                            </span>
                          )}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-stone-900 truncate">{p.title}</span>
                          <span className="block text-[11px] text-stone-400 truncate mt-0.5">
                            {p.tenant_name ?? "Boutique"}
                          </span>
                        </span>
                        <span className="text-sm font-semibold text-stone-900 whitespace-nowrap">
                          {formatPrice(p.price, p.currency)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </>
            )}

            {shops.length > 0 && (
              <>
                <li className="px-4 pt-3 pb-1 text-[10px] tracking-[0.25em] uppercase text-stone-400">
                  Boutiques
                </li>
                {shops.map((s, i) => {
                  const activeRow = activeIndex === products.length + i;
                  return (
                    <li key={s.id} role="option" aria-selected={activeRow}>
                      <button
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); go({ kind: "shop", ...s }); }}
                        onMouseEnter={() => setActiveIndex(products.length + i)}
                        className={cn(
                          "w-full flex items-center gap-3 px-4 py-2 text-left transition-colors",
                          activeRow ? "bg-stone-50" : "bg-transparent"
                        )}
                      >
                        <span className="w-9 h-9 rounded-full bg-accent-100 flex items-center justify-center shrink-0">
                          <Store size={14} strokeWidth={1.5} className="text-accent-600" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-stone-900 truncate">{s.name}</span>
                          <span className="block text-[11px] text-stone-400 truncate mt-0.5">
                            {(s.categories ?? []).slice(0, 2).join(" · ") || "Boutique" }
                          </span>
                        </span>
                        <span className="text-[10px] tracking-[0.2em] uppercase text-accent-500">
                          Voir→
                        </span>
                      </button>
                    </li>
                  );
                })}
              </>
            )}
          </ul>
        )}

        {/* Aucun résultat */}
        {empty && (
          <div className="px-4 py-6 text-center">
            <Search size={20} strokeWidth={1} className="text-stone-200 mx-auto mb-2" />
            <p className="text-sm text-stone-500">
              Aucun résultat pour «&nbsp;{debQ}&nbsp;»
            </p>
            <p className="text-[11px] text-stone-400 mt-1">
              Essayez avec d'autres mots-clés.
            </p>
          </div>
        )}

        {/* Pied — aller à la page résultats */}
        {!busy && (
          <div className="border-t border-stone-100">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                navigate(`${ROUTES.SEARCH}?q=${encodeURIComponent(q)}`);
                onPick?.();
              }}
              className="w-full px-4 py-2.5 text-left text-xs text-stone-500 hover:text-stone-900 hover:bg-stone-50 transition-colors"
            >
              Voir tous les résultats pour «&nbsp;{debQ}&nbsp;»&nbsp;&rarr;
            </button>
          </div>
        )}
      </div>
    </div>
  );
}