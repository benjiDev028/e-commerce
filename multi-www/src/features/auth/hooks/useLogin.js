import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export function useLogin() {
  const { setTokens, setUser } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authApi.login,
    onSuccess: async (data) => {
      setTokens(data.access_token, data.refresh_token);
      const user = await authApi.me();
      setUser(user);
<<<<<<< Updated upstream
      navigate(ROUTES.HOME);
=======

      // 3. Redirection selon le rôle
      if (user.role === "admin") {
        navigate(ROUTES.ADMIN);
      } else if (user.role === "owner") {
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
>>>>>>> Stashed changes
    },
  });
}
