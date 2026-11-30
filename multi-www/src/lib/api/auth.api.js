import client from "./client";
import { useAuthStore } from "../../store/authStore";

export const authApi = {
  login: (credentials) => {
    const form = new URLSearchParams();
    form.append("username", credentials.username);
    form.append("password", credentials.password);
    return client.post("/v1/auth/login", form, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }).then(r => r.data);
  },

  register: (data) =>
    client.post("/v1/users/signup", {
      first_name: data.first_name,
      last_name: data.last_name,
      email: data.email,
      password: data.password,
      phone_number: data.number_phone,
      terms_accepted: data.terms_accepted,
    }).then((r) => r.data),

  refresh: (refreshToken) =>
    client.post("/v1/auth/refresh", { refresh_token: refreshToken }).then((r) => r.data),

  logout: (refreshToken) =>
    client.post("/v1/auth/logout", { refresh_token: refreshToken }).then((r) => r.data),

  me: () =>
    client.get("/v1/users/me").then((r) => r.data),

  forgotPassword: (email) =>
    client.post("/v1/auth/forgot-password", { email }).then((r) => r.data),

  resetPassword: ({ email, code, new_password }) =>
    client.post("/v1/auth/reset-password", { email, code, new_password }).then((r) => r.data),

  sendVerification: (email) =>
    client.post("/v1/auth/send-verification", { email }).then((r) => r.data),

  verifyEmail: ({ email, code }) =>
    client.post("/v1/auth/verify-email", { email, code }).then((r) => r.data),

  // Le serveur ferme toutes les sessions et rend de nouveaux jetons pour celle-ci
  changePassword: ({ current_password, new_password }) =>
    client.patch("/v1/users/me/password", { current_password, new_password }).then((r) => {
      const { access_token, refresh_token } = r.data || {};
      if (access_token && refresh_token) useAuthStore.getState().setTokens(access_token, refresh_token);
      return r;
    }),
};
