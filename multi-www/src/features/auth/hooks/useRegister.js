import { useMutation } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export function useRegister() {
  const { setTokens, setUser } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  return useMutation({
    mutationFn: authApi.register,
    onSuccess: async (_data, variables) => {
      try {
        const loginData = await authApi.login({
          username: variables.email,
          password: variables.password,
        });
        setTokens(loginData.access_token, loginData.refresh_token);
        const user = await authApi.me();
        setUser(user);
        navigate(location.state?.from?.pathname ?? ROUTES.HOME, { replace: true });
      } catch {
        // Inscription réussie mais connexion auto échouée → rediriger vers login
        toast.success("Compte créé ! Connectez-vous pour continuer.");
        navigate(ROUTES.LOGIN, { replace: true, state: location.state });
      }
    },
  });
}
