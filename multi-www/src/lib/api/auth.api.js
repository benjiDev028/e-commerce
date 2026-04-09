import client from "./client";

export const authApi = {
  login: (credentials) =>
    client.post("/api/auth/login", credentials).then((r) => r.data),

  register: (data) =>
    client.post("/api/auth/register", data).then((r) => r.data),

  logout: () =>
    client.post("/api/auth/logout").then((r) => r.data),

  me: () =>
    client.get("/api/auth/me").then((r) => r.data),

  customerRegister: (data) =>
    client.post("/api/auth/register/customer", data).then((r) => r.data),
};
