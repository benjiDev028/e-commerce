import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../../constants/routes";


async function registerUser(payload) {
  const res = await fetch("/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || "Une erreur est survenue.");
  }
  return res.json(); // expected: { user: { first_name, last_name, ... }, token }
}

export function useRegister() {
  const navigate = useNavigate();

  return useMutation({
    mutationFn: registerUser,
    onSuccess: (data) => {
      // Persist minimal user info for the home screen avatar
      if (data?.user) {
        localStorage.setItem("auth_user", JSON.stringify(data.user));
      }
      if (data?.token) {
        localStorage.setItem("auth_token", data.token);
      }
      navigate(ROUTES.HOME);
    },
  });
}
