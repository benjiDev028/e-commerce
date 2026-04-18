import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../../lib/api/auth.api";
import { tenantApi } from "../../../lib/api/tenant.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export function useLogin() {
  const { setTokens, setUser } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authApi.login,
    onSuccess: async (data) => {
      // 1. Stocker les tokens — le tenantClient les lira depuis localStorage
      setTokens(data.access_token, data.refresh_token);

      // 2. Récupérer le profil complet
      const user = await authApi.me();
      setUser(user);
<<<<<<< HEAD
<<<<<<< Updated upstream
      navigate(ROUTES.HOME);
=======

      // 3. Redirection selon le rôle
      if (user.role === "admin") {
        navigate(ROUTES.ADMIN);
      } else if (user.role === "owner") {
=======

      // 3. Redirection selon le rôle
      if (user.role === "owner") {
>>>>>>> 3c3546ec (fastest www)
        try {
          await tenantApi.getMyTenant();
          // A déjà une boutique → dashboard
          navigate(ROUTES.DASHBOARD);
        } catch {
          // Pas encore de boutique → onboarding
          navigate(ROUTES.ONBOARDING);
        }
      } else {
        navigate(ROUTES.HOME);
      }
<<<<<<< HEAD
>>>>>>> Stashed changes
=======
>>>>>>> 3c3546ec (fastest www)
    },
  });
}
