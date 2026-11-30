import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { shopApplicationApi } from "../../../lib/api/shop_application.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";
import { refreshSellerSession } from "../sellerSession";

const latest = (apps) =>
  [...(apps ?? [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];

/**
 * Client avec une candidature vendeur : on suit son statut (retour sur l'onglet,
 * et toutes les minutes tant qu'elle est en attente). Dès qu'elle est approuvée,
 * la session est renouvelée : l'espace vendeur s'ouvre sans déconnexion.
 */
export function useSellerActivation(navigate) {
  const queryClient = useQueryClient();
  const isCustomer = useAuthStore((s) => s.user?.role === "customer");
  const done = useRef(false);

  const { data } = useQuery({
    queryKey: ["my-applications"],
    queryFn: shopApplicationApi.getMyApplications,
    enabled: isCustomer,
    retry: false,
    meta: { silentError: true },
    staleTime: 0,                 // retour sur l'onglet = vérification immédiate
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (latest(q.state.data)?.status === "pending" ? 60_000 : false),
  });

  const approved = isCustomer && latest(data)?.status === "approved";

  useEffect(() => {
    if (!approved || done.current) return;
    done.current = true;
    refreshSellerSession(queryClient)
      .then(() => {
        toast.success("Votre boutique est validée", {
          description: "Votre espace vendeur est prêt.",
          duration: 15000,
          action: { label: "Ouvrir", onClick: () => navigate(ROUTES.DASHBOARD) },
        });
      })
      .catch(() => {});   // échec : la page de candidature garde son bouton « Accéder à mon espace »
  }, [approved, queryClient, navigate]);
}
