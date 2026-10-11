import { useQuery } from "@tanstack/react-query";
import { productApi } from "../lib/api/product.api";
import { useRecentlyViewedStore } from "../store/recentlyViewedStore";

// Suggestions pour les pages « vides » (panier vide, fin de commande) :
// les produits récemment consultés, sinon les nouveautés.
// preferRecent=false : toujours les nouveautés (ex. après un achat).
export function useSuggestedProducts({ exclude = [], enabled = true, preferRecent = true } = {}) {
  const recentlyViewed = useRecentlyViewedStore((s) => s.items);
  const hasRecent = preferRecent && recentlyViewed.length > 0;

  const { data, isLoading } = useQuery({
    queryKey: ["featured-products"],
    queryFn:  () => productApi.getAll({ sort: "newest", limit: 8 }),
    enabled:  enabled && !hasRecent,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const excluded = new Set(exclude);
  const products = (hasRecent ? recentlyViewed : data?.data ?? []).filter((p) => !excluded.has(p.id));

  return {
    products,
    isLoading: !hasRecent && isLoading,
    title:     hasRecent ? "Récemment consultés" : "Nouveautés",
    eyebrow:   hasRecent ? "Vos dernières visites" : "Vient d'arriver",
  };
}
