import { useMutation } from "@tanstack/react-query";
import { authApi } from "../../../lib/api/auth.api";

export function useVerifyEmail() {
  return useMutation({
    mutationFn: ({ email, code }) => authApi.verifyEmail({ email, code }),
  });
}
