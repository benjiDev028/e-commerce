import { useQuery } from "@tanstack/react-query";
import { adminTenantApi } from "../../../lib/api/admin.api";
import { apiErrorMessage } from "../../../utils/apiErrors";

// Avant de fermer une boutique : argent encore dû au vendeur, commandes en cours.
// Tant qu'il reste quelque chose, le serveur refuse la fermeture.
export function useShopClosureCheck(userId, enabled) {
  return useQuery({
    queryKey: ["admin-tenant-closure", userId],
    queryFn: () => adminTenantApi.closureCheck(userId),
    enabled: !!userId && enabled,
    retry: false,
    staleTime: 0,
  });
}

export function ShopClosureBlockers({ check }) {
  if (check.isLoading) {
    return <p className="text-xs text-stone-400 mt-3">Vérification du solde et des commandes…</p>;
  }
  if (check.isError) {
    return (
      <p className="text-xs text-red-600 mt-3">
        {apiErrorMessage(check.error, "Vérification impossible. Réessayez dans un instant.")}
      </p>
    );
  }
  if (!check.data?.blockers?.length) return null;
  return (
    <div className="mt-3 border border-red-100 bg-red-50 px-3 py-2.5">
      <p className="text-xs font-medium text-red-700">Fermeture impossible pour l'instant :</p>
      <ul className="mt-1 space-y-0.5 list-disc pl-4">
        {check.data.blockers.map((b) => (
          <li key={b} className="text-xs text-red-700">{b}</li>
        ))}
      </ul>
      <p className="text-[11px] text-red-600 mt-1.5">
        Versez le solde et attendez la fin des commandes, puis réessayez. Vous pouvez suspendre la boutique en attendant.
      </p>
    </div>
  );
}
