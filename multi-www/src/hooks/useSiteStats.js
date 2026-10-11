import { useQuery } from "@tanstack/react-query";
import { productApi } from "../lib/api/product.api";
import { shopApi } from "../lib/api/shop.api";

// Vrais compteurs de la vitrine (produits actifs, boutiques publiques)
export function useSiteStats() {
  const { data: products } = useQuery({
    queryKey: ["site-stats", "products"],
    queryFn:  () => productApi.getAll({ limit: 1 }),
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });
  const { data: shops } = useQuery({
    queryKey: ["shops"],
    queryFn:  () => shopApi.getAll(),
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });

  return {
    productCount: products?.total ?? null,
    shopCount:    shops?.total ?? null,
  };
}

// 1234 → « 1 234 »
export const formatCount = (n) => n.toLocaleString("fr-FR");
