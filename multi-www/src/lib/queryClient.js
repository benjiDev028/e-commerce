import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,  // 5 min — pas de refetch si données récentes
      gcTime:    1000 * 60 * 30, // 30 min en mémoire avant nettoyage
      retry: 1,
    },
  },
});
