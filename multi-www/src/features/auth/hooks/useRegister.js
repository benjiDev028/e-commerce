import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authService } from "../../../api/services/auth.service";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export function useRegister() {
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authService.register,
    onSuccess: (data) => {
      setAuth(data.user, data.access_token);
      navigate(ROUTES.DASHBOARD);
    },
  });
}
