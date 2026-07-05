import { useMutation } from "@tanstack/react-query";
import { authApi } from "../../../lib/api/auth.api";

export function useForgotPassword() {
  return useMutation({
    mutationFn: ({ email }) => authApi.forgotPassword(email),
  });
}
