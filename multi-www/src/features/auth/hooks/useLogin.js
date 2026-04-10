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
      navigate(ROUTES.HOME);
    },
  });
}
