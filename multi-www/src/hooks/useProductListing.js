import { useInfiniteQuery } from "@tanstack/react-query";
import { productApi } from "../lib/api/product.api";
import { useSearchParamState } from "./useSearchParamState";

export const PAGE_SIZE = 24;

export const SORT_OPTIONS = [
  { value: "newest",     label: "Nouveautés" },
  { value: "popular",    label: "Populaires" },
  { value: "price_asc",  label: "Prix croissant" },
  { value: "price_desc", label: "Prix décroissant" },
];

// Listing paginé (« Voir plus ») ; le tri vit dans l'URL (?sort=) : partageable,
// et conservé au retour arrière.
export function useProductListing(params, { enabled = true } = {}) {
  const [sort, setSort] = useSearchParamState("sort", "newest");
  const safeSort = SORT_OPTIONS.some((o) => o.value === sort) ? sort : "newest";

  const query = useInfiniteQuery({
    queryKey: ["product-listing", params, safeSort],
    queryFn: ({ pageParam }) =>
      productApi.getAll({ ...params, sort: safeSort, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
    enabled,
    staleTime: 1000 * 60 * 2,
  });

  const pages = query.data?.pages ?? [];
  // Dédoublonnage : un produit ajouté entre deux pages décale l'offset
  const seen = new Set();
  const products = pages.flatMap((p) => p.data ?? []).filter((p) => !seen.has(p.id) && seen.add(p.id));

  return {
    products,
    total:        pages[0]?.total ?? 0,
    isLoading:    query.isLoading,
    hasMore:      !!query.hasNextPage,
    loadMore:     query.fetchNextPage,
    isLoadingMore: query.isFetchingNextPage,
    sort:         safeSort,
    setSort,
  };
}
