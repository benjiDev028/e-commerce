import { useMutation } from "@tanstack/react-query";
import { authApi } from "../../../lib/api/auth.api";
import { usePostLogin } from "./usePostLogin";

export function useLogin() {
  const onLoggedIn = usePostLogin();

  return useMutation({
    mutationFn: authApi.login,
    onSuccess: onLoggedIn,
  });
}
