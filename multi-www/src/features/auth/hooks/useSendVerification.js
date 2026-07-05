import { useMutation } from "@tanstack/react-query";
import { authApi } from "../../../lib/api/auth.api";

export function useSendVerification() {
  return useMutation({
    mutationFn: ({ email }) => authApi.sendVerification(email),
  });
}
