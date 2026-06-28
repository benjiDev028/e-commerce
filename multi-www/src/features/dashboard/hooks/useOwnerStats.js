import { useQuery } from "@tanstack/react-query";
import { orderApi } from "../../../lib/api/order.api";

export function useOwnerStats() {
  return useQuery({
    queryKey: ["owner-stats"],
    queryFn: orderApi.getMyStats,
    staleTime: 2 * 60 * 1000,
  });
}
