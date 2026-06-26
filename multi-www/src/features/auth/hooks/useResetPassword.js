import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { authApi } from "../../../lib/api/auth.api";
import { ROUTES } from "../../../constants/routes";

export function useResetPassword() {
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (data) => authApi.resetPassword(data),
    onSuccess: () => {
      toast.success("Mot de passe modifié ! Connectez-vous.");
      navigate(ROUTES.LOGIN, { replace: true });
    },
  });
}
