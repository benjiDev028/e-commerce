import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export function useLogin() {
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (data) => {
      setAuth(data.user, data.access_token);
      navigate(ROUTES.WELCOME);
    },
  });
}
