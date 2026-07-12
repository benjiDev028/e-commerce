import axios from "axios";
import { useAuthStore } from "../../store/authStore";

// ─── Messages d'erreur lisibles ───────────────────────────────────────────────
export function getErrorMessage(error) {
  if (!navigator.onLine) return "Pas de connexion internet. Vérifiez votre réseau.";
  const status = error?.response?.status;
  const detail = error?.response?.data?.detail;
  if (status === 400) return typeof detail === "string" ? detail : "Données invalides. Vérifiez vos informations.";
  if (status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (status === 403) return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  if (status === 404) return "Ressource introuvable.";
  if (status === 409) return typeof detail === "string" ? detail : "Conflit : cette ressource existe déjà.";
  if (status === 422) return "Données invalides. Vérifiez les champs du formulaire.";
  if (status >= 500) return "Erreur serveur. Réessayez dans quelques instants.";
  if (typeof detail === "string") return detail;
  return "Une erreur inattendue s'est produite. Réessayez.";
}



const API_BASE_URL = process.env.REACT_APP_API_URL;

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
        triggerSessionExpired();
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

        client.defaults.headers.common.Authorization = `Bearer ${access_token}`;

        pendingRequests.forEach((p) => p.resolve(access_token));
        pendingRequests = [];

        original.headers.Authorization = `Bearer ${access_token}`;
        return client(original);
      } catch {
        pendingRequests.forEach((p) => p.reject());
        pendingRequests = [];
        triggerSessionExpired();
        return Promise.reject(error);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

function triggerSessionExpired() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  // Utilise getState() de Zustand (hors React) — aucun import circulaire
  const { logout, setSessionExpired } = useAuthStore.getState();
  logout();
  setSessionExpired(true);
}

/**
 * Applique un intercepteur 401→refresh sur n'importe quel client Axios.
 * Utilise le client user (port 9000) pour le refresh token.
 */
export function applyRefreshInterceptor(axiosInstance) {
  axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      if (error.response?.status === 401 && !original._retry) {
        original._retry = true;
        const refreshToken = localStorage.getItem("refresh_token");
        if (!refreshToken) {
          triggerSessionExpired();
          return Promise.reject(error);
        }
        try {
          const res = await client.post("/v1/auth/refresh", {
            refresh_token: refreshToken,
          });
          const { access_token, refresh_token } = res.data;
          localStorage.setItem("access_token", access_token);
          localStorage.setItem("refresh_token", refresh_token);
          original.headers.Authorization = `Bearer ${access_token}`;
          return axiosInstance(original);
        } catch {
          triggerSessionExpired();
          return Promise.reject(error);
        }
      }
      return Promise.reject(error);
    }
  );
}

export default client;
