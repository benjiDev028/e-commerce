import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useLocation } from "react-router-dom";
import { authApi } from "../../../lib/api/auth.api";
import { tenantApi } from "../../../lib/api/tenant.api";
import { cartApi } from "../../../lib/api/cart.api";
import { useAuthStore } from "../../../store/authStore";

import { useCartStore } from "../../../store/cartStore";
import { ROUTES } from "../../../constants/routes";

/**
 * Suite commune à toute connexion réussie (mot de passe ou Google) :
 * stockage des tokens, profil, fusion du panier guest, redirection par rôle.
 */
export function usePostLogin() {
  const { setTokens, setUser, setTenantId } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  return async (data) => {
    // 1. Stocker les tokens
    setTokens(data.access_token, data.refresh_token);

    // 2. Récupérer le profil complet
    const user = await authApi.me();
    setUser(user);

    // 3. Fusionner le panier guest si présent
    const cartToken = localStorage.getItem("cart_token");
    if (cartToken) {
      try {
        await cartApi.mergeGuestCart(cartToken);
        useCartStore.getState().clearCartToken();
      } catch { /* silent */ }
    }
    // Toujours invalider le panier : la query peut être en état d'erreur
    // (ex: session expirée → 401 sur GET /cart → retry:false → état figé)
    queryClient.invalidateQueries({ queryKey: ["cart"] });

    // 4. Page d'origine (si redirigé depuis une route protégée)
    const from = location.state?.from?.pathname ?? null;

    // 5. Redirection selon le rôle
    if (user.role === "admin") {
      navigate(ROUTES.ADMIN, { replace: true });
    } else if (user.role === "owner") {
      try {
        const tenant = await tenantApi.getMyTenant();
        setTenantId(tenant?.id ?? null);
        navigate(ROUTES.DASHBOARD, { replace: true });
      } catch {
        navigate(ROUTES.ONBOARDING, { replace: true });
      }
    } else {
      // Customer : reprendre là où il s'était arrêté, sinon vers le panier
      navigate(from ?? ROUTES.CART, { replace: true });
    }
  };
}
