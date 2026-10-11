import { authApi } from "../../lib/api/auth.api";
import { useAuthStore } from "../../store/authStore";

/**
 * Candidature approuvée : le rôle owner est en base mais pas encore dans le jeton.
 * On renouvelle la session (le refresh relit le rôle) pour ouvrir l'espace vendeur
 * sans se déconnecter.
 */
export async function refreshSellerSession(queryClient) {
  const { setTokens, setUser } = useAuthStore.getState();
  const tokens = await authApi.refresh(localStorage.getItem("refresh_token"));
  setTokens(tokens.access_token, tokens.refresh_token);
  setUser(tokens.user ?? (await authApi.me()));
  await queryClient.invalidateQueries({ queryKey: ["my-tenant"] });
}
