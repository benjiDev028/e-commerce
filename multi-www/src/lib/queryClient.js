import { MutationCache, QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  // Après toute action (confirmer, rembourser, valider…), les pastilles « à traiter »
  // se mettent à jour tout de suite plutôt qu'au prochain rafraîchissement.
  mutationCache: new MutationCache({
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attention"] });
      queryClient.invalidateQueries({ queryKey: ["admin-application-stats"] });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,  // 5 min — pas de refetch si données récentes
      gcTime:    1000 * 60 * 30, // 30 min en mémoire avant nettoyage
      retry: 1,
    },
  },
});
