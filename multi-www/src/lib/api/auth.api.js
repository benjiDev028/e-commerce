import client from "./client";

export const authApi = {
  login: (credentials) => {
    console.log("API login called with:", credentials);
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
    }).then((r) => r.data),
    
   
  refresh: (refreshToken) =>
    client.post("/v1/auth/refresh", { refresh_token: refreshToken }).then((r) => r.data),

  logout: (refreshToken) =>
    client.post("/v1/auth/logout", { refresh_token: refreshToken }).then((r) => r.data),

  me: () =>
    client.get("/v1/users/me").then((r) => r.data),
};
