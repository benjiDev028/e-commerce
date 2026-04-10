import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export function useRegister() {
  const { setAuth, setUser } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authApi.register,
    onSuccess: async (_data, variables) => {
      const loginData = await authApi.login({
        username: variables.email,
        password: variables.password,
      });
      setAuth(loginData.access_token);
      const user = await authApi.me();
      setUser(user);
      navigate(ROUTES.HOME);
    },
  });
}
