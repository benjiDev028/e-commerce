import axios from "axios";

const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:9000";

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

// Injecte le token JWT sur chaque requête
client.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Gestion des 401 : silent refresh, puis logout si échec
let isRefreshing = false;
let pendingRequests = [];

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const isAuthEndpoint =
      original?.url?.includes("/auth/login") ||
      original?.url?.includes("/auth/refresh");

    if (error.response?.status === 401 && !isAuthEndpoint && !original._retry) {
      original._retry = true;

      const refreshToken = localStorage.getItem("refresh_token");

      if (!refreshToken) {
        clearAndRedirect();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // File d'attente pendant le refresh en cours
        return new Promise((resolve, reject) => {
          pendingRequests.push({ resolve, reject });
        })
          .then((token) => {
            original.headers.Authorization = `Bearer ${token}`;
            return client(original);
          })
          .catch(() => Promise.reject(error));
      }

      isRefreshing = true;

      try {
        const res = await client.post("/v1/auth/refresh", {
          refresh_token: refreshToken,
        });
        const { access_token, refresh_token } = res.data;

        localStorage.setItem("access_token", access_token);
        localStorage.setItem("refresh_token", refresh_token);

        // Met à jour le store sans import circulaire
        client.defaults.headers.common.Authorization = `Bearer ${access_token}`;

        pendingRequests.forEach((p) => p.resolve(access_token));
        pendingRequests = [];

        original.headers.Authorization = `Bearer ${access_token}`;
        return client(original);
      } catch {
        pendingRequests.forEach((p) => p.reject());
        pendingRequests = [];
        clearAndRedirect();
        return Promise.reject(error);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

function clearAndRedirect() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  window.location.href = "/login";
}

export default client;
